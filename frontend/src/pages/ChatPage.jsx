import { useCallback, useEffect, useState } from "react";
import ChatInterface from "../features/rag/ChatInterface.jsx";
import {
  listConversations,
  getConversationMessages,
  deleteConversation,
} from "../features/rag/conversationService.js";
import SourcePanel from "../components/workspace/SourcePanel.jsx";

export default function ChatPage() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [initialMessages, setInitialMessages] = useState([]);
  const [chatKey, setChatKey] = useState(0);
  const [sources, setSources] = useState([]);
  const [selectedSource, setSelectedSource] = useState(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");

  const refreshHistory = useCallback(async () => {
    try {
      setHistoryError("");
      const items = await listConversations();
      setConversations(items);
    } catch (err) {
      setHistoryError(err.message || "Unable to load conversation history.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  async function openConversation(item) {
    if (item.id === activeId) return;
    setHistoryError("");
    try {
      const messages = await getConversationMessages(item.id);
      setInitialMessages(messages.map((message) => ({
        ...message,
        id: message.id,
        sources: message.sources || [],
      })));
      setActiveId(item.id);
      setChatKey((key) => key + 1);
      setSources([]);
      setSelectedSource(null);
      setSourcesOpen(false);
    } catch (err) {
      setHistoryError(err.message || "Unable to open conversation.");
    }
  }

  function startNewChat() {
    setActiveId(null);
    setInitialMessages([]);
    setChatKey((key) => key + 1);
    setSources([]);
    setSelectedSource(null);
    setSourcesOpen(false);
  }

  function handleConversationCreated(created) {
    setActiveId(created.id);
    setConversations((current) => [
      created,
      ...current.filter((item) => item.id !== created.id),
    ]);
  }

  async function handleDelete(item) {
    if (!window.confirm("Delete this conversation and its messages?")) return;
    try {
      await deleteConversation(item.id);
      setConversations((current) => current.filter((entry) => entry.id !== item.id));
      if (activeId === item.id) startNewChat();
    } catch (err) {
      setHistoryError(err.message || "Unable to delete conversation.");
    }
  }

  function handleSourcesChange(nextSources) {
    setSources(nextSources);
    setSelectedSource(nextSources[0] || null);
    if (nextSources.length > 0) setSourcesOpen(true);
  }

  function handleSourceSelect(source) {
    setSelectedSource(source);
    setSourcesOpen(true);
  }

  return (
    <section className="cw-chat-page">
      <aside className="cw-chat-history" aria-label="Conversation history">
        <div className="cw-history-heading">
          <div>
            <p className="auth-eyebrow">YOUR WORKSPACE</p>
            <h2>Conversations</h2>
          </div>
          <button type="button" onClick={startNewChat}>+ New</button>
        </div>

        {historyError && (
  <div className="cw-history-error" role="alert">
    <p>{historyError}</p>
    <button type="button" onClick={refreshHistory}>
      Retry loading history
    </button>
  </div>
)}

        {historyLoading ? (
          <p className="cw-history-muted">Loading history...</p>
        ) : conversations.length === 0 ? (
          <p className="cw-history-muted">Your conversations will appear here.</p>
        ) : (
          <div className="cw-history-list">
            {conversations.map((item) => (
              <div
                className={`cw-history-item ${activeId === item.id ? "is-active" : ""}`}
                key={item.id}
              >
                <button
                  type="button"
                  className="cw-history-open"
                  onClick={() => openConversation(item)}
                  title={item.title || "New conversation"}
                >
                  <span>{item.title || "New conversation"}</span>
                  <small>{item.updated_at ? new Date(item.updated_at).toLocaleDateString() : ""}</small>
                </button>
                <button
                  type="button"
                  className="cw-history-delete"
                  aria-label={`Delete ${item.title || "conversation"}`}
                  title="Delete conversation"
                  onClick={() => handleDelete(item)}
                >?</button>
              </div>
            ))}
          </div>
        )}
      </aside>

      <div className="cw-chat-main">
        <div className="cw-chat-page-toolbar">
          <p>Ask questions about your indexed documents.</p>
          <button
            type="button"
            className={`cw-sources-toggle ${sourcesOpen ? "is-active" : ""}`}
            onClick={() => setSourcesOpen((open) => !open)}
            aria-expanded={sourcesOpen}
          >
            Sources {sources.length > 0 ? `(${sources.length})` : ""}
          </button>
        </div>

        <div className="cw-chat-region">
          <ChatInterface
            key={chatKey}
            conversationId={activeId}
            initialMessages={initialMessages}
            onConversationCreated={handleConversationCreated}
            onSourcesChange={handleSourcesChange}
            onSourceSelect={handleSourceSelect}
          />
        </div>
      </div>

      <SourcePanel
        sources={sources}
        selectedSource={selectedSource}
        open={sourcesOpen}
        onClose={() => setSourcesOpen(false)}
      />
    </section>
  );
}
