import { useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import useDocuments from "../../hooks/useDocuments.js";
import WorkspaceSidebar from "./WorkspaceSidebar.jsx";
import "../../styles/workspace.css";

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const {
    documents,
    loading: documentsLoading,
    loadError: documentsError,
  } = useDocuments({ limit: 20 });

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const pageTitles = {
    "/dashboard": "Dashboard",
    "/documents": "Documents",
    "/chat": "Ask Cosmow",
  };

  const pageTitle = pageTitles[location.pathname] || "Cosmow";

  async function handleLogout() {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Sign out failed:", error);
    }
  }

  return (
    <div className="cosmow-workspace cw-app">
      <div className="cw-workspace-layout">
        <WorkspaceSidebar
          documents={documents}
          documentsLoading={documentsLoading}
          documentsError={documentsError}
          userEmail={user?.email}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onLogout={handleLogout}
        />

        {sidebarOpen && (
          <button
            type="button"
            className="cw-sidebar-backdrop"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <main className="cw-main">
          <header className="cw-chat-header">
            <button
              type="button"
              className="cw-menu-button"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
            >
              ☰
            </button>

            <div className="cw-header-context">
              <h1>{pageTitle}</h1>
              <p>Your Cosmow workspace</p>
            </div>

            <div className="cw-account-menu">
              <button
                type="button"
                className="cw-account-trigger"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((open) => !open)}
              >
                <span className="cw-account-avatar">
                  {user?.email?.charAt(0).toUpperCase() || "U"}
                </span>
                <span className="cw-account-trigger-label">
                  My account
                </span>
                <span aria-hidden="true">⌄</span>
              </button>

              {accountOpen && (
                <div className="cw-account-dropdown">
                  <p>{user?.email || "Signed in"}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      navigate("/dashboard");
                    }}
                  >
                    Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      navigate("/documents");
                    }}
                  >
                    My documents
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </header>

          <div className="cw-page-content">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
