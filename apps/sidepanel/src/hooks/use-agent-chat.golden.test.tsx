import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  SCENARIOS,
  type Scenario,
  type ScriptedRun,
} from "@/lib/agent/run-view.scenarios";

vi.mock("@/lib/agent/agent-loop", () => ({ runAgentLoop: vi.fn() }));
vi.mock("@/lib/config", () => ({
  config: {
    apiUrl: "http://localhost:3000",
    useDevApi: false,
    useMockApi: false,
  },
}));

vi.stubGlobal("chrome", {
  runtime: {
    id: "test-extension",
    sendMessage: vi.fn(() => Promise.resolve()),
  },
  storage: {
    local: {
      get: vi.fn(() => Promise.resolve({})),
      set: vi.fn(() => Promise.resolve()),
    },
  },
  tabs: {
    query: vi.fn(() => Promise.resolve([{ id: 1 }])),
    sendMessage: vi.fn(() => Promise.resolve()),
    onUpdated: { addListener: vi.fn(), removeListener: vi.fn() },
    onActivated: { addListener: vi.fn(), removeListener: vi.fn() },
  },
});
Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const { runAgentLoop } = await import("@/lib/agent/agent-loop");
const { useAgentChat } = await import("./use-agent-chat");
const { useChatStore } = await import("@/store/chat-store");
const { useAgentStore } = await import("@/store/agent-store");
const { useUIStore } = await import("@/store/ui-store");

const goldenPath = (name: string) =>
  `../lib/agent/golden/run-view/${name}.json`;

function scriptRuns(runs: ScriptedRun[]) {
  const releases: Array<() => void> = [];
  vi.mocked(runAgentLoop).mockImplementation(async function* () {
    const run = runs[releases.length];
    if (!run) throw new Error(`no script for run ${releases.length}`);
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    releases.push(release);
    yield* run.before;
    await gate;
    yield* run.after;
    if (run.throws) throw run.throws;
  });
  return releases;
}

const sortedKeys = (_key: string, value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(
        Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
      )
    : value;

function withoutEmptyParts(message: object) {
  const plain: Record<string, unknown> = JSON.parse(JSON.stringify(message));
  if (Array.isArray(plain.parts) && plain.parts.length === 0) {
    delete plain.parts;
  }
  return plain;
}

describe("useAgentChat panel state matches its golden files", () => {
  let root: Root;
  let hook: ReturnType<typeof useAgentChat> | undefined;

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

  const current = () => {
    if (!hook) throw new Error("hook not rendered");
    return hook;
  };

  const panelState = () => {
    const ui = useUIStore.getState();
    const panel = current();
    return {
      messages: (useChatStore.getState().messages["chat-1"] ?? []).map(
        withoutEmptyParts,
      ),
      isStreaming: useChatStore.getState().isStreaming,
      isActive: useAgentStore.getState().isActive,
      error: panel.error,
      errorInfo: panel.errorInfo,
      retryAfter: panel.retryAfter,
      remaining: panel.remaining,
      notice: panel.notice,
      currentToolCall: panel.currentToolCall,
      contextUsage: {
        contextTokens: ui.contextTokens,
        contextInputTokens: ui.contextInputTokens,
        contextOutputTokens: ui.contextOutputTokens,
        contextReasoningTokens: ui.contextReasoningTokens,
        contextCachedInputTokens: ui.contextCachedInputTokens,
      },
    };
  };

  const play = async (scenario: Scenario) => {
    const releases = scriptRuns(scenario.runs);
    const snapshots: Record<string, ReturnType<typeof panelState>> = {};
    for (const step of scenario.steps) {
      switch (step.kind) {
        case "send":
          await act(async () => {
            void current().sendMessage(
              "chat-1",
              step.content,
              step.image
                ? { base64: "aGVsbG8=", mediaType: "image/png" }
                : undefined,
            );
          });
          break;
        case "release":
          await act(async () => releases[step.run]?.());
          break;
        case "stop":
          await act(async () => current().abort());
          break;
        case "switch_chat":
          await act(async () =>
            useChatStore.getState().setActiveChatId(step.chatId),
          );
          break;
        case "snapshot":
          snapshots[step.label] = panelState();
          break;
      }
    }
    return snapshots;
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-06T10:00:00.000Z"));
    let nextId = 0;
    vi.spyOn(crypto, "randomUUID").mockImplementation(() => {
      nextId += 1;
      return `00000000-0000-4000-8000-${String(nextId).padStart(12, "0")}`;
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    useChatStore.setState({
      messages: {},
      isStreaming: false,
      activeChatId: "chat-1",
    });
    useAgentStore.getState().reset();
    useUIStore.getState().resetContextTokens();
    root = createRoot(document.createElement("div"));
    await act(async () => root.render(<Harness />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each(SCENARIOS.map((scenario) => [scenario.name, scenario] as const))(
    "%s",
    async (name, scenario) => {
      const snapshots = await play(scenario);
      await expect(
        `${JSON.stringify(snapshots, sortedKeys, 2)}\n`,
      ).toMatchFileSnapshot(goldenPath(name));
    },
  );
});
