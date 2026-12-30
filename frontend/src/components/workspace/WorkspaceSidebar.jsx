import { Link, NavLink } from "react-router-dom";

export default function WorkspaceSidebar({
  documents = [],
  documentsLoading = false,
  documentsError = "",
  userEmail,
  isOpen,
  onClose,
  onLogout,
}) {
  return (
    <aside
      id="cw-primary-navigation"
      className={`cw-sidebar ${isOpen ? "is-open" : ""}`}
      aria-label="Workspace navigation"
      aria-hidden={isMobile && !isOpen}
      inert={isMobile && !isOpen}
    >
      <Link className="cw-brand" to="/dashboard" onClick={onClose}>
        <span className="cw-brand-mark" aria-hidden="true">C</span>
        <span>COSMOW</span>
      </Link>

      <nav className="cw-navigation" aria-label="Main navigation">
        <NavLink
          to="/dashboard"
          onClick={onClose}
          className={({ isActive }) =>
            `cw-nav-link ${isActive ? "is-active" : ""}`
          }
        >
          <span className="cw-nav-icon" aria-hidden="true">⌂</span>
          <span className="cw-nav-label">Dashboard</span>
        </NavLink>

        <NavLink
          to="/documents"
          onClick={onClose}
          className={({ isActive }) =>
            `cw-nav-link ${isActive ? "is-active" : ""}`
          }
        >
          <span className="cw-nav-icon" aria-hidden="true">▤</span>
          <span className="cw-nav-label">Documents</span>
        </NavLink>

        <NavLink
          to="/chat"
          onClick={onClose}
          className={({ isActive }) =>
            `cw-nav-link ${isActive ? "is-active" : ""}`
          }
        >
          <span className="cw-nav-icon" aria-hidden="true">✧</span>
          <span className="cw-nav-label">Chat</span>
        </NavLink>
      </nav>

      <section className="cw-sidebar-documents" aria-labelledby="cw-documents-heading">
        <div className="cw-sidebar-section-heading">
          <span id="cw-documents-heading">Your documents</span>
          <span aria-label={`${documents.length} documents`}>
            {documents.length}
          </span>
        </div>

        {documentsLoading ? (
          <p className="cw-sidebar-muted" role="status">Loading documents...</p>
        ) : documentsError ? (
          <p className="cw-sidebar-error" role="status">Documents unavailable</p>
        ) : documents.length === 0 ? (
          <p className="cw-sidebar-muted">No documents uploaded yet.</p>
        ) : (
          <ul className="cw-document-links">
            {documents.map((document) => (
              <li key={document.id}>
                <Link to="/documents" onClick={onClose}>
                  <span className="cw-document-dot" aria-hidden="true" />
                  <span className="cw-document-name">
                    {document.title ||
                      document.original_filename ||
                      "Untitled document"}
                  </span>
                  <span
                    className={
                      document.status === "indexed"
                        ? "cw-document-status is-indexed"
                        : "cw-document-status"
                    }
                    title={document.status || "Unknown status"}
                    aria-label={document.status || "Unknown status"}
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="cw-sidebar-footer">
        <div className="cw-account">
          <span className="cw-account-avatar" aria-hidden="true">
            {userEmail?.charAt(0).toUpperCase() || "U"}
          </span>
          <span className="cw-account-email">
            {userEmail || "Account"}
          </span>
        </div>

        <button
          className="cw-signout-button"
          type="button"
          onClick={onLogout}
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}
