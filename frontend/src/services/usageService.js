import { apiRequest } from "../lib/apiClient.js";

export function getAIUsage({ signal } = {}) {
  return apiRequest("ai/usage", { signal });
}
