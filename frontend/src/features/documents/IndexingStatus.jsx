export default function IndexingStatus({ document, isEmbedding = false }) {
  if (isEmbedding) {
    return (
      <span className="cos-status pending">
        Cooking your document...
      </span>
    );
  }

  if (document.status === "indexed") {
    return (
      <span className="cos-status success">
        Cooked · Ready for RAG
      </span>
    );
  }

  if (document.status === "uploaded") {
    return (
      <span className="cos-status pending">
        Uploaded · Ready to cook
      </span>
    );
  }

  return (
    <span className="cos-status">
      Status: {document.status || "Unknown"}
    </span>
  );
}
