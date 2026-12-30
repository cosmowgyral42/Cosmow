import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/apiClient.js", () => ({
  apiRequest: vi.fn(),
}));

import { apiRequest } from "../../../lib/apiClient.js";
import {
  listConversations,
  createConversation,
  getConversationMessages,
  deleteConversation,
} from "../conversationService.js";

describe("Conversation service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists conversations from the items envelope", async () => {
    const items = [{ id: 1, title: "First chat" }];
    apiRequest.mockResolvedValue({ items, total: 1 });

    await expect(listConversations()).resolves.toEqual(items);
    expect(apiRequest).toHaveBeenCalledWith("/conversations");
  });

  it("creates a conversation with its title", async () => {
    const created = { id: 7, title: "New conversation" };
    apiRequest.mockResolvedValue(created);

    await expect(createConversation()).resolves.toEqual(created);
    expect(apiRequest).toHaveBeenCalledWith("/conversations", {
      method: "POST",
      body: JSON.stringify({ title: "New conversation" }),
    });
  });

  it("loads messages from the items envelope", async () => {
    const items = [{ id: 1, role: "user", content: "Hello" }];
    apiRequest.mockResolvedValue({
      conversation_id: 7,
      items,
      total: 1,
    });

    await expect(getConversationMessages(7)).resolves.toEqual(items);
    expect(apiRequest).toHaveBeenCalledWith("/conversations/7/messages");
  });

  it("deletes a conversation", async () => {
    apiRequest.mockResolvedValue(undefined);

    await expect(deleteConversation(7)).resolves.toBeUndefined();
    expect(apiRequest).toHaveBeenCalledWith("/conversations/7", {
      method: "DELETE",
    });
  });
});
