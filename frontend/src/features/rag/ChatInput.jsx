import { useState } from "react";

export default function ChatInput({ onSend, onStop, loading }) {
  const [question, setQuestion] = useState("");

  function submit(event) {
    event.preventDefault();
    const value = question.trim();

    if (!value || loading) return;

    onSend(value);
    setQuestion("");
  }

  return (
    <form className="rag-input-form" onSubmit={submit}>
      <label className="rag-input-label" htmlFor="rag-question">
        Ask your knowledge base
      </label>

      <textarea
        id="rag-question"
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        placeholder="Ask something about your uploaded documents..."
        maxLength={4000}
        rows={3}
        disabled={loading}
      />

      <div className="rag-input-actions">
        <span>{question.length}/4000</span>

        {loading ? (
          <button type="button" className="secondary-button" onClick={onStop}>
            Stop generating
          </button>
        ) : (
          <button
            type="submit"
            className="primary-button"
            disabled={!question.trim()}
          >
            Ask Cosmow
          </button>
        )}
      </div>
    </form>
  );
}
