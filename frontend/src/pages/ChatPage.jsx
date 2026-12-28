import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";
import ChatInterface from "../features/rag/ChatInterface.jsx";

export default function ChatPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch {
      // Keep the current page if sign-out fails.
    }
  }

  return (
    <main className="dashboard-shell">
      <header className="dashboard-topbar">
        <Link className="auth-brand" to="/dashboard">COSMOW</Link>
        <nav className="rag-nav" aria-label="Workspace navigation">
          <Link to="/dashboard">Dashboard</Link>
          <Link to="/documents">Documents</Link>
          <span aria-current="page">Chat</span>
          <button className="secondary-button" type="button" onClick={handleLogout}>
            Sign out
          </button>
        </nav>
        <span className="rag-account-email">{user?.email}</span>
      </header>

      <div className="rag-page-content">
        <ChatInterface />
      </div>
    </main>
  );
}
