import { useCallback, useEffect, useRef, useState } from "react";
import {
  listDocuments,
  uploadDocument as uploadDocumentRequest,
  embedDocument as embedDocumentRequest,
  deleteDocument as deleteDocumentRequest,
  fetchDocumentChunks as fetchDocumentChunksRequest,
} from "../features/documents/documentService.js";

const MAX_FILE_SIZE = 1024 * 1024;
const ALLOWED_EXTENSIONS = [".txt", ".md"];

export default function useDocuments({ limit = 20 } = {}) {
  const [documents, setDocuments] = useState([]);
  const [total, setTotal] = useState(0);
  const [indexedCount, setIndexedCount] = useState(0);
  const [uploadedCount, setUploadedCount] = useState(0);
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [embeddingId, setEmbeddingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [chunks, setChunks] = useState([]);
  const [chunksDocumentId, setChunksDocumentId] = useState(null);
  const [chunksLoading, setChunksLoading] = useState(false);
  const [chunksError, setChunksError] = useState("");

  const requestSequence = useRef(0);
  const chunkRequestSequence = useRef(0);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const load = useCallback(async (query = searchQuery, pageNumber = page) => {
    const requestId = ++requestSequence.current;
    setLoading(true);
    setLoadError("");

    try {
      const result = await listDocuments({
        q: query,
        limit,
        offset: (pageNumber - 1) * limit,
      });

      if (!result || !Array.isArray(result.items)) {
        throw new Error("The server returned an unexpected document list.");
      }

      if (requestId === requestSequence.current) {
        setDocuments(result.items);
        setTotal(result.total);
        setIndexedCount(result.indexed_count);
        setUploadedCount(result.uploaded_count);
      }

      return result;
    } catch (err) {
      if (requestId === requestSequence.current) {
        setLoadError(err.message || "Unable to load your documents.");
      }
      throw err;
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
      }
    }
  }, [limit, page, searchQuery]);

  const refresh = useCallback(
    () => load(searchQuery, page),
    [load, searchQuery, page]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      load(searchQuery, page).catch(() => {});
    }, 250);

    return () => clearTimeout(timer);
  }, [load, searchQuery, page]);

  const updateSearch = useCallback((value) => {
    setSearchQuery(value);
    setPage(1);
  }, []);

  const upload = useCallback(async (file) => {
    setError("");
    if (!file) return;

    const extension = file.name.toLowerCase().slice(file.name.lastIndexOf("."));

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      setError("Only .txt and .md files are supported.");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError("File size must not exceed 1 MB.");
      return;
    }

    setUploading(true);

    try {
      const result = await uploadDocumentRequest(file);
      setSearchQuery("");
      setPage(1);
      await load("", 1);
      return result;
    } catch (err) {
      setError(err.message || "Document upload failed.");
      throw err;
    } finally {
      setUploading(false);
    }
  }, [load]);

  const embed = useCallback(async (documentId) => {
    if (embeddingId !== null) return;

    setError("");
    setEmbeddingId(documentId);

    try {
      const result = await embedDocumentRequest(documentId);
      await refresh();
      return result;
    } catch (err) {
      setError(err.message || "Cooking failed. Please try again.");
      throw err;
    } finally {
      setEmbeddingId(null);
    }
  }, [embeddingId, refresh]);

  const clearChunks = useCallback(() => {
    chunkRequestSequence.current += 1;
    setChunks([]);
    setChunksDocumentId(null);
    setChunksError("");
    setChunksLoading(false);
  }, []);

  const fetchChunks = useCallback(async (documentId) => {
    const requestId = ++chunkRequestSequence.current;

    setChunksLoading(true);
    setChunksError("");
    setChunks([]);
    setChunksDocumentId(documentId);

    try {
      const result = await fetchDocumentChunksRequest(documentId);

      if (!result || !Array.isArray(result.chunks)) {
        throw new Error("The server returned an unexpected chunk response.");
      }

      if (requestId === chunkRequestSequence.current) {
        setChunks(result.chunks);
      }

      return result;
    } catch (err) {
      if (requestId === chunkRequestSequence.current) {
        setChunksError(err.message || "Unable to fetch document chunks.");
      }
      throw err;
    } finally {
      if (requestId === chunkRequestSequence.current) {
        setChunksLoading(false);
      }
    }
  }, []);
  const remove = useCallback(async (documentId) => {
    if (deletingId !== null) return;

    setError("");
    setDeletingId(documentId);

    try {
      await deleteDocumentRequest(documentId);
      if (chunksDocumentId === documentId) clearChunks();

      if (documents.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        await refresh();
      }
    } catch (err) {
      setError(err.message || "Unable to delete this document.");
      throw err;
    } finally {
      setDeletingId(null);
    }
  }, [deletingId, documents.length, page, refresh, chunksDocumentId, clearChunks]);

  return {
    documents,
    total,
    indexedCount,
    uploadedCount,
    chunks,
    chunksDocumentId,
    chunksLoading,
    chunksError,
    fetchChunks,
    clearChunks,
    page,
    setPage,
    totalPages,
    searchQuery,
    setSearchQuery: updateSearch,
    loading,
    uploading,
    embeddingId,
    deletingId,
    error,
    loadError,
    setError,
    upload,
    embed,
    remove,
    refresh,
  };
}
