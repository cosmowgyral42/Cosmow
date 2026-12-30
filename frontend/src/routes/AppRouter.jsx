import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";
import ProtectedRoute from "./ProtectedRoute.jsx";
import AppLayout from "../components/workspace/AppLayout.jsx";

const LoginPage = lazy(() => import("../pages/LoginPage.jsx"));
const SignupPage = lazy(() => import("../pages/SignupPage.jsx"));
const DashboardPage = lazy(() => import("../pages/DashboardPage.jsx"));
const DocumentsPage = lazy(() => import("../pages/DocumentsPage.jsx"));
const ChatPage = lazy(() => import("../pages/ChatPage.jsx"));

function HomeRedirect() {
  const { loading, isAuthenticated } = useAuth();

  if (loading) {
    return <main className="auth-shell"><p>Loading Cosmow...</p></main>;
  }

  return <Navigate to={isAuthenticated ? "/dashboard" : "/login"} replace />;
}

export default function AppRouter() {
  return (
    <Suspense fallback={<main className="auth-shell"><p>Loading Cosmow...</p></main>}>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/chat" element={<ChatPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
