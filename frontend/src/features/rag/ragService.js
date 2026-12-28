import { supabase } from "../../lib/supabase.js";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1"
).replace(/\/+$/, "");

export async function* streamRagAnswer(
  question,
  { limit = 5, signal } = {}
) {
  if (!supabase) {
    throw new Error("Supabase is not configured. Please check your frontend environment.");
  }

  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session?.access_token) {
    throw new Error("Your session is missing or expired. Please sign in again.");
  }

  const response = await fetch(`${API_BASE_URL}/rag/stream`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({ question, limit }),
    signal,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status}).`;

    try {
      const payload = await response.json();
      if (typeof payload.detail === "string") message = payload.detail;
    } catch {
      // Keep the safe fallback message.
    }

    throw new Error(message);
  }

  if (!response.body) {
    throw new Error("The server did not provide a response stream.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;

  function parseEvent(raw) {
    let event = "message";
    const dataLines = [];

    for (const line of raw.split(/\r?\n/)) {
      if (line.startsWith("event:")) {
        event = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (!dataLines.length) return null;

    let payload;
    try {
      payload = JSON.parse(dataLines.join("\n"));
    } catch {
      throw new Error("The server sent an invalid streaming event.");
    }

    return { event, data: payload };
  }

  try {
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
          throw new Error(
            parsed.data?.message || "The AI provider could not complete the response."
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
          throw new Error(parsed.data?.message || "Streaming failed.");
        }
        if (parsed.event === "done") completed = true;
        yield parsed;
      }
    }

    if (!completed) {
      throw new Error("The response stream ended unexpectedly. Please retry.");
    }
  } finally {
    if (signal?.aborted) {
      await reader.cancel().catch(() => {});
    }
    reader.releaseLock();
  }
}
