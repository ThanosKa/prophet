import type { AgentRunEvent } from "@/lib/agent/agent-loop";

export type ScriptedRun = {
  before: AgentRunEvent[];
  after: AgentRunEvent[];
  throws?: Error;
};

export type ScenarioStep =
  | { kind: "send"; content: string; image?: boolean }
  | { kind: "release"; run: number }
  | { kind: "stop" }
  | { kind: "switch_chat"; chatId: string }
  | { kind: "snapshot"; label: string };

export type Scenario = {
  name: string;
  runs: ScriptedRun[];
  steps: ScenarioStep[];
};

const send = (content: string): ScenarioStep => ({ kind: "send", content });
const release = (run: number): ScenarioStep => ({ kind: "release", run });
const snapshot = (label: string): ScenarioStep => ({ kind: "snapshot", label });

const oneRun = ({
  name,
  run,
}: {
  name: string;
  run: ScriptedRun;
}): Scenario => ({
  name,
  runs: [run],
  steps: [send("hi"), snapshot("mid"), release(0), snapshot("end")],
});

export const SCENARIOS: Scenario[] = [
  {
    name: "stop-then-new-run-old-finishes-late",
    runs: [
      {
        before: [
          {
            type: "tool_call_start",
            toolName: "click_element_by_uid",
            params: {},
            toolCallId: "t1",
          },
        ],
        after: [{ type: "content_delta", delta: "stale" }],
      },
      {
        before: [{ type: "content_delta", delta: "fresh" }],
        after: [{ type: "done" }],
      },
    ],
    steps: [
      send("first"),
      snapshot("first-mid"),
      { kind: "stop" },
      snapshot("stopped"),
      send("second"),
      snapshot("second-mid"),
      release(0),
      snapshot("old-finished"),
      release(1),
      snapshot("end"),
    ],
  },
  {
    name: "stop-then-new-run-old-settles-first",
    runs: [
      {
        before: [
          { type: "content_delta", delta: "Looking" },
          {
            type: "tool_call_start",
            toolName: "take_snapshot",
            params: { verbose: true },
            toolCallId: "t1",
          },
          {
            type: "metrics_update",
            metrics: { inputTokens: 1_000, outputTokens: 50 },
          },
        ],
        after: [
          {
            type: "tool_call_complete",
            toolName: "take_snapshot",
            result: "late",
            toolCallId: "t1",
          },
        ],
      },
      {
        before: [{ type: "content_delta", delta: "Second answer" }],
        after: [{ type: "done" }],
      },
    ],
    steps: [
      send("first"),
      snapshot("first-mid"),
      { kind: "stop" },
      release(0),
      snapshot("stopped"),
      send("second"),
      release(1),
      snapshot("end"),
    ],
  },
  {
    name: "full-run",
    runs: [
      {
        before: [
          { type: "session_created", sessionId: "s1" },
          { type: "thinking_delta", delta: "Let me " },
          { type: "thinking_delta", delta: "think." },
          { type: "content_delta", delta: "Opening" },
          { type: "content_delta", delta: " the page." },
          {
            type: "tool_call_start",
            toolName: "navigate_page",
            params: { url: "https://example.com" },
            toolCallId: "t1",
          },
        ],
        after: [
          {
            type: "tool_call_complete",
            toolName: "navigate_page",
            result: "Navigated",
            toolCallId: "t1",
          },
          {
            type: "metrics_update",
            metrics: {
              inputTokens: 2_000,
              cacheReadInputTokens: 1_500,
              outputTokens: 100,
            },
          },
          {
            type: "tool_call_start",
            toolName: "take_snapshot",
            params: "not-an-object",
            toolCallId: "t2",
          },
          {
            type: "tool_call_complete",
            toolName: "take_snapshot",
            result: { tree: [] },
            toolCallId: "t2",
          },
          { type: "web_search_start", toolUseId: "w1", query: "q" },
          { type: "citations", citations: [] },
          { type: "content_delta", delta: "Done" },
          { type: "content_delta", delta: "!" },
          {
            type: "metrics_update",
            metrics: { inputTokens: 3_000, outputTokens: 40 },
          },
          {
            type: "execution_complete",
            finalOutput: "Opening the page.Done!",
            metrics: { inputTokens: 5_000, outputTokens: 140 },
          },
          { type: "done" },
        ],
      },
    ],
    steps: [send("open it"), snapshot("mid"), release(0), snapshot("end")],
  },
  oneRun({
    name: "error-with-retry-after",
    run: {
      before: [
        {
          type: "error",
          error: "Another request is still running",
          code: "CONCURRENT_REQUEST_LIMIT",
          details: { retryAfter: 5, remaining: 0 },
        },
      ],
      after: [],
    },
  }),
  oneRun({
    name: "truncated",
    run: {
      before: [{ type: "content_delta", delta: "The answer is" }],
      after: [
        { type: "output_truncated", reducedForBalance: false },
        { type: "done" },
      ],
    },
  }),
  oneRun({
    name: "truncated-for-balance",
    run: {
      before: [],
      after: [
        { type: "output_truncated", reducedForBalance: true },
        { type: "done" },
      ],
    },
  }),
  oneRun({
    name: "context-usage",
    run: {
      before: [
        {
          type: "metrics_update",
          metrics: {
            inputTokens: 40_000,
            cacheReadInputTokens: 36_000,
            outputTokens: 300,
          },
        },
        {
          type: "metrics_update",
          metrics: {
            inputTokens: 45_000,
            cacheReadInputTokens: 40_000,
            outputTokens: 200,
          },
        },
      ],
      after: [{ type: "done" }],
    },
  }),
  oneRun({
    name: "run-notice-turn-limit",
    run: {
      before: [{ type: "content_delta", delta: "I opened the invoice." }],
      after: [
        { type: "done" },
        {
          type: "run_notice",
          reason: "turn_limit",
          message:
            'Prophet paused after 20 turns. Send "continue" to keep going.',
        },
      ],
    },
  }),
  oneRun({
    name: "thrown-network-error",
    run: { before: [], after: [], throws: new TypeError("Failed to fetch") },
  }),
  oneRun({
    name: "error-without-text",
    run: { before: [{ type: "error", error: "" }], after: [] },
  }),
  oneRun({
    name: "insufficient-balance-hints",
    run: {
      before: [
        {
          type: "error",
          error: "Not enough credits for Opus.",
          code: "INSUFFICIENT_BALANCE",
          details: {
            pricingUrl: "/pricing",
            isContinuation: false,
            suggestedModel: "claude-haiku-5-5",
            suggestDisableThinking: true,
            canUpgrade: false,
          },
        },
      ],
      after: [],
    },
  }),
  oneRun({
    name: "error-after-partial-answer",
    run: {
      before: [{ type: "content_delta", delta: "Partial answer" }],
      after: [{ type: "error", error: "AI service is temporarily busy." }],
    },
  }),
  oneRun({
    name: "failed-tool-call",
    run: {
      before: [
        {
          type: "tool_call_start",
          toolName: "take_snapshot",
          params: {},
          toolCallId: "t1",
        },
        {
          type: "tool_call_error",
          toolName: "take_snapshot",
          error: "No active tab found",
          toolCallId: "t1",
        },
      ],
      after: [{ type: "content_delta", delta: "No tab." }, { type: "done" }],
    },
  }),
  {
    name: "chat-switch-clears-banner",
    runs: [
      {
        before: [
          {
            type: "error",
            error: "Not enough credits.",
            code: "INSUFFICIENT_BALANCE",
          },
        ],
        after: [],
      },
    ],
    steps: [
      send("hi"),
      release(0),
      snapshot("errored"),
      { kind: "switch_chat", chatId: "chat-2" },
      snapshot("end"),
    ],
  },
  {
    name: "image-attached",
    runs: [{ before: [], after: [{ type: "done" }] }],
    steps: [
      { kind: "send", content: "what is this", image: true },
      release(0),
      snapshot("end"),
    ],
  },
];
