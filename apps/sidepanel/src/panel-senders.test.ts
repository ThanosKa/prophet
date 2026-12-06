import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeChrome } from "./tests/fake-chrome";

vi.mock("@/lib/config", () => ({
  config: {
    apiUrl: "http://localhost:3000",
    useDevApi: false,
    useMockApi: false,
  },
}));

const fake = createFakeChrome();
vi.stubGlobal("chrome", fake.chrome);

let answers: Record<string, (message: unknown) => unknown> = {};
const received: unknown[] = [];
fake.answer({
  as: "background",
  reply: (message) => {
    received.push(message);
    const type =
      typeof message === "object" && message !== null && "type" in message
        ? String(message.type)
        : "";
    return answers[type]?.(message);
  },
});

const { apiClient } = await import("@/lib/api");
const { runAgentLoop } = await import("@/lib/agent/agent-loop");

const sse = (events: unknown[]) =>
  events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", fetchMock);

const authorizationOf = (call: number) =>
  new Headers(fetchMock.mock.calls[call]?.[1]?.headers).get("Authorization");

const executeToolOf = (message: unknown) =>
  typeof message === "object" &&
  message !== null &&
  "type" in message &&
  message.type === "EXECUTE_TOOL" &&
  "requestId" in message
    ? message.requestId
    : undefined;

async function runOneToolCall() {
  fetchMock
    .mockResolvedValueOnce(
      new Response(
        sse([
          {
            type: "tool_use",
            toolUse: {
              type: "tool_use",
              id: "toolu_1",
              name: "navigate",
              input: { url: "https://example.com" },
            },
          },
          { type: "done", stopReason: "tool_use" },
        ]),
      ),
    )
    .mockResolvedValueOnce(
      new Response(sse([{ type: "done", stopReason: "end_turn" }])),
    );
  const events = [];
  for await (const event of runAgentLoop({
    baseUrl: "http://localhost:3000",
    chatId: "chat-1",
    userMessage: "Open example.com",
  })) {
    events.push(event);
  }
  const body = fetchMock.mock.calls[1]?.[1]?.body;
  const secondBody: unknown =
    typeof body === "string" ? JSON.parse(body) : undefined;
  return { events, secondBody };
}

describe("side panel senders", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    received.length = 0;
    answers = {};
  });

  describe("GET_AUTH_TOKEN", () => {
    it("the API client sends it and uses the token as a Bearer header", async () => {
      answers = { GET_AUTH_TOKEN: () => ({ token: "jwt-abc" }) };
      fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: {} })));

      await apiClient.getUser();

      expect(received).toEqual([{ type: "GET_AUTH_TOKEN" }]);
      expect(authorizationOf(0)).toBe("Bearer jwt-abc");
    });

    it("the API client sends no header when the token is null", async () => {
      answers = { GET_AUTH_TOKEN: () => ({ token: null }) };
      fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: {} })));

      await apiClient.getUser();

      expect(authorizationOf(0)).toBeNull();
    });

    it("the agent loop sends it before each Turn and uses the token", async () => {
      answers = {
        GET_AUTH_TOKEN: () => ({ token: "jwt-run" }),
        EXECUTE_TOOL: (message) => ({
          type: "TOOL_RESULT",
          requestId: executeToolOf(message),
          success: true,
          result: { success: true, data: "Navigated", durationMs: 4 },
        }),
      };

      await runOneToolCall();

      expect(
        received.filter(
          (m) =>
            JSON.stringify(m) === JSON.stringify({ type: "GET_AUTH_TOKEN" }),
        ),
      ).toHaveLength(2);
      expect(authorizationOf(0)).toBe("Bearer jwt-run");
      expect(authorizationOf(1)).toBe("Bearer jwt-run");
    });
  });

  describe("EXECUTE_TOOL", () => {
    it("the agent loop sends the tool call and feeds the result to the next Turn", async () => {
      answers = {
        GET_AUTH_TOKEN: () => ({ token: "t" }),
        EXECUTE_TOOL: (message) => ({
          type: "TOOL_RESULT",
          requestId: executeToolOf(message),
          success: true,
          result: { success: true, data: "Navigated", durationMs: 4 },
        }),
      };

      const { events, secondBody } = await runOneToolCall();

      expect(received).toContainEqual({
        type: "EXECUTE_TOOL",
        toolName: "navigate",
        toolInput: { url: "https://example.com" },
        requestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      });
      expect(events).toContainEqual({
        type: "tool_call_complete",
        toolName: "navigate",
        result: "Navigated",
        toolCallId: "toolu_1",
      });
      expect(JSON.stringify(secondBody)).toContain(
        JSON.stringify({
          type: "tool_result",
          tool_use_id: "toolu_1",
          content: "Navigated",
          is_error: false,
        }),
      );
    });

    it("turns a failed TOOL_RESULT into a failed tool call with its error", async () => {
      answers = {
        GET_AUTH_TOKEN: () => ({ token: "t" }),
        EXECUTE_TOOL: (message) => ({
          type: "TOOL_RESULT",
          requestId: executeToolOf(message),
          success: false,
          error: "Unknown tool: navigate",
        }),
      };

      const { events } = await runOneToolCall();

      expect(events).toContainEqual({
        type: "tool_call_error",
        toolName: "navigate",
        error: "Unknown tool: navigate",
        toolCallId: "toolu_1",
      });
    });

    it("says Unknown error for a failed TOOL_RESULT without an error", async () => {
      answers = {
        GET_AUTH_TOKEN: () => ({ token: "t" }),
        EXECUTE_TOOL: (message) => ({
          type: "TOOL_RESULT",
          requestId: executeToolOf(message),
          success: true,
        }),
      };

      const { events } = await runOneToolCall();

      expect(events).toContainEqual({
        type: "tool_call_error",
        toolName: "navigate",
        error: "Unknown error",
        toolCallId: "toolu_1",
      });
    });

    it("fails the tool call when the background does not answer", async () => {
      answers = { GET_AUTH_TOKEN: () => ({ token: "t" }) };

      const { events } = await runOneToolCall();

      expect(events).toContainEqual({
        type: "tool_call_error",
        toolName: "navigate",
        error: "No response from background script",
        toolCallId: "toolu_1",
      });
    });
  });
});
