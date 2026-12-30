import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { supabase } from "../../lib/supabase.js";
import { apiRequest, ApiError } from "../../lib/apiClient.js";
import * as authService from "./authService.js";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      setAuthError("Supabase is not configured. Check frontend/.env.");
      return undefined;
    }

    let active = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;

      if (event === "TOKEN_REFRESHED") {
        setSession(nextSession);
        return;
      }

      setSession(nextSession);

      if (!nextSession) {
        setUser(null);
        setAuthError("");
        setLoading(false);
      } else {
        setLoading(true);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;

    if (!session) {
      setUser(null);
      setLoading(false);
      return undefined;
    }

    setUser(null);
    setAuthError("");
    setLoading(true);

    async function clearInvalidSession() {
      const { error } = await supabase.auth.signOut();

      if (error) {
        throw new ApiError(
          "Your session has expired. Please sign in again.",
          { status: 401, cause: error }
        );
      }
    }

    async function verifySession() {
      try {
        let profile;

        try {
          profile = await apiRequest("auth/me");
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 401) {
            throw error;
          }

          const { data, error: refreshError } =
            await supabase.auth.refreshSession();

          if (refreshError || !data.session?.access_token) {
            await clearInvalidSession();
            return;
          }

          try {
            profile = await apiRequest("auth/me");
          } catch (retryError) {
            if (
              retryError instanceof ApiError &&
              retryError.status === 401
            ) {
              await clearInvalidSession();
              return;
            }
            throw retryError;
          }
        }

        if (active) {
          setUser(profile);
          setAuthError("");
        }
      } catch (error) {
        if (active) {
          setUser(null);
          setAuthError(
            error.message || "Could not verify your account with the backend."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    verifySession();

    return () => {
      active = false;
    };
  }, [session?.user?.id]);

  const register = useCallback(
    (email, password) => authService.signUp(email, password),
    []
  );

  const login = useCallback(
    (email, password) => authService.signIn(email, password),
    []
  );

  const logout = useCallback(
    () => authService.signOut(),
    []
  );

  const value = useMemo(
    () => ({
      session,
      user,
      loading,
      authError,
      isAuthenticated: Boolean(session && user),
      register,
      login,
      logout,
    }),
    [session, user, loading, authError, register, login, logout]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
