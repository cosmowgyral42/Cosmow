import { supabase } from "./supabase.js";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1"
).replace(/\/+$/, "");

const BACKEND_ORIGIN = (
  import.meta.env.VITE_BACKEND_ORIGIN || "http://localhost:8000"
).replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, { status, requestId, retryAfter, detail, cause } = {}) {
    super(message, { cause });
    this.name = "ApiError";
    this.status = status;
    this.requestId = requestId;
    this.retryAfter = retryAfter;
    this.detail = detail;
  }

  get category() {
    if (this.status === 401 || this.status === 403) return "authentication";
    if (this.status === 429) return "quota";
    if (this.status >= 500) return "server";
    if (this.status >= 400) return "request";
    if (!this.status) return "network";
    return "unknown";
  }
}

export function toApiError(error) {
  if (error instanceof ApiError) return error;
  if (error?.name === "AbortError") return error;

  return new ApiError(
    "Unable to connect to Cosmow. Check your internet connection and try again.",
    { cause: error }
  );
}

async function readResponseBody(response) {
  const text = await response.text();
  if (!text) return null;

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  return text;
}

function getErrorMessage(payload) {
  if (typeof payload === "string") return payload || "API request failed.";

  if (payload && typeof payload === "object") {
    const detail = payload.detail ?? payload.message;

    if (typeof detail === "string") return detail;

    if (Array.isArray(detail)) {
      return detail
        .map((item) => item.msg || item.message || "Invalid request.")
        .join("; ");
    }
  }

  return "API request failed.";
}

export async function apiErrorFromResponse(response) {
  const payload = await readResponseBody(response);

  return new ApiError(getErrorMessage(payload), {
    status: response.status,
    requestId: response.headers.get("x-request-id"),
    retryAfter: response.headers.get("retry-after"),
    detail: payload,
  });
}

async function request(url, options = {}) {
  const headers = new Headers(options.headers || {});

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  if (options.body) {
    const isFormData =
      typeof FormData !== "undefined" &&
      options.body instanceof FormData;

    if (!isFormData && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  }

  let response;

  try {
    response = await fetch(url, { ...options, headers });
  } catch (error) {
    throw toApiError(error);
  }

  if (!response.ok) {
    throw await apiErrorFromResponse(response);
  }

  return response.status === 204 ? null : readResponseBody(response);
}

const inFlightGetRequests = new Map();

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});

  if (supabase) {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
      throw new ApiError(
        "Unable to read your authentication session. Please sign in again.",
        { status: 401, cause: error }
      );
    }

    const accessToken = data.session?.access_token;

    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  const url = `${API_BASE_URL}/${path.replace(/^\/+/, "")}`;
  const method = (options.method || "GET").toUpperCase();

  if (method !== "GET") {
    return request(url, { ...options, headers });
  }

  const requestKey = `${url}::${headers.get("Authorization") || ""}`;
  const existingRequest = inFlightGetRequests.get(requestKey);

  if (existingRequest) return existingRequest;

  const pendingRequest = request(url, { ...options, headers })
    .finally(() => inFlightGetRequests.delete(requestKey));

  inFlightGetRequests.set(requestKey, pendingRequest);
  return pendingRequest;
}

export async function checkBackendHealth() {
  return request(`${BACKEND_ORIGIN}/health/live`);
}
export function getErrorCategory(error) {
  const message = (error?.message || "").toLowerCase();

  if (error?.name === "AbortError") return "cancelled";
  if (message.includes("timed out")) return "timeout";

  if (error?.status === 401 || error?.status === 403) {
    return "authentication";
  }

  if (message.includes("daily ai request limit")) {
    return "app-quota";
  }

  if (
    message.includes("gemini request limit") ||
    message.includes("provider rate limit") ||
    message.includes("rate limit reached")
  ) {
    return "provider-quota";
  }

  if (error?.status === 429) return "quota";
  if (error?.status >= 500) return "server";
  if (!error?.status) return "network";

  return "request";
}

export function getFriendlyErrorMessage(error) {
  switch (getErrorCategory(error)) {
    case "cancelled":
      return "Generation was stopped.";

    case "authentication":
      return "Your session has expired. Please sign in again.";

    case "app-quota":
      return "You've reached your daily AI usage limit. Try again after your quota resets.";

    case "provider-quota":
      return "The AI provider is temporarily rate-limiting requests. Please wait before trying again.";

    case "quota":
      return "A usage limit has been reached. Please try again later.";

    case "server":
      return "Cosmow's AI service is temporarily unavailable. Please try again later.";

    case "timeout":
      return "The request took too long. Please try again.";
    case "network":
      return "Unable to connect to Cosmow. Check your internet connection.";

    default:
      return error?.message || "Something went wrong. Please try again.";
  }
}
