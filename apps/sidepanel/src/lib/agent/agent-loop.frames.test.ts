import { describe, it, expect, vi, beforeEach } from "vitest";
import { z } from "zod";
import type { AgentRunEvent } from "./agent-loop";

vi.mock("@/lib/extension-messages", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/extension-messages")>()),
  executeToolViaBackground: vi.fn(),
}));

global.chrome = {
  runtime: { sendMessage: vi.fn() },
} as any;

const { executeToolViaBackground } = await import("@/lib/extension-messages");
const { runAgentLoop } = await import("./agent-loop");

const SERVER_RESPONSES = import.meta.glob<string>(
  "../../../../marketing/app/api/agent/chat/golden/*/response.sse",
  { query: "?raw", import: "default", eager: true },
);

const RUN_ID = "7b1e2c3d-4f5a-4b6c-8d7e-9f0a1b2c3d4e";

const frameSchema = z.record(z.unknown());
type Frame = z.infer<typeof frameSchema>;

function serverFrames(golden: string): Frame[] {
  const text =
    SERVER_RESPONSES[
      `../../../../marketing/app/api/agent/chat/golden/${golden}/response.sse`
    ];
  if (text === undefined) throw new Error(`no golden response for ${golden}`);
  return text
    .replaceAll("<generated-id-1>", RUN_ID)
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => frameSchema.parse(JSON.parse(line.slice(6))));
}

const withFramesBefore = (
  frames: Frame[],
  before: { type: string },
  extra: Frame[],
) =>
  frames.flatMap((frame) =>
    frame.type === before.type ? [...extra, frame] : [frame],
  );

const EVERY_FRAME_TURN = withFramesBefore(
  withFramesBefore(serverFrames("first-turn"), { type: "content_delta" }, [
    { type: "thinking_delta", delta: "Reading the page." },
    { type: "web_search_start", toolUseId: "srvtoolu_9", query: "a.com" },
    {
      type: "web_search_error",
      toolUseId: "srvtoolu_9",
      errorCode: "max_uses_exceeded",
    },
  ]),
  { type: "execution_complete" },
  [
    {
      type: "citations",
      citations: [{ url: "https://a.com", title: "A", citedText: "example" }],
    },
  ],
);

const RUNS: Record<string, Frame[][]> = {
  "first-turn": [serverFrames("first-turn")],
  "first-turn-thinking": [serverFrames("first-turn-thinking")],
  "every-frame": [EVERY_FRAME_TURN],
  "web-search": [serverFrames("web-search")],
  "tool-use-then-continuation": [
    serverFrames("tool-use-turn"),
    serverFrames("continuation"),
  ],
  "last-turn": [serverFrames("last-turn")],
  "max-tokens": [serverFrames("max-tokens")],
  refusal: [serverFrames("refusal")],
  "upstream-error": [serverFrames("upstream-error")],
  "invalid-request": [serverFrames("invalid-request")],
  stop: [serverFrames("stop")],
};

const UNKNOWN_FRAMES: Frame[] = [
  {
    type: "future_frame",
    delta: "must not show",
    toolUse: {
      type: "tool_use",
      id: "toolu_future",
      name: "take_snapshot",
      input: {},
    },
    runEnd: "turn_limit",
  },
  { type: "tool_call_start", toolName: "take_snapshot", toolCallId: "x" },
  { type: "session_resumed", sessionId: "chat-1", itemCount: 3 },
];

const FUTURE_FIELD = { futureField: { nested: ["value", 1, null] } };

function withUnknownFieldsAndFrames(turn: Frame[]): Frame[] {
  return turn.flatMap((frame) => [
    ...UNKNOWN_FRAMES,
    {
      ...frame,
      ...FUTURE_FIELD,
      ...(typeof frame.metrics === "object" && {
        metrics: { ...frame.metrics, ...FUTURE_FIELD },
      }),
      ...(typeof frame.usage === "object" && {
        usage: { ...frame.usage, ...FUTURE_FIELD },
      }),
    },
  ]);
}

function asOldServer(turn: Frame[]): Frame[] {
  return turn.map(
    ({
      runId: _runId,
      runEnd: _runEnd,
      maxTokensReducedForBalance: _reduced,
      ...frame
    }) => frame,
  );
}

const sse = (frames: Frame[]) =>
  frames.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join("");

async function runAgainst(turns: Frame[][]) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const turn of turns)
    fetchMock.mockResolvedValueOnce(new Response(sse(turn)));
  vi.stubGlobal("fetch", fetchMock);

  const events: AgentRunEvent[] = [];
  for await (const event of runAgentLoop({
    baseUrl: "http://localhost:3000",
    chatId: "chat-1",
    userMessage: "What is a.com?",
  })) {
    events.push(event);
  }
  const bodies = fetchMock.mock.calls.map((call) =>
    typeof call[1]?.body === "string"
      ? frameSchema.parse(JSON.parse(call[1].body))
      : null,
  );
  return { events, bodies };
}

describe("the side panel reads the frames the server sends tolerantly (ADR-0002)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked<(message: unknown) => Promise<{ token: string }>>(
      chrome.runtime.sendMessage,
    ).mockResolvedValue({ token: "mock-token" });
    vi.mocked(executeToolViaBackground).mockResolvedValue({
      success: true,
      data: 'uid=1 button "Send"',
      durationMs: 1,
    });
  });

  for (const [name, turns] of Object.entries(RUNS)) {
    it(`${name}: ignores unknown frames and unknown fields, and keeps going on an old server`, async () => {
      const asServed = await runAgainst(turns);
      const withUnknowns = await runAgainst(
        turns.map(withUnknownFieldsAndFrames),
      );
      const oldServer = await runAgainst(turns.map(asOldServer));

      expect(withUnknowns).toEqual(asServed);
      await expect(
        `${JSON.stringify({ asServed, oldServer }, null, 2)}\n`,
      ).toMatchFileSnapshot(`./golden/frames/${name}.json`);
    });
  }
});
