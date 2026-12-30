import { supabase } from "../../lib/supabase.js";
import {
  ApiError,
  apiErrorFromResponse,
  toApiError,
} from "../../lib/apiClient.js";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1"
).replace(/\/+$/, "");

const REQUEST_TIMEOUT_MS = 60000;

export async function* streamRagAnswer(
  question,
  { limit = 5, signal, conversationId, timeoutMs = REQUEST_TIMEOUT_MS } = {},
) {
  if (!supabase) {
    throw new ApiError(
      "Supabase is not configured. Please check your frontend environment."
    );
  }

  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session?.access_token) {
    throw new ApiError(
      "Your session is missing or expired. Please sign in again.",
      { status: 401, cause: error }
    );
  }

  const controller = new AbortController();
  let timedOut = false;

  const abortFromCaller = () => controller.abort();

  if (signal?.aborted) {
    controller.abort();
  } else {
    signal?.addEventListener("abort", abortFromCaller, { once: true });
  }

  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let reader;

  try {
    if (controller.signal.aborted) {
      throw new DOMException("Request cancelled.", "AbortError");
    }

    const response = await fetch(`${API_BASE_URL}/rag/stream`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        question,
        limit,
        ...(conversationId ? { conversation_id: conversationId } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw await apiErrorFromResponse(response);
    }

    if (!response.body) {
      throw new ApiError("The server did not provide a response stream.");
    }

    reader = response.body.getReader();

    const decoder = new TextDecoder();
    let buffer = "";
    let completed = false;

    function parseEvent(raw) {
      let event = "message";
      const dataLines = [];

      for (const line of raw.split(/\r?\n/)) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }

      if (!dataLines.length) return null;

      let payload;

      try {
        payload = JSON.parse(dataLines.join("\n"));
      } catch {
        throw new ApiError("The server sent an invalid streaming event.");
      }

      return { event, data: payload };
    }

    while (true) {
      const { value, done } = await reader.read();

      buffer += decoder.decode(value || new Uint8Array(), {
        stream: !done,
      });

      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || "";

      for (const block of blocks) {
        if (!block.trim()) continue;

        const parsed = parseEvent(block);
        if (!parsed) continue;

        if (parsed.event === "error") {
          throw new ApiError(
            parsed.data?.message ||
              "The AI provider could not complete the response.",
            { status: parsed.data?.status, detail: parsed.data }
          );
        }

        if (parsed.event === "done") completed = true;
        yield parsed;
      }

      if (done) break;
    }

    if (buffer.trim()) {
      const parsed = parseEvent(buffer);

      if (parsed) {
        if (parsed.event === "error") {
          throw new ApiError(
            parsed.data?.message || "Streaming failed.",
            { status: parsed.data?.status, detail: parsed.data }
          );
        }

        if (parsed.event === "done") completed = true;
        yield parsed;
      }
    }

    if (!completed) {
      throw new ApiError(
        "The response stream ended unexpectedly. Please retry."
      );
    }
  } catch (error) {
    if (timedOut) {
      throw new ApiError(
        "The request timed out after 60 seconds. Please try again.",
        { cause: error }
      );
    }

    throw toApiError(error);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);

    if (reader) {
      if (controller.signal.aborted) {
        await reader.cancel().catch(() => {});
      }

      reader.releaseLock();
    }
  }
}
