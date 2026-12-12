import { vi } from "vitest";
import { asc, eq } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import { serveWithRequestDb } from "@/lib/db/request-scope";
import { MAX_AGENT_TURNS } from "@prophet/shared/schemas/agent";
import {
  DEFAULT_USAGE,
  anthropicTurn,
  db,
  loggerMock,
  readUntil,
  resetAs,
  seedUserWithChat,
  streamMock,
  text,
  textBlockEvents,
  toolUse,
  toolUseBlockEvents,
} from "./route-test-harness";

export const GOLDEN_DIR = new URL("./golden/", import.meta.url).pathname;

const USER_ID = "user_golden";
const CHAT_ID = "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
const EARLIER_RUN_ID = "11111111-1111-4111-8111-111111111111";
const EARLIER_REPLY_ID = "22222222-2222-4222-8222-222222222222";
const OPENING_ID = "33333333-3333-4333-8333-333333333333";
const RUN_RECORD_ID = "44444444-4444-4444-8444-444444444444";
const SEEDED_IDS = new Set([
  CHAT_ID,
  EARLIER_RUN_ID,
  EARLIER_REPLY_ID,
  OPENING_ID,
  RUN_RECORD_ID,
]);

const MODEL = "claude-haiku-5-5";
const QUESTION = "Open a.com and tell me what it is about";

const navigate = ({ id, url }: { id: string; url: string }) =>
  toolUse({ id, name: "navigate", input: { url } });

const echo = ({ id, url }: { id: string; url: string }) => ({
  content: [text(`Opening ${url}.`), navigate({ id, url })],
  toolResults: [
    {
      type: "tool_result",
      tool_use_id: id,
      content: `Navigated to ${url}`,
    },
  ],
});

const FIRST_TURN_ECHO = echo({ id: "toolu_1", url: "https://a.com" });

type HistoryRow = {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: unknown[];
  at: string;
};

const EARLIER_RUN: HistoryRow[] = [
  {
    id: EARLIER_RUN_ID,
    role: "user",
    content: "What is the weather like?",
    at: "2026-12-01T10:00:00Z",
  },
  {
    id: EARLIER_REPLY_ID,
    role: "assistant",
    content: "I can't see the weather from here.",
    at: "2026-12-01T10:00:05Z",
  },
];

const LIVE_RUN: HistoryRow[] = [
  ...EARLIER_RUN,
  {
    id: OPENING_ID,
    role: "user",
    content: QUESTION,
    at: "2026-12-01T10:01:00Z",
  },
  {
    id: RUN_RECORD_ID,
    role: "assistant",
    content: "Opening https://a.com.",
    toolCalls: [
      {
        type: "tool_use",
        id: "toolu_1",
        name: "navigate",
        input: { url: "https://a.com" },
      },
    ],
    at: "2026-12-01T10:01:05Z",
  },
];

type StreamStub = (
  params: unknown,
  options?: { signal?: AbortSignal },
) => unknown;

export type GoldenTurn = {
  name: string;
  history: HistoryRow[];
  body: Record<string, unknown>;
  stub?: StreamStub;
  env?: Record<string, string>;
  stopAfter?: string;
};

const answers =
  (value: string): StreamStub =>
  () =>
    anthropicTurn({
      events: textBlockEvents({ index: 0, value }),
      stopReason: "end_turn",
      content: [text(value)],
    });

const twoToolCalls: StreamStub = () =>
  anthropicTurn({
    events: [
      ...textBlockEvents({ index: 0, value: "Opening both tabs." }),
      ...toolUseBlockEvents({
        index: 1,
        id: "toolu_a",
        name: "navigate",
        partialJson: '{"url":"https://a.com"}',
      }),
      ...toolUseBlockEvents({
        index: 2,
        id: "toolu_b",
        name: "take_snapshot",
        partialJson: "",
      }),
    ],
    stopReason: "tool_use",
    content: [
      text("Opening both tabs."),
      navigate({ id: "toolu_a", url: "https://a.com" }),
      toolUse({ id: "toolu_b", name: "take_snapshot", input: {} }),
    ],
  });

const webSearch: StreamStub = () => {
  const query = { query: "prophet chrome" };
  const search = {
    type: "server_tool_use",
    id: "srvtoolu_1",
    name: "web_search",
    input: query,
  };
  const result = {
    type: "web_search_tool_result",
    tool_use_id: "srvtoolu_1",
    content: [
      {
        type: "web_search_result",
        url: "https://a.com",
        title: "A",
        page_age: "1 day",
        encrypted_content: "enc-a",
      },
    ],
  };
  const answer = {
    type: "text",
    text: "Prophet is a side panel agent.",
    citations: [
      {
        type: "web_search_result_location",
        url: "https://a.com",
        title: "A",
        cited_text: "a side panel agent",
        encrypted_index: "idx",
      },
    ],
  };
  return anthropicTurn({
    events: [
      {
        type: "content_block_start",
        index: 0,
        content_block: { ...search, input: {} },
      },
      {
        type: "content_block_delta",
        index: 0,
        delta: {
          type: "input_json_delta",
          partial_json: JSON.stringify(query),
        },
      },
      { type: "content_block_stop", index: 0 },
      { type: "content_block_start", index: 1, content_block: result },
      { type: "content_block_stop", index: 1 },
      ...textBlockEvents({ index: 2, value: "Prophet is a side panel agent." }),
    ],
    stopReason: "end_turn",
    content: [search, result, answer],
    usage: { ...DEFAULT_USAGE, cache_read_input_tokens: 4000 },
  });
};

function streamsThen(after: "throw" | "hang"): StreamStub {
  return (_params, options) => ({
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "message_start",
        message: { usage: { ...DEFAULT_USAGE, output_tokens: 1 } },
      };
      yield {
        type: "content_block_start",
        index: 0,
        content_block: { type: "text", text: "" },
      };
      yield {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: "Looking at a.com now" },
      };
      if (after === "throw") throw new Error("529 overloaded_error");
      await new Promise((_resolve, reject) => {
        const signal = options?.signal;
        if (!signal)
          return reject(new Error("no abort signal passed upstream"));
        if (signal.aborted) return reject(new Error("Request was aborted."));
        signal.addEventListener("abort", () =>
          reject(new Error("Request was aborted.")),
        );
      });
    },
    finalMessage: () => new Promise(() => {}),
  });
}

const lastTurnTurns = Array.from({ length: MAX_AGENT_TURNS - 1 }, (_, index) =>
  echo({ id: `toolu_${index + 1}`, url: `https://a.com/${index + 1}` }),
);

export const GOLDEN_TURNS: GoldenTurn[] = [
  {
    name: "first-turn",
    history: EARLIER_RUN,
    body: { userMessage: QUESTION },
    stub: answers("a.com is an example site."),
  },
  {
    name: "first-turn-thinking",
    history: EARLIER_RUN,
    body: { userMessage: QUESTION, enableThinking: true },
    stub: answers("a.com is an example site."),
  },
  {
    name: "continuation",
    history: LIVE_RUN,
    body: { runId: OPENING_ID, previousTurns: [FIRST_TURN_ECHO] },
    stub: answers("a.com is an example site."),
  },
  {
    name: "continuation-without-run-id",
    history: LIVE_RUN,
    body: { previousTurns: [FIRST_TURN_ECHO] },
    stub: answers("a.com is an example site."),
  },
  {
    name: "legacy-continuation",
    history: LIVE_RUN,
    body: {
      previousContent: FIRST_TURN_ECHO.content,
      toolResults: FIRST_TURN_ECHO.toolResults,
    },
    stub: answers("a.com is an example site."),
  },
  {
    name: "superseded-run",
    history: LIVE_RUN,
    body: { runId: EARLIER_RUN_ID, previousTurns: [FIRST_TURN_ECHO] },
  },
  {
    name: "tool-use-turn",
    history: EARLIER_RUN,
    body: { userMessage: QUESTION },
    stub: twoToolCalls,
  },
  {
    name: "last-turn",
    history: LIVE_RUN,
    body: { runId: OPENING_ID, previousTurns: lastTurnTurns },
    stub: twoToolCalls,
  },
  {
    name: "web-search",
    history: EARLIER_RUN,
    body: { userMessage: QUESTION, enableWebSearch: true },
    env: { ENABLE_WEB_SEARCH: "true" },
    stub: webSearch,
  },
  {
    name: "max-tokens",
    history: EARLIER_RUN,
    body: { userMessage: QUESTION },
    stub: () =>
      anthropicTurn({
        events: [
          ...textBlockEvents({ index: 0, value: "Opening a.com." }),
          ...toolUseBlockEvents({
            index: 1,
            id: "toolu_cut",
            name: "navigate",
            partialJson: '{"url":"https://a.c',
          }),
        ],
        stopReason: "max_tokens",
        content: [
          text("Opening a.com."),
          navigate({ id: "toolu_cut", url: "https://a.c" }),
        ],
      }),
  },
  {
    name: "refusal",
    history: EARLIER_RUN,
    body: { userMessage: QUESTION },
    stub: () =>
      anthropicTurn({
        events: textBlockEvents({ index: 0, value: "I can" }),
        stopReason: "refusal",
        content: [text("I can")],
      }),
  },
  {
    name: "invalid-request",
    history: EARLIER_RUN,
    body: { userMessage: QUESTION },
    stub: () => {
      throw new Error("400 invalid_request_error: something is off");
    },
  },
  {
    name: "upstream-error",
    history: EARLIER_RUN,
    body: { userMessage: QUESTION },
    stub: streamsThen("throw"),
  },
  {
    name: "stop",
    history: EARLIER_RUN,
    body: { userMessage: QUESTION },
    stub: streamsThen("hang"),
    stopAfter: "content_delta",
  },
];

export type GoldenFiles = {
  response: string;
  anthropicRequest: string;
  runRecord: string;
  billing: string;
  logs: string;
};

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const TIMESTAMP = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g;
const DURATION = /"(\w+Ms)": \d+/g;

function normalise(files: GoldenFiles): GoldenFiles {
  const names = new Map<string, string>();
  const rename = (value: string) =>
    value
      .replace(UUID, (id) => {
        if (SEEDED_IDS.has(id)) return id;
        const known = names.get(id);
        if (known) return known;
        const name = `<generated-id-${names.size + 1}>`;
        names.set(id, name);
        return name;
      })
      .replace(TIMESTAMP, "<timestamp>")
      .replace(DURATION, '"$1": "<duration>"');
  return {
    response: rename(files.response),
    anthropicRequest: rename(files.anthropicRequest),
    runRecord: rename(files.runRecord),
    billing: rename(files.billing),
    logs: rename(files.logs),
  };
}

async function seed(turn: GoldenTurn): Promise<void> {
  await resetAs(USER_ID);
  await seedUserWithChat({
    userId: USER_ID,
    chatId: CHAT_ID,
    credits: 1,
    purchased: 1000,
    tier: "pro",
  });
  for (const row of turn.history) {
    await db.insert(schema.messages).values({
      id: row.id,
      chatId: CHAT_ID,
      role: row.role,
      content: row.content,
      toolCalls: row.toolCalls ? JSON.stringify(row.toolCalls) : null,
      model: row.role === "assistant" ? MODEL : null,
      inputTokens: 0,
      outputTokens: 0,
      costCents: 0,
      createdAt: new Date(row.at),
    });
  }
  for (const [name, value] of Object.entries(turn.env ?? {})) {
    vi.stubEnv(name, value);
  }
  if (turn.stub) streamMock.mockImplementationOnce(turn.stub);
}

async function respond({
  turn,
  post,
  url,
}: {
  turn: GoldenTurn;
  post: (request: Request) => Promise<Response>;
  url: string;
}): Promise<string> {
  const keptAlive: Promise<unknown>[] = [];
  const response = await serveWithRequestDb({
    ctx: { waitUntil: (promise) => void keptAlive.push(promise) },
    openClient: () => ({ db, close: async () => {} }),
    handle: () =>
      post(
        new Request(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chatId: CHAT_ID, model: MODEL, ...turn.body }),
        }),
      ),
  });
  const head = `HTTP ${response.status} ${response.headers.get("Content-Type")}\n\n`;
  if (!turn.stopAfter) {
    const body = await response.text();
    await Promise.all(keptAlive);
    return head + body;
  }
  const { reader, seen } = await readUntil({
    response,
    marker: turn.stopAfter,
  });
  await reader.cancel();
  await Promise.all(keptAlive);
  return head + seen;
}

const pretty = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

async function readRunRecord(): Promise<string> {
  const rows = await db.query.messages.findMany({
    where: eq(schema.messages.chatId, CHAT_ID),
    orderBy: [asc(schema.messages.createdAt)],
  });
  const chat = await db.query.chats.findFirst({
    where: eq(schema.chats.id, CHAT_ID),
  });
  return pretty({
    messages: rows.map(
      ({ chatId: _chatId, createdAt: _createdAt, ...row }) => row,
    ),
    chat: chat && {
      contextTokens: chat.contextTokens,
      contextInputTokens: chat.contextInputTokens,
      contextOutputTokens: chat.contextOutputTokens,
      contextReasoningTokens: chat.contextReasoningTokens,
      contextCachedInputTokens: chat.contextCachedInputTokens,
      touched: chat.updatedAt.getTime() !== chat.createdAt.getTime(),
    },
  });
}

const HOLD_LOG = /hold/i;

async function readBilling(): Promise<string> {
  const user = await db.query.users.findFirst({
    where: eq(schema.users.id, USER_ID),
  });
  const usage = await db.select().from(schema.usageRecords);
  const holdLog = (["info", "warn", "error"] as const).flatMap((level) =>
    loggerMock[level].mock.calls
      .filter(([, message]) => HOLD_LOG.test(message))
      .map(([fields, message]) => ({ level, message, fields })),
  );
  return pretty({
    balance: user && {
      creditsRemaining: user.creditsRemaining,
      purchasedCredits: user.purchasedCredits,
    },
    usageRecords: usage.map(
      ({ id: _id, createdAt: _createdAt, ...row }) => row,
    ),
    holdLog,
  });
}

function readLogs(): string {
  return pretty(
    (["debug", "info", "warn", "error"] as const).map((level) => ({
      level,
      calls: loggerMock[level].mock.calls.map(([fields, message]) => ({
        message,
        fields,
      })),
    })),
  );
}

export async function captureTurn({
  turn,
  post,
  url,
}: {
  turn: GoldenTurn;
  post: (request: Request) => Promise<Response>;
  url: string;
}): Promise<GoldenFiles> {
  await seed(turn);
  const response = await respond({ turn, post, url });
  const params = streamMock.mock.calls[0]?.[0];
  return normalise({
    response,
    anthropicRequest: params === undefined ? "no request\n" : pretty(params),
    runRecord: await readRunRecord(),
    billing: await readBilling(),
    logs: readLogs(),
  });
}

export const goldenPath = ({
  turn,
  file,
}: {
  turn: GoldenTurn;
  file: keyof GoldenFiles;
}): string => {
  const names: Record<keyof GoldenFiles, string> = {
    response: "response.sse",
    anthropicRequest: "anthropic-request.json",
    runRecord: "run-record.json",
    billing: "billing.json",
    logs: "logs.json",
  };
  return `${GOLDEN_DIR}${turn.name}/${names[file]}`;
};
