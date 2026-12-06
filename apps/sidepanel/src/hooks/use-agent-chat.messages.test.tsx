import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createFakeChrome, settle, type FakeChrome } from "@/tests/fake-chrome";

vi.mock("@/lib/agent/agent-loop", () => ({ runAgentLoop: vi.fn() }));
vi.mock("@/lib/config", () => ({
  config: {
    apiUrl: "http://localhost:3000",
    useDevApi: false,
    useMockApi: false,
  },
}));

let fake: FakeChrome = createFakeChrome({ activeTabId: 7 });
vi.stubGlobal("chrome", fake.chrome);
Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const { runAgentLoop } = await import("@/lib/agent/agent-loop");
const { useAgentChat } = await import("./use-agent-chat");
const { useChatStore } = await import("@/store/chat-store");
const { useAgentStore } = await import("@/store/agent-store");

const tabMessages = () =>
  fake.sent.flatMap(({ to, message }) =>
    to === "runtime" ? [] : [{ tabId: to.tabId, message }],
  );

describe("useAgentChat tab overlay messages", () => {
  let root: Root;
  let hook: ReturnType<typeof useAgentChat> | undefined;
  let finishRun = () => {};

  function Harness() {
    const value = useAgentChat();
    return (
      <span
        ref={(node) => {
          if (node) hook = value;
        }}
      />
    );
  }

  const startRun = async () => {
    await act(async () => {
      void fake.run({
        as: "panel",
        fn: () => hook?.sendMessage("chat-1", "hi"),
      });
      await settle();
    });
  };

  const endRun = async () => {
    await act(async () => {
      finishRun();
      await settle();
      await settle();
    });
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    fake = createFakeChrome({ activeTabId: 7 });
    vi.stubGlobal("chrome", fake.chrome);
    useChatStore.setState({ messages: {}, isStreaming: false });
    useAgentStore.getState().reset();
    vi.mocked(runAgentLoop).mockImplementation(async function* () {
      await new Promise<void>((resolve) => {
        finishRun = resolve;
      });
      yield { type: "done" };
    });
    root = createRoot(document.createElement("div"));
    await act(async () =>
      fake.run({ as: "panel", fn: () => root.render(<Harness />) }),
    );
  });

  afterEach(async () => {
    await act(async () => root.unmount());
  });

  it("sends AGENT_ACTIVE to the active tab when a Run starts and AGENT_INACTIVE when it ends", async () => {
    const tab = fake.listen({ as: { tabId: 7 } });

    await startRun();
    expect(tab).toEqual([{ type: "AGENT_ACTIVE" }]);

    await endRun();
    expect(tab).toEqual([{ type: "AGENT_ACTIVE" }, { type: "AGENT_INACTIVE" }]);
  });

  it("retries AGENT_ACTIVE once after 250ms when the tab has no content script yet", async () => {
    await startRun();
    expect(tabMessages()).toEqual([
      { tabId: 7, message: { type: "AGENT_ACTIVE" } },
    ]);

    const tab = fake.listen({ as: { tabId: 7 } });
    await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));

    expect(tab).toEqual([{ type: "AGENT_ACTIVE" }]);
    await endRun();
  });

  it("moves the overlay when the user switches tabs and restores it after a reload", async () => {
    const first = fake.listen({ as: { tabId: 7 } });
    const second = fake.listen({ as: { tabId: 9 } });
    await startRun();

    const onActivated = fake.chrome.tabs.onActivated.addListener.mock
      .calls[0]?.[0] as
      | ((activeInfo: chrome.tabs.OnActivatedInfo) => void)
      | undefined;
    const onUpdated = fake.chrome.tabs.onUpdated.addListener.mock
      .calls[0]?.[0] as
      | ((tabId: number, changeInfo: chrome.tabs.OnUpdatedInfo) => void)
      | undefined;
    await act(async () => {
      fake.run({
        as: "panel",
        fn: () => onActivated?.({ tabId: 9, windowId: 1 }),
      });
      await settle();
    });
    await act(async () => {
      fake.run({
        as: "panel",
        fn: () => onUpdated?.(9, { status: "complete" }),
      });
      await settle();
    });
    await endRun();

    expect(first).toEqual([
      { type: "AGENT_ACTIVE" },
      { type: "AGENT_INACTIVE" },
    ]);
    expect(second).toEqual([
      { type: "AGENT_ACTIVE" },
      { type: "AGENT_ACTIVE" },
      { type: "AGENT_INACTIVE" },
    ]);
  });

  it("a Run that ends before Chrome names the active tab leaves the overlay behind (bug, fixed by the Run view refactor)", async () => {
    let answerTabQuery = () => {};
    fake.chrome.tabs.query.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answerTabQuery = () => resolve([{ id: 7, windowId: 1 }]);
        }),
    );
    vi.mocked(runAgentLoop).mockImplementationOnce(async function* () {
      yield { type: "done" };
    });
    const first = fake.listen({ as: { tabId: 7 } });
    const second = fake.listen({ as: { tabId: 9 } });

    await startRun();
    await act(async () => {
      answerTabQuery();
      await settle();
    });
    const onActivated = fake.chrome.tabs.onActivated.addListener.mock
      .calls[0]?.[0] as
      | ((activeInfo: chrome.tabs.OnActivatedInfo) => void)
      | undefined;
    await act(async () => {
      fake.run({
        as: "panel",
        fn: () => onActivated?.({ tabId: 9, windowId: 1 }),
      });
      await settle();
    });

    expect(useAgentStore.getState().isActive).toBe(false);
    expect(first).toEqual([
      { type: "AGENT_INACTIVE" },
      { type: "AGENT_ACTIVE" },
      { type: "AGENT_INACTIVE" },
    ]);
    expect(second).toEqual([{ type: "AGENT_ACTIVE" }]);
  });
});
