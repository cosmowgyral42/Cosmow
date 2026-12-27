import IndexingStatus from "./IndexingStatus.jsx";
import ChunkViewer from "./ChunkViewer.jsx";

export default function DocumentCard({
  document,
  onEmbed,
  onDelete,
  onFetchChunks,
  onCloseChunks,
  chunks = [],
  chunksLoading = false,
  chunksError = "",
  chunksOpen = false,
  deleting,
  embeddingId,
}) {
  const isEmbedding = embeddingId === document.id;
  const isIndexed = document.status === "indexed";
  const isCookingDisabled = embeddingId !== null && embeddingId !== undefined;

  return (
    <article className="cos-document-card">
      <div className="cos-document-icon">DOC</div>

      <div className="cos-document-info">
        <h3>{document.title || document.original_filename}</h3>

        <p>
          {document.original_filename}
          {document.file_size_bytes != null
            ? ` · ${(document.file_size_bytes / 1024).toFixed(1)} KB`
            : ""}
        </p>

        <IndexingStatus document={document} isEmbedding={isEmbedding} />
      </div>

      <div className="cos-document-actions">
        <button
          className="cos-button cos-button-secondary"
          type="button"
          disabled={isIndexed || isCookingDisabled}
          onClick={() => onEmbed(document.id)}
        >
          {isEmbedding
            ? "Cooking..."
            : isIndexed
              ? "Cooked"
              : "Start Cooking"}
        </button>

        <button
          className="cos-button cos-button-secondary"
          type="button"
          disabled={chunksLoading && chunksOpen}
          onClick={() => chunksOpen
            ? onCloseChunks()
            : onFetchChunks(document.id)}
        >
          {chunksLoading && chunksOpen
            ? "Fetching..."
            : chunksOpen
              ? "Hide Chunks"
              : "Fetch Chunks"}
        </button>

        <button
          className="cos-delete-button"
          type="button"
          disabled={deleting}
          onClick={() => onDelete(document.id)}
          aria-label={`Delete ${document.original_filename}`}
        >
          {deleting ? "Deleting..." : "Delete"}
        </button>
      </div>

      {chunksOpen && (
        <div className="cos-document-chunks">
          <ChunkViewer
            chunks={chunks}
            loading={chunksLoading}
            error={chunksError}
            onClose={onCloseChunks}
          />
        </div>
      )}
    </article>
  );
}
