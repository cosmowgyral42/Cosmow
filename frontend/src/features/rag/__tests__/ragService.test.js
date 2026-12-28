import { beforeEach, describe, expect, it, vi } from "vitest";

let supabase;
let streamRagAnswer;

const encoder = new TextEncoder();

function makeResponse(chunks, status = 200) {
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });

  return new Response(body, {
    status,
    headers: { "Content-Type": "text/event-stream" },
  });
}

async function collectEvents(question = "What is Cosmow?") {
  const events = [];

  for await (const event of streamRagAnswer(question)) {
    events.push(event);
  }

  return events;
}

describe("RAG streaming service", () => {
  beforeEach(async () => {
    vi.resetModules();

    vi.doMock("../../../lib/supabase.js", () => ({
      supabase: {
        auth: {
          getSession: vi.fn().mockResolvedValue({
            data: {
              session: {
                access_token: "test-access-token",
              },
            },
            error: null,
          }),
        },
      },
    }));

    const supabaseModule = await import("../../../lib/supabase.js");
    const ragModule = await import("../ragService.js");

    supabase = supabaseModule.supabase;
    streamRagAnswer = ragModule.streamRagAnswer;
  });

  it("parses sources, tokens and completion events", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(makeResponse([
      'event: sources\ndata: {"sources":[{"reference":"S1"}]}\n\n',
      'event: token\ndata: {"content":"Hello "}\n\n',
      'event: token\ndata: {"content":"world"}\n\n',
      'event: done\ndata: {"status":"complete"}\n\n',
    ])));

    const events = await collectEvents();

    expect(events.map((item) => item.event)).toEqual([
      "sources", "token", "token", "done",
    ]);
    expect(events[0].data.sources[0].reference).toBe("S1");
  });

  it("handles events split across network chunks", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(makeResponse([
      'event: token\ndata: {"content":"Hel',
      'lo"}\n\nevent: done\ndata: {}\n\n',
    ])));

    const events = await collectEvents();

    expect(events[0].data.content).toBe("Hello");
    expect(events.at(-1).event).toBe("done");
  });

  it("rejects provider error events", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(makeResponse([
      'event: error\ndata: {"message":"Provider unavailable"}\n\n',
    ])));

    await expect(collectEvents()).rejects.toThrow("Provider unavailable");
  });

  it("rejects incomplete streams", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(makeResponse([
      'event: token\ndata: {"content":"Partial answer"}\n\n',
    ])));

    await expect(collectEvents()).rejects.toThrow(
      "response stream ended unexpectedly"
    );
  });

  it("rejects missing authentication", async () => {
    supabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(collectEvents()).rejects.toThrow(
      "session is missing or expired"
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports backend HTTP errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ detail: "No indexed documents found." }),
        {
          status: 404,
          headers: { "Content-Type": "application/json" },
        }
      )
    ));

    await expect(collectEvents()).rejects.toThrow(
      "No indexed documents found."
    );
  });
});
