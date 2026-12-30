import { describe, expect, it } from "vitest";
import {
  ApiError,
  getErrorCategory,
  getFriendlyErrorMessage,
} from "../apiClient.js";

describe("API error classification", () => {
  it("identifies authentication errors", () => {
    expect(getErrorCategory(new ApiError("Unauthorized", { status: 401 })))
      .toBe("authentication");
  });

  it("identifies application quota exhaustion", () => {
    const error = new ApiError("Daily AI request limit reached.");
    expect(getErrorCategory(error)).toBe("app-quota");
  });

  it("identifies provider rate limits", () => {
    const error = new ApiError("AI provider rate limit reached.");
    expect(getErrorCategory(error)).toBe("provider-quota");
  });

  it("identifies Gemini embedding quota exhaustion", () => {
    const error = new ApiError("Gemini request limit reached.");
    expect(getErrorCategory(error)).toBe("provider-quota");
  });

  it("identifies server errors", () => {
    expect(getErrorCategory(new ApiError("Unavailable", { status: 503 })))
      .toBe("server");
  });

  it("identifies network errors", () => {
    expect(getErrorCategory(new ApiError("Connection failed")))
      .toBe("network");
  });

  it("identifies timeout errors separately", () => {
    const error = new ApiError("The request timed out after 60 seconds.");
    expect(getErrorCategory(error)).toBe("timeout");
    expect(getFriendlyErrorMessage(error))
      .toContain("took too long");
  });

  it("does not classify cancellation as a network failure", () => {
    const error = new DOMException("Cancelled", "AbortError");
    expect(getErrorCategory(error)).toBe("cancelled");
  });
});
