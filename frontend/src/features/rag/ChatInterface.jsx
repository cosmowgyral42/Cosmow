import { useEffect, useRef, useState } from "react";
import { streamRagAnswer } from "./ragService.js";
import ChatInput from "./ChatInput.jsx";
import ChatMessage from "./ChatMessage.jsx";

export default function ChatInterface() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const controllerRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    return () => controllerRef.current?.abort();
  }, []);

  function stopGeneration() {
    controllerRef.current?.abort();
  }

  async function sendQuestion(question) {
    if (loading) return;

    const controller = new AbortController();
    controllerRef.current = controller;

    const userId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();

    setError("");
    setLoading(true);

    setMessages((current) => [
      ...current,
      { id: userId, role: "user", content: question },
      {
        id: assistantId,
        role: "assistant",
        content: "",
        sources: [],
        status: "streaming",
      },
    ]);

    try {
      for await (const item of streamRagAnswer(question, {
        signal: controller.signal,
      })) {
        if (item.event === "sources") {
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, sources: item.data.sources || [] }
                : message
            )
          );
        }

        if (item.event === "token") {
          const token = item.data.content || "";

          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, content: message.content + token }
                : message
            )
          );
        }

        if (item.event === "done") {
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, status: "complete" }
                : message
            )
          );
        }
      }
    } catch (err) {
      const cancelled = err.name === "AbortError" || controller.signal.aborted;

      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId
            ? {
                ...message,
                status: cancelled ? "cancelled" : "error",
                error: cancelled ? "" : err.message,
              }
            : message
        )
      );

      if (!cancelled) setError(err.message || "Unable to generate an answer.");
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <section className="rag-chat">
      <div className="rag-chat-heading">
        <div>
          <p className="auth-eyebrow">YOUR KNOWLEDGE, CONNECTED</p>
          <h2>Ask Cosmow</h2>
          <p>Answers grounded in your uploaded documents.</p>
        </div>
      </div>

      <div className="rag-conversation" aria-live="polite">
        {messages.length === 0 ? (
          <div className="rag-empty">
            <span aria-hidden="true">✦</span>
            <h3>Your knowledge is ready.</h3>
            <p>Ask a question about your indexed documents to begin.</p>
          </div>
        ) : (
          messages.map((message) => (
            <ChatMessage key={message.id} message={message} />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <p className="rag-error-banner" role="alert">
          {error}
        </p>
      )}

      <ChatInput
        onSend={sendQuestion}
        onStop={stopGeneration}
        loading={loading}
      />
    </section>
  );
}
