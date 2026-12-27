import { useEffect, useState } from "react";

const CHUNKS_PER_PAGE = 10;

export default function ChunkViewer({
  chunks = [],
  loading,
  error,
  onClose,
}) {
  const [page, setPage] = useState(1);

  const totalPages = Math.max(
    1,
    Math.ceil(chunks.length / CHUNKS_PER_PAGE)
  );

  useEffect(() => {
    setPage(1);
  }, [chunks]);

  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * CHUNKS_PER_PAGE;
  const visibleChunks = chunks.slice(
    startIndex,
    startIndex + CHUNKS_PER_PAGE
  );

  return (
    <section className="cos-chunk-viewer" aria-label="Document chunks">
      <div className="cos-chunk-header">
        <div>
          <h4>Document chunks</h4>
          {!loading && !error && (
            <p>
              {chunks.length} chunks retrieved
            </p>
          )}
        </div>

        <button
          type="button"
          className="cos-button cos-button-secondary"
          onClick={onClose}
        >
          Hide Chunks
        </button>
      </div>

      {loading && (
        <p role="status">Fetching document chunks...</p>
      )}

      {error && (
        <p className="cos-error" role="alert">{error}</p>
      )}

      {!loading && !error && chunks.length === 0 && (
        <p className="cos-muted">No chunks found.</p>
      )}

      {!loading && !error && chunks.length > 0 && (
        <>
          <div className="cos-chunk-list">
            {visibleChunks.map((chunk) => (
              <article
                className="cos-chunk-card"
                key={chunk.id}
              >
                <div className="cos-chunk-meta">
                  <strong>Chunk {chunk.chunk_index + 1}</strong>
                  <span>{chunk.char_count} characters</span>
                </div>

                <p>{chunk.content}</p>
              </article>
            ))}
          </div>

          <div className="cos-chunk-pagination">
            <button
              type="button"
              className="cos-button cos-button-secondary"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
            >
              Previous
            </button>

            <span>
              Page {currentPage} of {totalPages}
            </span>

            <button
              type="button"
              className="cos-button cos-button-secondary"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
