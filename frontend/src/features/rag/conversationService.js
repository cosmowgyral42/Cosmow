import { apiRequest } from "../../lib/apiClient.js";

export async function listConversations() {
  const result = await apiRequest("/conversations");
  return Array.isArray(result) ? result : result?.conversations || result?.items || [];
}

export async function createConversation(title = "New conversation") {
  return apiRequest("/conversations", {
    method: "POST",
    body: JSON.stringify({ title }),
  });
}

export async function getConversationMessages(id) {
  const result = await apiRequest(`/conversations/${id}/messages`);
  return Array.isArray(result) ? result : result?.messages || result?.items || [];
}

export async function deleteConversation(id) {
  return apiRequest(`/conversations/${id}`, { method: "DELETE" });
}
