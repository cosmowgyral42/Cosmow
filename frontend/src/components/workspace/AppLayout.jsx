import { useEffect, useRef, useState } from "react";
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
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;

    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(media.matches);

    update();
    media.addEventListener?.("change", update);

    return () => media.removeEventListener?.("change", update);
  }, []);

  const accountMenuRef = useRef(null);
  const accountTriggerRef = useRef(null);
  const menuButtonRef = useRef(null);

  const pageTitles = {
    "/dashboard": "Dashboard",
    "/documents": "Documents",
    "/chat": "Ask Cosmow",
  };

  const pageTitle = pageTitles[location.pathname] || "Cosmow";

  useEffect(() => {
    setSidebarOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!sidebarOpen && !accountOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key !== "Escape") return;

      if (accountOpen) {
        setAccountOpen(false);
        accountTriggerRef.current?.focus();
      } else if (sidebarOpen) {
        setSidebarOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [sidebarOpen, accountOpen]);

  useEffect(() => {
    if (!accountOpen) return undefined;

    function handlePointerDown(event) {
      if (!accountMenuRef.current?.contains(event.target)) {
        setAccountOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [accountOpen]);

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
          isMobile={isMobile}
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
              ref={menuButtonRef}
              type="button"
              className="cw-menu-button"
              aria-label={sidebarOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={sidebarOpen}
              aria-controls="cw-primary-navigation"
              onClick={() => setSidebarOpen((open) => !open)}
            >
              ☰
            </button>

            <div className="cw-header-context">
              <h1>{pageTitle}</h1>
              <p>Your Cosmow workspace</p>
            </div>

            <div className="cw-account-menu" ref={accountMenuRef}>
              <button
                ref={accountTriggerRef}
                type="button"
                className="cw-account-trigger"
                aria-expanded={accountOpen}
                aria-controls="cw-account-dropdown"
                onClick={() => setAccountOpen((open) => !open)}
              >
                <span className="cw-account-avatar" aria-hidden="true">
                  {user?.email?.charAt(0).toUpperCase() || "U"}
                </span>
                <span className="cw-account-trigger-label">My account</span>
                <span aria-hidden="true">⌄</span>
              </button>

              {accountOpen && (
                <div
                  id="cw-account-dropdown"
                  className="cw-account-dropdown"
                  aria-label="Account options"
                >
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
                  <button type="button" onClick={handleLogout}>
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
