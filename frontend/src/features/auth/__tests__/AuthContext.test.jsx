 // @vitest-environment jsdom
import React from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  refreshSession: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
  authCallback: null,
}));

vi.mock("../../../lib/supabase.js", () => ({
  supabase: {
    auth: {
      onAuthStateChange: mocks.onAuthStateChange,
      refreshSession: mocks.refreshSession,
      signOut: mocks.signOut,
    },
  },
}));

vi.mock("../../../lib/apiClient.js", () => ({
  apiRequest: mocks.apiRequest,
  ApiError: class ApiError extends Error {
    constructor(message, options = {}) {
      super(message);
      this.name = "ApiError";
      this.status = options.status;
    }
  },
}));

import { AuthContext, AuthProvider } from "../AuthContext.jsx";

function Consumer() {
  const auth = React.useContext(AuthContext);

  return (
    <div>
      <span data-testid="loading">{String(auth.loading)}</span>
      <span data-testid="authenticated">{String(auth.isAuthenticated)}</span>
      <span data-testid="user">{auth.user?.email || "none"}</span>
      <span data-testid="error">{auth.authError}</span>
    </div>
  );
}

const session = {
  access_token: "access-token",
  user: { id: "user-1" },
};

function emit(event, nextSession = session) {
  act(() => mocks.authCallback(event, nextSession));
}

describe("AuthProvider session verification", () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset();
    mocks.refreshSession.mockReset();
    mocks.signOut.mockReset();
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.onAuthStateChange.mockReset();

    mocks.onAuthStateChange.mockImplementation((callback) => {
      mocks.authCallback = callback;
      return {
        data: {
          subscription: { unsubscribe: vi.fn() },
        },
      };
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("verifies a valid session", async () => {
    mocks.apiRequest.mockResolvedValue({ email: "user@example.com" });

    render(<AuthProvider><Consumer /></AuthProvider>);
    emit("SIGNED_IN");

    expect(await screen.findByText("user@example.com")).toBeTruthy();
    expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
    expect(mocks.refreshSession).not.toHaveBeenCalled();
  });

  it("refreshes an expired session and verifies the profile again", async () => {
    mocks.apiRequest
      .mockRejectedValueOnce(
        Object.assign(new Error("Unauthorized"), { status: 401 })
      )
      .mockResolvedValueOnce({ email: "user@example.com" });

    // Use the mocked ApiError class so instanceof behaves like production.
    const { ApiError } = await import("../../../lib/apiClient.js");
    mocks.apiRequest.mockReset();
    mocks.apiRequest
      .mockRejectedValueOnce(new ApiError("Unauthorized", { status: 401 }))
      .mockResolvedValueOnce({ email: "user@example.com" });

    mocks.refreshSession.mockImplementation(async () => {
      emit("TOKEN_REFRESHED", {
        ...session,
        access_token: "new-access-token",
      });

      return {
        data: { session: { ...session, access_token: "new-access-token" } },
        error: null,
      };
    });

    render(<AuthProvider><Consumer /></AuthProvider>);
    emit("SIGNED_IN");

    expect(await screen.findByText("user@example.com")).toBeTruthy();
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    expect(mocks.apiRequest).toHaveBeenCalledTimes(2);
  });

  it("clears the session when refresh fails", async () => {
    const { ApiError } = await import("../../../lib/apiClient.js");

    mocks.apiRequest.mockRejectedValue(
      new ApiError("Unauthorized", { status: 401 })
    );
    mocks.refreshSession.mockResolvedValue({
      data: { session: null },
      error: new Error("Refresh failed"),
    });

    render(<AuthProvider><Consumer /></AuthProvider>);
    emit("SIGNED_IN");

    await vi.waitFor(() => {
      expect(mocks.signOut).toHaveBeenCalledTimes(1);
    });

    expect(screen.getByTestId("authenticated").textContent).toBe("false");
    expect(screen.getByTestId("user").textContent).toBe("none");
    expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
  });

  it("does not refresh for non-401 errors", async () => {
    mocks.apiRequest.mockRejectedValue(new Error("Backend unavailable"));

    render(<AuthProvider><Consumer /></AuthProvider>);
    emit("SIGNED_IN");

    expect(await screen.findByText("Backend unavailable")).toBeTruthy();
    expect(mocks.refreshSession).not.toHaveBeenCalled();
  });

  it("does not reverify the profile on token-only refresh", async () => {
    mocks.apiRequest.mockResolvedValue({ email: "user@example.com" });

    render(<AuthProvider><Consumer /></AuthProvider>);
    emit("SIGNED_IN");

    await screen.findByText("user@example.com");

    emit("TOKEN_REFRESHED", {
      ...session,
      access_token: "rotated-token",
    });

    await waitFor(() => {
      expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
    });
  });
});
