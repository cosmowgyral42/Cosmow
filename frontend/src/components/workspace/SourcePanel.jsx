export default function SourcePanel({
  sources = [],
  selectedSource,
  open,
  onClose,
}) {
  return (
    <aside
      className={`cw-source-panel ${open ? "is-open" : ""}`}
      aria-label="Retrieved document sources"
      aria-hidden={!open}
    >
      <header className="cw-source-header">
        <div>
          <h2>Sources</h2>
          <p>{sources.length} retrieved references</p>
        </div>

        <button
          type="button"
          className="cw-panel-close"
          onClick={onClose}
          aria-label="Close sources panel"
          tabIndex={open ? 0 : -1}
        >
          ×
        </button>
      </header>

      {!sources.length ? (
        <div className="cw-source-empty">
          <span aria-hidden="true">◇</span>
          <h3>No sources yet</h3>
          <p>Retrieved references will appear here after a question.</p>
        </div>
      ) : (
        <div className="cw-source-list">
          {sources.map((source, index) => {
            const selected =
              selectedSource &&
              (selectedSource.reference
                ? selectedSource.reference === source.reference
                : selectedSource.chunk_id === source.chunk_id);

            return (
              <article
                className={`cw-source-card ${selected ? "is-selected" : ""}`}
                key={source.reference || source.chunk_id || index}
              >
                <div className="cw-source-card-heading">
                  <span className="cw-source-number">
                    {source.reference || index + 1}
                  </span>

                  <h3>
                    {source.title ||
                      source.original_filename ||
                      "Document"}
                  </h3>
                </div>

                {source.excerpt && (
                  <p className="cw-source-excerpt">{source.excerpt}</p>
                )}

                {Number.isFinite(source.similarity) && (
                  <span className="cw-source-similarity">
                    Similarity: {(source.similarity * 100).toFixed(1)}%
                  </span>
                )}
              </article>
            );
          })}
        </div>
      )}
    </aside>
  );
}
