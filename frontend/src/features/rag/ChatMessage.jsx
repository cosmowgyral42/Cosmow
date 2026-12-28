import SourceCitation from "./SourceCitation.jsx";

export default function ChatMessage({ message }) {
  const isAssistant = message.role === "assistant";

  return (
    <article className={`rag-message ${message.role}`}>
      <div className="rag-message-label">
        {isAssistant ? "COSMOW AI" : "YOU"}
      </div>

      <div className="rag-message-content">
        {message.content || (message.status === "streaming" ? "Thinking..." : "")}
        {message.status === "streaming" && (
          <span className="rag-stream-cursor" aria-label="Generating">▋</span>
        )}
      </div>

      {message.status === "error" && (
        <p className="rag-message-error" role="alert">{message.error}</p>
      )}

      {message.status === "cancelled" && (
        <p className="rag-message-note">Generation stopped.</p>
      )}

      {isAssistant && <SourceCitation sources={message.sources || []} />}
    </article>
  );
}
