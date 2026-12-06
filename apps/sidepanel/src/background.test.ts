import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { createFakeChrome, settle } from "./tests/fake-chrome";

const { createClerkClient, navigate } = vi.hoisted(() => ({
  createClerkClient: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@clerk/chrome-extension/background", () => ({ createClerkClient }));
vi.mock("./lib/agent/tools", () => ({ toolExecutors: { navigate } }));
vi.mock("./lib/agent/debugger-manager", () => ({
  debuggerManager: { handleTabRemoved: vi.fn() },
}));
vi.mock("./lib/agent/snapshot-manager", () => ({
  snapshotManager: { clearSnapshot: vi.fn() },
}));

const fake = createFakeChrome({ activeTabId: 7 });
vi.stubGlobal("chrome", fake.chrome);
vi.stubEnv("VITE_CLERK_PUBLISHABLE_KEY", "pk_test_fake");

const fromPanel = (message: unknown) =>
  fake.run({ as: "panel", fn: () => chrome.runtime.sendMessage(message) });

const fromTab = (message: unknown) =>
  fake.run({
    as: { tabId: 3 },
    fn: () => chrome.runtime.sendMessage(message),
  });

describe("background message listener", () => {
  beforeAll(async () => {
    await fake.load({ as: "background", fn: () => import("./background") });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    fake.sent.length = 0;
  });

  describe("EXECUTE_TOOL", () => {
    it("answers TOOL_RESULT with the executor's result and its duration", async () => {
      navigate.mockResolvedValue({ success: true, data: "Navigated" });

      const response = await fromPanel({
        type: "EXECUTE_TOOL",
        toolName: "navigate",
        toolInput: { url: "https://example.com" },
        requestId: "req-1",
      });

      expect(navigate).toHaveBeenCalledWith({ url: "https://example.com" });
      expect(response).toEqual({
        type: "TOOL_RESULT",
        requestId: "req-1",
        success: true,
        result: {
          success: true,
          data: "Navigated",
          durationMs: expect.any(Number),
        },
      });
    });

    it("answers a failed TOOL_RESULT for an unknown tool", async () => {
      const response = await fromPanel({
        type: "EXECUTE_TOOL",
        toolName: "teleport",
        toolInput: {},
        requestId: "req-2",
      });

      expect(response).toEqual({
        type: "TOOL_RESULT",
        requestId: "req-2",
        success: false,
        error: "Unknown tool: teleport",
      });
    });

    it("answers a failed TOOL_RESULT with the message when the executor throws", async () => {
      navigate.mockRejectedValue(new Error("Debugger detached"));

      const response = await fromPanel({
        type: "EXECUTE_TOOL",
        toolName: "navigate",
        toolInput: {},
        requestId: "req-3",
      });

      expect(response).toEqual({
        type: "TOOL_RESULT",
        requestId: "req-3",
        success: false,
        error: "Debugger detached",
        result: {
          success: false,
          error: "Debugger detached",
          durationMs: expect.any(Number),
        },
      });
    });

    it("names the tool when the executor throws something that is not an Error", async () => {
      navigate.mockRejectedValue("boom");

      const response = await fromPanel({
        type: "EXECUTE_TOOL",
        toolName: "navigate",
        toolInput: {},
        requestId: "req-4",
      });

      expect(response).toEqual({
        type: "TOOL_RESULT",
        requestId: "req-4",
        success: false,
        error: "Failed to execute tool: navigate",
        result: {
          success: false,
          error: "Unknown error",
          durationMs: expect.any(Number),
        },
      });
    });

    it("ignores an EXECUTE_TOOL that lacks its fields", async () => {
      const incomplete = [
        { type: "EXECUTE_TOOL" },
        { type: "EXECUTE_TOOL", toolName: "navigate", requestId: "r" },
        {
          type: "EXECUTE_TOOL",
          toolName: "navigate",
          toolInput: null,
          requestId: "r",
        },
        {
          type: "EXECUTE_TOOL",
          toolName: "navigate",
          toolInput: {},
          requestId: 3,
        },
      ];

      for (const message of incomplete) {
        expect(await fromPanel(message)).toBeUndefined();
      }
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe("GET_AUTH_TOKEN", () => {
    it("answers the Clerk session token", async () => {
      createClerkClient.mockResolvedValue({
        session: { getToken: () => Promise.resolve("jwt-abc") },
      });

      expect(await fromPanel({ type: "GET_AUTH_TOKEN" })).toEqual({
        token: "jwt-abc",
      });
      expect(createClerkClient).toHaveBeenCalledWith({
        publishableKey: "pk_test_fake",
      });
    });

    it("answers a null token when there is no session", async () => {
      createClerkClient.mockResolvedValue({ session: null });

      expect(await fromPanel({ type: "GET_AUTH_TOKEN" })).toEqual({
        token: null,
      });
    });

    it("answers a null token when the session has none", async () => {
      createClerkClient.mockResolvedValue({
        session: { getToken: () => Promise.resolve(null) },
      });

      expect(await fromPanel({ type: "GET_AUTH_TOKEN" })).toEqual({
        token: null,
      });
    });

    it("answers a null token when Clerk fails", async () => {
      createClerkClient.mockRejectedValue(new Error("offline"));

      expect(await fromPanel({ type: "GET_AUTH_TOKEN" })).toEqual({
        token: null,
      });
    });
  });

  describe("AGENT_ABORT", () => {
    it("answers success and tells the active tab the agent is inactive", async () => {
      fake.listen({ as: { tabId: 7 } });

      expect(await fromTab({ type: "AGENT_ABORT" })).toEqual({
        success: true,
      });
      await settle();

      expect(fake.sent).toContainEqual(
        expect.objectContaining({
          to: { tabId: 7 },
          message: { type: "AGENT_INACTIVE" },
        }),
      );
    });
  });

  describe("OPEN_SIDE_PANEL", () => {
    it("opens the side panel on the sending tab and answers success", async () => {
      expect(await fromTab({ type: "OPEN_SIDE_PANEL" })).toEqual({
        success: true,
      });
      expect(chrome.sidePanel.open).toHaveBeenCalledWith({
        tabId: 3,
        windowId: 1,
      });
    });

    it("answers success without opening anything when no tab sent it", async () => {
      expect(await fromPanel({ type: "OPEN_SIDE_PANEL" })).toEqual({
        success: true,
      });
      expect(chrome.sidePanel.open).not.toHaveBeenCalled();
    });
  });

  it("answers nothing to messages it does not handle", async () => {
    for (const message of [
      { type: "SIGN_OUT" },
      { type: "AGENT_ACTIVE" },
      { type: "AGENT_INACTIVE" },
      { type: "SOMETHING_ELSE" },
      { notAType: true },
      "GET_AUTH_TOKEN",
      null,
    ]) {
      expect(await fromPanel(message)).toBeUndefined();
    }
    expect(createClerkClient).not.toHaveBeenCalled();
    expect(fake.sent.every(({ to }) => to === "runtime")).toBe(true);
  });
});
