import DocumentCard from "./DocumentCard.jsx";

export default function DocumentList({
  documents,
  onEmbed,
  onDelete,
  onFetchChunks,
  onCloseChunks,
  chunks = [],
  chunksDocumentId,
  chunksLoading,
  chunksError,
  deletingId,
  embeddingId,
}) {
  if (!documents.length) {
    return (
      <div className="cos-empty-state">
        <h3>No documents uploaded yet</h3>
        <p>Your uploaded documents will appear here.</p>
      </div>
    );
  }

  return (
    <div className="cos-document-list">
      {documents.map((document) => {
        const chunksOpen = chunksDocumentId === document.id;

        return (
          <DocumentCard
            key={document.id}
            document={document}
            onEmbed={onEmbed}
            onDelete={onDelete}
            onFetchChunks={onFetchChunks}
            onCloseChunks={onCloseChunks}
            chunks={chunksOpen ? chunks : []}
            chunksLoading={chunksOpen && chunksLoading}
            chunksError={chunksOpen ? chunksError : ""}
            chunksOpen={chunksOpen}
            deleting={deletingId === document.id}
            embeddingId={embeddingId}
          />
        );
      })}
    </div>
  );
}
