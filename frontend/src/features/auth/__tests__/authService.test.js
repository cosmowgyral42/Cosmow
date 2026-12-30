 // @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("../../../lib/supabase.js", () => ({
  supabase: {
    auth: {
      signUp: mocks.signUp,
      signInWithPassword: mocks.signInWithPassword,
      signOut: mocks.signOut,
    },
  },
}));

import { signUp, signIn, signOut } from "../authService.js";

describe("authService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("normalizes email during signup and sets the redirect URL", async () => {
    mocks.signUp.mockResolvedValue({
      data: { user: { id: "user-1" }, session: null },
      error: null,
    });

    await signUp(" USER@EXAMPLE.COM ", "password123");

    expect(mocks.signUp).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "password123",
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
  });

  it("normalizes email during login", async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { session: { access_token: "token" } },
      error: null,
    });

    await signIn(" USER@EXAMPLE.COM ", "password123");

    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "password123",
    });
  });

  it("calls Supabase logout", async () => {
    mocks.signOut.mockResolvedValue({ error: null });

    await signOut();

    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it("propagates authentication errors", async () => {
    const error = new Error("Invalid credentials");
    mocks.signInWithPassword.mockResolvedValue({ data: null, error });

    await expect(signIn("user@example.com", "wrong")).rejects.toBe(error);
  });

  it("propagates logout errors", async () => {
    const error = new Error("Logout failed");
    mocks.signOut.mockResolvedValue({ error });

    await expect(signOut()).rejects.toBe(error);
  });
});
