import { apiRequest } from "../../lib/apiClient.js";

export async function listDocuments({ q = "", limit = 20, offset = 0 } = {}) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });

  if (q.trim()) params.set("q", q.trim());

  return apiRequest(`documents/?${params.toString()}`);
}

export async function uploadDocument(file) {
  const formData = new FormData();
  formData.append("file", file);

  return apiRequest("documents/upload", {
    method: "POST",
    body: formData,
  });
}

export async function embedDocument(documentId) {
  return apiRequest(`documents/${documentId}/embed`, {
    method: "POST",
  });
}

export async function deleteDocument(documentId) {
  return apiRequest(`documents/${documentId}`, {
    method: "DELETE",
  });
}

export async function fetchDocumentChunks(documentId) {
  return apiRequest(`documents/${documentId}/chunks`);
}
