export default function SourceCitation({
  sources = [],
  onSourceSelect,
}) {
  if (!sources.length) return null;

  return (
    <section className="rag-sources" aria-label="Answer sources">
      <h3>Sources</h3>

      <div className="rag-source-list">
        {sources.map((source, index) => (
          <button
            className="rag-source-card cw-citation-button"
            type="button"
            key={source.reference || source.chunk_id || index}
            onClick={() => onSourceSelect?.(source)}
          >
            <span className="cw-citation-number">
              {source.reference || index + 1}
            </span>

            <span className="cw-citation-details">
              <strong>
                {source.title || source.original_filename || "Document"}
              </strong>

              {source.excerpt && <span>{source.excerpt}</span>}
            </span>

            <span className="cw-citation-open">View source →</span>
          </button>
        ))}
      </div>
    </section>
  );
}
