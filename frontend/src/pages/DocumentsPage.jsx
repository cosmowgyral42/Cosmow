import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";
import useDocuments from "../hooks/useDocuments.js";
import UploadZone from "../features/documents/UploadZone.jsx";
import DocumentList from "../features/documents/DocumentList.jsx";
import "../features/documents/documents.css";
import "../pages/dashboard.css";

export default function DocumentsPage() {
  const { logout } = useAuth();

  const {
    documents,
    total,
    indexedCount,
    uploadedCount,
    embeddingId,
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
    setSearchQuery,
    loading,
    uploading,
    deletingId,
    error,
    loadError,
    refresh,
    setError,
    upload,
    embed,
    remove,
  } = useDocuments({ limit: 20 });

  async function handleUpload(file) {
    try {
      await upload(file);
    } catch {
      // The hook exposes the API error.
    }
  }

  async function handleEmbed(documentId) {
    try {
      await embed(documentId);
    } catch {
      // The hook exposes the API error.
    }
  }

  async function handleFetchChunks(documentId) {
    try {
      await fetchChunks(documentId);
    } catch {
      // The hook exposes the chunk error.
    }
  }

  function handleCloseChunks() {
    clearChunks();
  }

  async function handleDelete(documentId) {
    const confirmed = window.confirm(
      "Permanently delete this document and its cooked content?"
    );

    if (!confirmed) return;

    try {
      await remove(documentId);
    } catch {
      // The hook exposes the API error.
    }
  }

  return (
    <main className="documents-page">
      <header className="documents-header">
        <div>
          <Link className="cos-back-link" to="/dashboard">
            Back to Dashboard
          </Link>
          <h1>Your knowledge base</h1>
          <p>
            Upload a document and let Cosmow cook it. Then ask questions
            about its contents.
          </p>
        </div>

        <button
          className="cos-button cos-button-secondary"
          type="button"
          onClick={logout}
        >
          Sign out
        </button>
      </header>

      <div className="documents-content">
        <UploadZone onUpload={handleUpload} uploading={uploading} />

        {error && (
          <div className="cos-error" role="alert">
            {error}
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        <div className="cos-document-toolbar">
          <h2 className="cos-section-heading">
            Your documents ({total})
          </h2>

          <label className="cos-search-label">
            <span>Search documents</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search by title..."
              maxLength={200}
            />
          </label>
        </div>

        <div className="cos-document-counts" aria-label="Document indexing totals">
          <span>
            Cooked: <strong>{loading ? "—" : indexedCount}</strong>
          </span>
          <span>
            Waiting to cook: <strong>{loading ? "—" : uploadedCount}</strong>
          </span>
        </div>

        {loading ? (
          <p role="status">Loading your documents...</p>
        ) : loadError ? (
          <div className="cos-error" role="alert">
            <p>{loadError}</p>
            <button
              className="cos-button cos-button-secondary"
              type="button"
              onClick={() => refresh().catch(() => {})}
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {total === 0 && searchQuery.trim() ? (
              <div className="cos-empty-state">
                <h3>No matching documents</h3>
                <p>Try another title or clear your search.</p>
              </div>
            ) : (
              <DocumentList
                documents={documents}
                onEmbed={handleEmbed}
                onDelete={handleDelete}
                onFetchChunks={handleFetchChunks}
                onCloseChunks={handleCloseChunks}
                chunks={chunks}
                chunksDocumentId={chunksDocumentId}
                chunksLoading={chunksLoading}
                chunksError={chunksError}
                deletingId={deletingId}
                embeddingId={embeddingId}
              />
            )}

            {total > 0 && (
              <nav className="cos-pagination" aria-label="Document pages">
                <button
                  className="cos-button cos-button-secondary"
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </button>

                <span>
                  Page {page} of {totalPages}
                </span>

                <button
                  className="cos-button cos-button-secondary"
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </main>
  );
}
