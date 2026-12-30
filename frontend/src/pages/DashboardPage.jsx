import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";
import useDocuments from "../hooks/useDocuments.js";
import { getAIUsage } from "../services/usageService.js";
import "./dashboard.css";

function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleDateString();
}

export default function DashboardPage() {
  const { user, logout } = useAuth();

  const {
    documents,
    total,
    indexedCount,
    uploadedCount,
    loading,
    deletingId,
    loadError,
    refresh,
    remove,
  } = useDocuments({ limit: 5 });

  const navigate = useNavigate();
  const [usage, setUsage] = useState(null);
  const [usageLoading, setUsageLoading] = useState(true);
  const [usageError, setUsageError] = useState("");

  async function loadUsage(signal) {
    setUsageLoading(true);
    setUsageError("");

    try {
      const result = await getAIUsage({ signal });
      setUsage(result);
    } catch (error) {
      if (error.name !== "AbortError") {
        setUsageError(error.message || "Unable to load AI usage.");
      }
    } finally {
      if (!signal?.aborted) setUsageLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    loadUsage(controller.signal);
    return () => controller.abort();
  }, []);
  const [logoutError, setLogoutError] = useState("");
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    setBusy(true);
    setLogoutError("");

    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setLogoutError(err.message || "Unable to sign out.");
      setBusy(false);
    }
  }

  async function handleDelete(documentId) {
    const confirmed = window.confirm(
      "Permanently delete this document and its cooked content?"
    );

    if (!confirmed) return;

    try {
      await remove(documentId);
    } catch {
      // The hook exposes the API error.
    }
  }

  return (
    <main className="dashboard-shell">
      <header className="dashboard-topbar">
        <span className="auth-brand">COSMOW</span>

        <div className="dashboard-account">
          <span>{user?.email}</span>
          <div className="dashboard-profile-menu">
            <button
              className="secondary-button"
              type="button"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              My account ?
            </button>

            {menuOpen && (
              <div className="dashboard-dropdown">
                <span>{user?.email}</span>
                <button type="button" onClick={() => navigate("/documents")}>
                  My documents
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLogout}
                >
                  {busy ? "Signing out..." : "Sign out"}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <section className="dashboard-content">
        <p className="auth-eyebrow">YOUR WORKSPACE</p>
        <h1>Welcome back, {user?.email?.split("@")[0] || "Explorer"}.</h1>
        <p>Your knowledge garden, ready to grow. ??</p>

        <section className="dashboard-stats" aria-label="Document statistics">
          <article className="dashboard-stat-card">
            <span>Total documents</span>
            <strong>{loading ? "—" : total}</strong>
          </article>
          <article className="dashboard-stat-card">
            <span>Cooked</span>
            <strong>{loading ? "—" : indexedCount}</strong>
          </article>
          <article className="dashboard-stat-card">
            <span>Waiting to cook</span>
            <strong>{loading ? "—" : uploadedCount}</strong>
          </article>
        </section>

        <section className="dashboard-usage-card" aria-label="AI usage">
          <div className="dashboard-section-heading">
            <div>
              <h2>AI usage</h2>
              <p>Your daily AI request allowance.</p>
            </div>
            <span className="dashboard-usage-date">
              {usage?.usage_date || "Today"}
            </span>
          </div>

          {usageLoading && (
            <p className="dashboard-message" role="status">
              Loading usage...
            </p>
          )}

          {!usageLoading && usageError && (
            <div className="dashboard-message" role="alert">
              <p>{usageError}</p>
              <button
                className="secondary-button"
                type="button"
                onClick={() => loadUsage()}
              >
                Retry
              </button>
            </div>
          )}

          {!usageLoading && !usageError && usage && (
            <>
              <div className="dashboard-usage-numbers">
                <strong>{usage.used} / {usage.daily_limit}</strong>
                <span>{usage.remaining} remaining</span>
              </div>

              <div
                className="dashboard-usage-track"
                role="progressbar"
                aria-label="Daily AI requests used"
                aria-valuemin={0}
                aria-valuemax={usage.daily_limit}
                aria-valuenow={Math.min(
                  usage.daily_limit,
                  usage.used + usage.reserved
                )}
              >
                <div
                  className="dashboard-usage-fill"
                  style={{
                    width: `${usage.daily_limit > 0
                      ? Math.min(100, ((usage.used + usage.reserved) / usage.daily_limit) * 100)
                      : 0}%`
                  }}
                />
              </div>

              <p className="dashboard-usage-note">
                {usage.reserved > 0
                  ? `${usage.reserved} request(s) currently processing. `
                  : ""}
                Daily allowance resets on {usage.reset_date}.
              </p>
            </>
          )}
        </section>
        <section className="dashboard-main-card">
          <div className="dashboard-section-heading">
            <div>
              <h2>Recent documents</h2>
              <p>Your latest additions to Cosmow.</p>
            </div>
            <button
              className="secondary-button"
              onClick={() => navigate("/documents")}
            >
              View all
            </button>
          </div>

          {loading && (
            <p className="dashboard-message" role="status">
              Loading your knowledge garden...
            </p>
          )}

          {!loading && loadError && (
            <div className="dashboard-message" role="alert">
              <p>{loadError}</p>
              <button className="secondary-button" onClick={() => refresh().catch(() => {})}>
                Try again
              </button>
            </div>
          )}

          {!loading && !loadError && total === 0 && (
            <div className="dashboard-empty">
              <span className="dashboard-empty-icon">{"\u2728"}</span>
              <h3>Your garden is waiting.</h3>
              <p>Upload your first document to start building your knowledge base.</p>
              <button
                className="primary-button"
                onClick={() => navigate("/documents")}
              >
                Upload a document
              </button>
            </div>
          )}

          {!loading && !loadError && documents.length > 0 && (
            <div className="dashboard-document-list">
              {documents.map((doc) => (
                <article className="dashboard-document-row" key={doc.id}>
                  <div className="dashboard-document-info">
                    <strong>{doc.original_filename || doc.title}</strong>
                    <span>{formatDate(doc.created_at)}</span>
                  </div>

                  <div className="dashboard-row-actions">
                    <span className={`dashboard-status ${doc.status}`}>
                      {doc.status === "indexed"
                        ? "Cooked"
                        : "Waiting to cook"}
                    </span>

                    <button
                      className="cos-delete-button"
                      type="button"
                      disabled={deletingId === doc.id}
                      onClick={() => handleDelete(doc.id)}
                    >
                      {deletingId === doc.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="dashboard-profile-card">
          <div>
            <h2>Your account</h2>
            <p>{user?.email}</p>
          </div>
          <span className={user?.is_active ? "account-active" : "account-inactive"}>
            {user?.is_active ? "Active account" : "Inactive account"}
          </span>
        </section>

        <section className="dashboard-quick-action">
          <div>
            <h2>Ready to add more knowledge?</h2>
            <p>Keep your ideas, notes and documents together.</p>
          </div>
          <button
            className="primary-button"
            onClick={() => navigate("/documents")}
          >
            Open documents
          </button>
        </section>

        {logoutError && (
          <p className="form-error" role="alert">{logoutError}</p>
        )}
      </section>
    </main>
  );
}
