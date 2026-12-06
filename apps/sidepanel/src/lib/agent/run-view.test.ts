import { describe, it, expect } from "vitest";
import { z } from "zod";
import {
  reduceRunView,
  startRunView,
  type RunView,
} from "@/lib/agent/run-view";
import { SCENARIOS, type Scenario } from "@/lib/agent/run-view.scenarios";
import type { AgentRunEvent } from "@/lib/agent/agent-loop";

const goldenSnapshotSchema = z.object({
  messages: z.array(z.unknown()),
  error: z.unknown(),
  errorInfo: z.unknown(),
  retryAfter: z.unknown(),
  remaining: z.unknown(),
  notice: z.unknown(),
  currentToolCall: z.unknown(),
  contextUsage: z.unknown(),
});
const goldenFileSchema = z.record(goldenSnapshotSchema);

const GOLDEN_FILES = import.meta.glob<unknown>("./golden/run-view/*.json", {
  eager: true,
  import: "default",
});

const NO_CONTEXT_USAGE = {
  contextTokens: 0,
  contextInputTokens: 0,
  contextOutputTokens: 0,
  contextReasoningTokens: 0,
  contextCachedInputTokens: 0,
};

const golden = (name: string) =>
  goldenFileSchema.parse(GOLDEN_FILES[`./golden/run-view/${name}.json`]);

const asStored = (message: object) => {
  const plain: Record<string, unknown> = JSON.parse(JSON.stringify(message));
  if (Array.isArray(plain.parts) && plain.parts.length === 0) {
    delete plain.parts;
  }
  return plain;
};

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const reduceAll = (view: RunView, events: AgentRunEvent[]) =>
  events.reduce(reduceRunView, view);

function replay(scenario: Scenario) {
  const views: RunView[] = [];
  let liveRun: number | null = null;
  const snapshots: Record<
    string,
    { messages: unknown[]; live: RunView | null }
  > = {};
  for (const step of scenario.steps) {
    switch (step.kind) {
      case "send": {
        const index = views.length;
        const run = scenario.runs[index];
        if (!run) throw new Error(`no run ${index}`);
        const view = startRunView({
          chatId: "chat-1",
          userMessageId: id(index * 2 + 1),
          assistantMessageId: id(index * 2 + 2),
          content: step.content,
          hasImage: step.image ?? false,
          createdAt: new Date("2026-12-06T10:00:00.000Z"),
        });
        views.push(reduceAll(view, run.before));
        liveRun = index;
        break;
      }
      case "release": {
        const view = views[step.run];
        const run = scenario.runs[step.run];
        if (view && run && liveRun === step.run) {
          views[step.run] = reduceAll(view, run.after);
          liveRun = null;
        }
        break;
      }
      case "stop":
        liveRun = null;
        break;
      case "switch_chat":
        break;
      case "snapshot":
        snapshots[step.label] = {
          messages: views.flatMap((v) => [v.user, v.assistant]).map(asStored),
          live: liveRun === null ? null : (views[liveRun] ?? null),
        };
        break;
    }
  }
  return { views, snapshots };
}

describe("reduceRunView reproduces the golden panel state", () => {
  it.each(SCENARIOS.map((scenario) => [scenario.name, scenario] as const))(
    "%s: messages",
    (name, scenario) => {
      const expected = golden(name);
      const { snapshots } = replay(scenario);
      for (const [label, snapshot] of Object.entries(snapshots)) {
        expect(snapshot.messages, label).toEqual(expected[label]?.messages);
      }
    },
  );

  it.each(SCENARIOS.map((scenario) => [scenario.name, scenario] as const))(
    "%s: current tool while the Run is live",
    (name, scenario) => {
      const expected = golden(name);
      const { snapshots } = replay(scenario);
      for (const [label, snapshot] of Object.entries(snapshots)) {
        if (!snapshot.live) continue;
        expect(snapshot.live.currentToolCall, label).toEqual(
          expected[label]?.currentToolCall,
        );
      }
    },
  );

  const singleRuns = SCENARIOS.filter(
    (s) =>
      s.runs.length === 1 &&
      !s.runs[0]?.throws &&
      !s.steps.some((step) => step.kind === "switch_chat"),
  );

  it.each(singleRuns.map((scenario) => [scenario.name, scenario] as const))(
    "%s: banner, notice and context usage at the end",
    (name, scenario) => {
      const end = golden(name).end;
      const [view] = replay(scenario).views;
      if (!view || !end) throw new Error("scenario has no end");
      expect({
        error: view.error?.error ?? null,
        errorInfo: view.error?.errorInfo ?? null,
        retryAfter: view.error?.retryAfter ?? null,
        remaining: view.error?.remaining ?? null,
        notice: view.notice,
        contextUsage: view.contextUsage ?? NO_CONTEXT_USAGE,
      }).toEqual({
        error: end.error,
        errorInfo: end.errorInfo,
        retryAfter: end.retryAfter,
        remaining: end.remaining,
        notice: end.notice,
        contextUsage: end.contextUsage,
      });
    },
  );
});

describe("reduceRunView outcome", () => {
  const start = () =>
    startRunView({
      chatId: "chat-1",
      userMessageId: "u",
      assistantMessageId: "a",
      content: "hi",
      hasImage: false,
      createdAt: new Date(0),
    });

  it.each<[string, AgentRunEvent[], RunView["outcome"]]>([
    [
      "a clean finish",
      [{ type: "content_delta", delta: "x" }, { type: "done" }],
      "succeeded",
    ],
    [
      "a truncated answer",
      [
        { type: "output_truncated", reducedForBalance: false },
        { type: "done" },
      ],
      "cut_short",
    ],
    [
      "a run notice after done",
      [
        { type: "done" },
        { type: "run_notice", reason: "turn_limit", message: "paused" },
      ],
      "cut_short",
    ],
    ["an error", [{ type: "error", error: "busy" }], "cut_short"],
    ["no ending yet", [{ type: "content_delta", delta: "x" }], "pending"],
  ])("counts %s", (_name, events, outcome) => {
    expect(reduceAll(start(), events).outcome).toBe(outcome);
  });

  it("keeps a second error's missing retryAfter from erasing the first one", () => {
    const view = reduceAll(start(), [
      { type: "error", error: "slow down", details: { retryAfter: 5 } },
      { type: "error", error: "still busy" },
    ]);
    expect(view.error).toMatchObject({ error: "still busy", retryAfter: 5 });
  });

  it("leaves earlier messages and parts untouched by a delta", () => {
    const before = reduceAll(start(), [
      { type: "content_delta", delta: "a" },
      {
        type: "tool_call_start",
        toolName: "take_snapshot",
        params: {},
        toolCallId: "t1",
      },
    ]);
    const after = reduceRunView(before, { type: "content_delta", delta: "b" });
    expect(after.user).toBe(before.user);
    expect(after.assistant.parts[0]).toBe(before.assistant.parts[0]);
    expect(before.assistant.content).toBe("a");
    expect(after.assistant.content).toBe("a\nb");
  });
});
