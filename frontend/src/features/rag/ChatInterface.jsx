import { useEffect, useRef, useState } from "react";
import { streamRagAnswer } from "./ragService.js";
import { createConversation } from "./conversationService.js";
import { getFriendlyErrorMessage } from "../../lib/apiClient.js";
import ChatInput from "./ChatInput.jsx";
import ChatMessage from "./ChatMessage.jsx";

const suggestions = [
  "Summarize my uploaded documents",
  "What are the most important ideas?",
  "Find key facts and supporting evidence",
  "What topics appear across my documents?",
];

export default function ChatInterface({
  conversationId = null,
  initialMessages = [],
  onConversationCreated,
  onSourcesChange,
  onSourceSelect,
} = {}) {
  const [messages, setMessages] = useState(() => initialMessages.map((m) => ({
    ...m,
    id: m.id ?? crypto.randomUUID(),
    status: "complete",
  })));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const controllerRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  function stopGeneration() {
    controllerRef.current?.abort();
  }

  async function sendQuestion(question) {
    if (loading || !question.trim()) return;

    const controller = new AbortController();
    controllerRef.current = controller;
    const userId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();

    setError("");
    onSourcesChange?.([]);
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
        stage: "Searching documents",
      },
    ]);

    try {
      let activeId = conversationId;
      if (!activeId) {
        const created = await createConversation();
        activeId = created.id;
        if (!activeId) throw new Error("Conversation could not be created.");
        onConversationCreated?.(created);
      }

      for await (const item of streamRagAnswer(question, {
        signal: controller.signal,
        conversationId: activeId,
      })) {
        if (item.event === "sources") {
          const sources = item.data.sources || [];
          onSourcesChange?.(sources);
          setMessages((current) => current.map((message) =>
            message.id === assistantId
              ? { ...message, sources, stage: `Found ${sources.length} relevant sources` }
              : message
          ));
        }

        if (item.event === "token") {
          const token = item.data.content || "";
          setMessages((current) => current.map((message) =>
            message.id === assistantId
              ? { ...message, content: message.content + token, stage: "Writing answer" }
              : message
          ));
        }

        if (item.event === "done") {
          setMessages((current) => current.map((message) =>
            message.id === assistantId
              ? { ...message, status: "complete", stage: "" }
              : message
          ));
        }
      }
    } catch (err) {
      const cancelled = err.name === "AbortError" || controller.signal.aborted;
      setMessages((current) => current.map((message) =>
        message.id === assistantId
          ? {
              ...message,
              status: cancelled ? "cancelled" : "error",
              stage: "",
              error: cancelled ? "" : getFriendlyErrorMessage(err),
            }
          : message
      ));
      if (!cancelled) setError(getFriendlyErrorMessage(err));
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
            <span aria-hidden="true">?</span>
            <h3>Your knowledge is ready.</h3>
            <p>Choose a starting question or ask your own.</p>
            <div className="cw-suggestions">
              {suggestions.map((suggestion) => (
                <button key={suggestion} type="button" disabled={loading}
                  onClick={() => sendQuestion(suggestion)}>
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => (
            <ChatMessage key={message.id} message={message} onSourceSelect={onSourceSelect} />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="rag-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>Dismiss</button>
        </div>
      )}

      <ChatInput onSend={sendQuestion} onStop={stopGeneration} loading={loading} />
    </section>
  );
}
