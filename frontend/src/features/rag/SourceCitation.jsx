export default function SourceCitation({ sources = [] }) {
  if (!sources.length) return null;

  return (
    <section className="rag-sources" aria-label="Answer sources">
      <h3>Sources</h3>
      <div className="rag-source-list">
        {sources.map((source) => (
          <article className="rag-source-card" key={source.reference}>
            <div className="rag-source-heading">
              <strong>{source.reference}</strong>
              <span>{source.title || source.original_filename || "Document"}</span>
            </div>
            {source.excerpt && <p>{source.excerpt}</p>}
            {Number.isFinite(source.similarity) && (
              <small>
                Similarity: {(source.similarity * 100).toFixed(1)}%
              </small>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
