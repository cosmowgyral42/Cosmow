import SourceCitation from "./SourceCitation.jsx";

export default function ChatMessage({ message, onSourceSelect }) {
  const isAssistant = message.role === "assistant";

  return (
    <article className={`rag-message ${message.role}`}>
      <div className="rag-message-label">
        {isAssistant ? "COSMOW AI" : "YOU"}
      </div>

      <div className="rag-message-content">
        {message.content ||
          (message.status === "streaming" ? message.stage : "")}

        {message.status === "streaming" && (
          <span className="rag-stream-cursor" aria-label="Generating">
            ▋
          </span>
        )}
      </div>

      {message.status === "streaming" && message.content && message.stage && (
        <p className="cw-stream-stage" role="status">
          <span className="cw-stream-dot" />
          {message.stage}
        </p>
      )}

      {message.status === "error" && (
        <p className="rag-message-error" role="alert">
          {message.error}
        </p>
      )}

      {message.status === "cancelled" && (
        <p className="rag-message-note">Generation stopped.</p>
      )}

      {isAssistant && (
        <SourceCitation
          sources={message.sources || []}
          onSourceSelect={onSourceSelect}
        />
      )}
    </article>
  );
}
