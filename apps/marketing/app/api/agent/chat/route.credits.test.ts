import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import {
  AGENT_TURN_MAX_TOKENS,
  getAgentMinTokens,
} from "@/lib/agent/web-search";
import { currentRequestDb, serveWithRequestDb } from "@/lib/db/request-scope";
import {
  AGENT_CHAT_URL,
  balance as balanceOf,
  createTables,
  db,
  loggerMock,
  logRequestMock,
  postAgentChat,
  postRaw,
  resetAs,
  seedUserWithChat,
  streamMock,
} from "./route-test-harness";

const USER_ID = "user_free";
const CHAT_ID = "550e8400-e29b-41d4-a716-446655440000";

beforeAll(createTables);

beforeEach(async () => {
  await resetAs(USER_ID);
});

async function seedUser({
  credits,
  purchased = 0,
  history = [],
  tier = "free",
}: {
  credits: number;
  purchased?: number;
  history?: string[];
  tier?: "free" | "pro" | "premium" | "ultra";
}) {
  await seedUserWithChat({
    userId: USER_ID,
    chatId: CHAT_ID,
    credits,
    purchased,
    tier,
  });
  for (const [index, content] of history.entries()) {
    await db.insert(schema.messages).values({
      chatId: CHAT_ID,
      role: index % 2 === 0 ? "user" : "assistant",
      content,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)),
    });
  }
}

const balance = () => balanceOf(USER_ID);

async function balances(): Promise<
  { subscription: number; purchased: number } | undefined
> {
  const row = await db.query.users.findFirst({
    where: eq(schema.users.id, USER_ID),
  });
  return (
    row && {
      subscription: row.creditsRemaining,
      purchased: row.purchasedCredits,
    }
  );
}

function post(body: Record<string, unknown>) {
  return postAgentChat({ chatId: CHAT_ID, ...body });
}

function continuationTurn({ model }: { model: string }) {
  return {
    model,
    enableThinking: false,
    previousContent: [
      { type: "text", text: "Opening your inbox." },
      {
        type: "tool_use",
        id: "toolu_1",
        name: "navigate",
        input: { url: "https://mail.google.com" },
      },
    ],
    toolResults: [
      { type: "tool_result", tool_use_id: "toolu_1", content: "Navigated" },
    ],
  };
}

function completedTurn({
  inputTokens,
  outputTokens,
}: {
  inputTokens: number;
  outputTokens: number;
}) {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "message_start",
        message: { usage: { input_tokens: inputTokens, output_tokens: 1 } },
      };
      yield {
        type: "content_block_start",
        index: 0,
        content_block: { type: "text", text: "" },
      };
      yield {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: "Done." },
      };
      yield { type: "content_block_stop", index: 0 };
      yield {
        type: "message_delta",
        delta: { stop_reason: "end_turn" },
        usage: { output_tokens: outputTokens },
      };
    },
    finalMessage: () =>
      Promise.resolve({
        stop_reason: "end_turn",
        content: [{ type: "text", text: "Done." }],
        usage: { input_tokens: inputTokens, output_tokens: outputTokens },
      }),
  };
}

const CACHED_USAGE = {
  input_tokens: 1_000,
  cache_creation_input_tokens: 2_000,
  cache_read_input_tokens: 100_000,
};

function cachedTurn({
  outputTokens,
  stopReason = "end_turn",
}: {
  outputTokens: number;
  stopReason?: string;
}) {
  return {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: "message_start",
        message: { usage: { ...CACHED_USAGE, output_tokens: 1 } },
      };
      yield {
        type: "content_block_start",
        index: 0,
        content_block: { type: "text", text: "" },
      };
      yield {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: "Done." },
      };
      yield { type: "content_block_stop", index: 0 };
      yield {
        type: "message_delta",
        delta: { stop_reason: stopReason },
        usage: { output_tokens: outputTokens },
      };
    },
    finalMessage: () =>
      Promise.resolve({
        stop_reason: stopReason,
        content: [{ type: "text", text: "Done." }],
        usage: { ...CACHED_USAGE, output_tokens: outputTokens },
      }),
  };
}

function turnThatHangsAfterStreaming(
  usage: Record<string, number> = { input_tokens: 10_000 },
  abortTakesMs = 0,
) {
  const upstream: { signal?: AbortSignal } = {};
  streamMock.mockImplementation(
    (_params: unknown, options?: { signal?: AbortSignal }) => {
      upstream.signal = options?.signal;
      return {
        [Symbol.asyncIterator]: async function* () {
          yield {
            type: "message_start",
            message: { usage: { ...usage, output_tokens: 1 } },
          };
          yield {
            type: "content_block_start",
            index: 0,
            content_block: { type: "text", text: "" },
          };
          yield {
            type: "content_block_delta",
            index: 0,
            delta: { type: "text_delta", text: "x".repeat(4000) },
          };
          await new Promise((_resolve, reject) => {
            if (!options?.signal)
              return reject(new Error("no abort signal passed upstream"));
            options.signal.addEventListener("abort", () => {
              setTimeout(
                () => reject(new Error("Request was aborted.")),
                abortTakesMs,
              );
            });
          });
        },
        finalMessage: () => new Promise(() => {}),
      };
    },
  );
  return upstream;
}

async function readUntil(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  marker: string,
) {
  const decoder = new TextDecoder();
  let seen = "";
  while (!seen.includes(marker)) {
    const { value, done } = await reader.read();
    if (done) throw new Error(`stream ended before ${marker}`);
    seen += decoder.decode(value);
  }
}

function streamEvent(events: string, type: string): unknown {
  const matching = events
    .split("\n\n")
    .map((frame) => frame.replace(/^data: /, ""))
    .filter((data) => data.includes(`"type":"${type}"`));
  const [only] = matching;
  return matching.length === 1 && only !== undefined
    ? JSON.parse(only)
    : undefined;
}

function doneEvent(events: string): unknown {
  return streamEvent(events, "done");
}

function sentMaxTokens(): number | undefined {
  return streamMock.mock.calls[0]?.[0].max_tokens;
}

describe("credit reservation in POST /api/agent/chat", () => {
  it("shrinks Opus 5.5 max_tokens to what 20 credits afford and charges only the actual cost", async () => {
    await seedUser({ credits: 20 });
    streamMock.mockReturnValue(
      completedTurn({ inputTokens: 1000, outputTokens: 500 }),
    );

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    await response.text();

    expect(sentMaxTokens()).toBeGreaterThanOrEqual(4096);
    expect(sentMaxTokens()).toBeLessThan(16_000);
    expect(await balance()).toBe(18);
  });

  it("shrinks a Haiku thinking turn to what the balance affords, never below the thinking floor", async () => {
    const outcomes: Array<number | "refused"> = [];
    for (let credits = 0; credits <= 2; credits++) {
      streamMock.mockClear();
      await db.delete(schema.users);
      await seedUser({ credits });
      streamMock.mockReturnValue(
        completedTurn({ inputTokens: 100, outputTokens: 100 }),
      );

      const response = await post({
        userMessage: "Hello",
        model: "claude-haiku-5-5",
        enableThinking: true,
      });
      await response.text();

      const call = streamMock.mock.calls[0]?.[0];
      if (!call) {
        expect(response.status).toBe(402);
        outcomes.push("refused");
        continue;
      }
      expect(call.thinking).toEqual({
        type: "adaptive",
        display: "summarized",
      });
      expect(call.max_tokens).toBeGreaterThanOrEqual(getAgentMinTokens(true));
      outcomes.push(call.max_tokens);
    }

    expect(outcomes[0]).toBe("refused");
    expect(outcomes[1]).toBeLessThan(16_000);
    expect(outcomes[2]).toBe(16_000);
  });

  it("20 parallel Opus 5.5 requests cannot push a 20-credit account below zero", async () => {
    await seedUser({ credits: 20 });
    streamMock.mockImplementation(() =>
      completedTurn({ inputTokens: 1000, outputTokens: 500 }),
    );

    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        post({ userMessage: "Hello", model: "claude-opus-5-5" }),
      ),
    );
    await Promise.all(responses.map((response) => response.text()));

    const served = responses.filter(
      (response) => response.status === 200,
    ).length;
    const refused = responses.filter(
      (response) => response.status === 409 || response.status === 402,
    ).length;
    expect(served + refused).toBe(20);
    expect(served).toBeGreaterThanOrEqual(1);
    expect(await balance()).toBe(20 - 2 * served);
    expect(await balance()).toBeGreaterThanOrEqual(0);
  });

  it("refunds the whole hold when Anthropic fails before reporting any usage", async () => {
    await seedUser({ credits: 20 });
    streamMock.mockRejectedValue(
      new Error('529 {"type":"error","error":{"type":"overloaded_error"}}'),
    );

    const response = await post({
      userMessage: "Hello",
      model: "claude-haiku-5-5",
    });
    const events = await response.text();

    expect(events).toContain("ANTHROPIC_OVERLOADED");
    expect(await balance()).toBe(20);
  });

  it("a client disconnect mid-stream aborts Anthropic and settles the usage so far", async () => {
    await seedUser({ credits: 1000 });
    const upstream = turnThatHangsAfterStreaming();

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    const reader = response.body!.getReader();
    await readUntil(reader, "content_delta");
    await reader.cancel();

    await vi.waitFor(async () => expect(await balance()).toBe(990));
    expect(upstream.signal?.aborted).toBe(true);
  });

  it("on a Worker, keeps the request and its database client until a disconnected Turn has settled", async () => {
    await seedUser({ credits: 1000 });
    turnThatHangsAfterStreaming({ input_tokens: 10_000 }, 30);
    const keptAlive: Promise<unknown>[] = [];
    let balanceWhenClosed: number | undefined;

    const response = await serveWithRequestDb({
      ctx: { waitUntil: (promise) => void keptAlive.push(promise) },
      openClient: () => ({
        db,
        close: async () => {
          balanceWhenClosed = await balance();
        },
      }),
      handle: () => {
        currentRequestDb();
        return post({ userMessage: "Hello", model: "claude-opus-5-5" });
      },
    });
    if (!response.body) throw new Error("expected a streamed body");
    const reader = response.body.getReader();
    await readUntil(reader, "content_delta");
    await reader.cancel();
    await Promise.all(keptAlive);

    expect(balanceWhenClosed).toBe(990);
  });

  it("returns the whole Hold when the route fails after reserving and before streaming", async () => {
    await seedUser({ credits: 1000 });
    logRequestMock.mockRejectedValueOnce(new Error("disk full"));

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });

    expect(response.status).toBe(500);
    expect(await balance()).toBe(1000);
    expect(streamMock).not.toHaveBeenCalled();
  });

  const logged = (message: string) =>
    loggerMock.info.mock.calls
      .filter(([, text]) => text === message)
      .map(([fields]) => fields);

  describe("usage log, for measuring a Turn in production", () => {
    it("logs the Turn's settings and its server timings with the usage", async () => {
      await seedUser({ credits: 1000 });
      streamMock.mockReturnValue(
        completedTurn({ inputTokens: 1000, outputTokens: 500 }),
      );

      await (
        await post({ userMessage: "Hello", model: "claude-opus-5-5" })
      ).text();

      const [completed] = logged("Agent stream completed");
      expect(completed).toMatchObject({
        enableThinking: false,
        maxTokens: AGENT_TURN_MAX_TOKENS,
        maxTokensReducedForBalance: false,
        runEnd: null,
        preStreamMs: expect.any(Number),
        ttftMs: expect.any(Number),
        streamMs: expect.any(Number),
      });
      expect(logged("Credit hold settled")[0]).toMatchObject({
        settleMs: expect.any(Number),
      });
    });
  });

  describe("Hold log, for finding a Hold the Worker never settled", () => {
    it("logs a finished Turn's Hold when taken and when settled, under one id", async () => {
      await seedUser({ credits: 1000 });
      streamMock.mockReturnValue(
        completedTurn({ inputTokens: 1000, outputTokens: 500 }),
      );

      await (
        await post({ userMessage: "Hello", model: "claude-opus-5-5" })
      ).text();

      const [taken, ...moreTaken] = logged("Credit hold taken");
      const [settled, ...moreSettled] = logged("Credit hold settled");
      expect(moreTaken).toEqual([]);
      expect(moreSettled).toEqual([]);
      expect(taken).toMatchObject({
        userId: USER_ID,
        chatId: CHAT_ID,
        holdId: expect.any(String),
      });
      expect(taken?.reserveCents).toBeGreaterThan(0);
      expect(settled).toMatchObject({ holdId: taken?.holdId, actualCents: 2 });
    });

    it("logs a disconnected Turn's Hold as settled under the id it was taken with", async () => {
      await seedUser({ credits: 1000 });
      turnThatHangsAfterStreaming();

      const response = await post({
        userMessage: "Hello",
        model: "claude-opus-5-5",
      });
      if (!response.body) throw new Error("expected a streamed body");
      const reader = response.body.getReader();
      await readUntil(reader, "content_delta");
      await reader.cancel();
      await vi.waitFor(() =>
        expect(logged("Credit hold settled")).toHaveLength(1),
      );

      const [taken] = logged("Credit hold taken");
      expect(logged("Credit hold settled")[0]).toMatchObject({
        holdId: taken?.holdId,
        actualCents: 10,
      });
    });
  });

  it("settles exactly once when the request signal and the stream cancel both fire", async () => {
    await seedUser({ credits: 1000 });
    turnThatHangsAfterStreaming();
    const disconnect = new AbortController();

    const response = await postRaw(
      new Request(AGENT_CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: CHAT_ID,
          userMessage: "Hello",
          model: "claude-opus-5-5",
        }),
        signal: disconnect.signal,
      }),
    );
    const reader = response.body!.getReader();
    await readUntil(reader, "content_delta");
    disconnect.abort();
    await reader.cancel();

    await vi.waitFor(async () => expect(await balance()).toBe(990));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await balance()).toBe(990);
    const usage = await db
      .select()
      .from(schema.usageRecords)
      .where(eq(schema.usageRecords.userId, USER_ID));
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({ inputTokens: 10_000, costCents: 10 });
  });

  it("refunds the whole hold when the stream breaks before message_start", async () => {
    await seedUser({ credits: 20 });
    streamMock.mockReturnValue({
      [Symbol.asyncIterator]: async function* () {
        yield* [];
        throw new Error("socket hang up");
      },
      finalMessage: () => Promise.reject(new Error("socket hang up")),
    });

    const response = await post({
      userMessage: "Hello",
      model: "claude-haiku-5-5",
    });
    await response.text();

    expect(await balance()).toBe(20);
  });

  it("answers 402 INSUFFICIENT_BALANCE without calling Anthropic when the floor reserve does not fit", async () => {
    await seedUser({
      credits: 20,
      history: ["a".repeat(30_000), "b".repeat(30_000)],
    });

    const response = await post({
      userMessage: "continue",
      model: "claude-opus-5-5",
    });
    const body = await response.json();

    expect(response.status).toBe(402);
    expect(body).toEqual({
      error:
        "Not enough credits left for Opus 5.5. Switch to Haiku 5.5 or buy more credits.",
      code: "INSUFFICIENT_BALANCE",
      details: {
        pricingUrl: "/pricing",
        isContinuation: false,
        suggestedModel: "claude-haiku-5-5",
        canUpgrade: true,
      },
    });
    expect(streamMock).not.toHaveBeenCalled();
    expect(await balance()).toBe(20);
  });
});

describe("prompt-cache billing in POST /api/agent/chat", () => {
  it("charges cache writes and cache reads on top of uncached input for Opus 5.5", async () => {
    await seedUser({ credits: 1000 });
    streamMock.mockReturnValue(cachedTurn({ outputTokens: 500 }));

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    await response.text();

    expect(await balance()).toBe(994);
  });

  it("reports the full prompt size, cached tokens included, as the chat context", async () => {
    await seedUser({ credits: 1000 });
    streamMock.mockReturnValue(cachedTurn({ outputTokens: 500 }));

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    await response.text();

    const chat = await db.query.chats.findFirst({
      where: eq(schema.chats.id, CHAT_ID),
    });
    expect(chat).toMatchObject({
      contextInputTokens: 103_000,
      contextCachedInputTokens: 100_000,
      contextOutputTokens: 500,
      contextTokens: 103_500,
    });
  });

  it("streams the full prompt size and the cache-aware cost to the extension", async () => {
    await seedUser({ credits: 1000 });
    streamMock.mockReturnValue(cachedTurn({ outputTokens: 500 }));

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    const events = await response.text();

    const usage = {
      inputTokens: 103_000,
      cacheCreationInputTokens: 2_000,
      cacheReadInputTokens: 100_000,
      outputTokens: 500,
      costCents: 6,
    };
    expect(streamEvent(events, "metrics_update")).toMatchObject({
      metrics: usage,
    });
    expect(streamEvent(events, "execution_complete")).toMatchObject({
      metrics: usage,
    });
    expect(streamEvent(events, "done")).toMatchObject({ usage });
  });

  it("records the cache buckets on the usage row so the charge can be audited", async () => {
    await seedUser({ credits: 1000 });
    streamMock.mockReturnValue(cachedTurn({ outputTokens: 500 }));

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    await response.text();

    const usage = await db
      .select()
      .from(schema.usageRecords)
      .where(eq(schema.usageRecords.userId, USER_ID));
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({
      inputTokens: 1_000,
      cacheCreationInputTokens: 2_000,
      cacheReadInputTokens: 100_000,
      outputTokens: 500,
      costCents: 6,
      model: "claude-opus-5-5",
    });
  });

  it("bills the final usage when server-tool iterations grew the prompt after message_start", async () => {
    await seedUser({ credits: 1000 });
    streamMock.mockReturnValue({
      [Symbol.asyncIterator]: async function* () {
        yield {
          type: "message_start",
          message: { usage: { ...CACHED_USAGE, output_tokens: 1 } },
        };
        yield {
          type: "content_block_start",
          index: 0,
          content_block: { type: "text", text: "" },
        };
        yield {
          type: "content_block_delta",
          index: 0,
          delta: { type: "text_delta", text: "Done." },
        };
        yield { type: "content_block_stop", index: 0 };
        yield {
          type: "message_delta",
          delta: { stop_reason: "end_turn" },
          usage: { output_tokens: 500 },
        };
      },
      finalMessage: () =>
        Promise.resolve({
          stop_reason: "end_turn",
          content: [{ type: "text", text: "Done." }],
          usage: {
            ...CACHED_USAGE,
            input_tokens: 6_000,
            output_tokens: 500,
            server_tool_use: { web_search_requests: 1 },
          },
        }),
    });

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    await response.text();

    expect(await balance()).toBe(990);
  });

  it("a disconnect mid-stream still bills the cache writes and reads already reported", async () => {
    await seedUser({ credits: 1000 });
    turnThatHangsAfterStreaming(CACHED_USAGE);

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    const reader = response.body!.getReader();
    await readUntil(reader, "content_delta");
    await reader.cancel();

    await vi.waitFor(async () => expect(await balance()).toBe(990));
  });
});

describe("done event in POST /api/agent/chat", () => {
  it("flags maxTokensReducedForBalance when a low balance shrank the turn", async () => {
    await seedUser({ credits: 20 });
    streamMock.mockReturnValue(
      completedTurn({ inputTokens: 1000, outputTokens: 500 }),
    );

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });

    expect(doneEvent(await response.text())).toMatchObject({
      type: "done",
      maxTokensReducedForBalance: true,
    });
  });

  it("does not flag maxTokensReducedForBalance when the balance covers the full turn", async () => {
    await seedUser({ credits: 1000 });
    streamMock.mockReturnValue(
      completedTurn({ inputTokens: 1000, outputTokens: 500 }),
    );

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });

    expect(sentMaxTokens()).toBe(16_000);
    expect(doneEvent(await response.text())).toMatchObject({
      type: "done",
      maxTokensReducedForBalance: false,
    });
  });
});

describe("402 INSUFFICIENT_BALANCE wording in POST /api/agent/chat", () => {
  it("tells a fresh free account on Opus 5.5 + Thinking to turn Thinking off or switch to Haiku", async () => {
    await seedUser({ credits: 20 });

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
      enableThinking: true,
    });
    const body = await response.json();

    expect(response.status).toBe(402);
    expect(body).toEqual({
      error:
        "Not enough credits left for Opus 5.5 with Thinking. Turn off Thinking, switch to Haiku 5.5, or buy more credits.",
      code: "INSUFFICIENT_BALANCE",
      details: {
        pricingUrl: "/pricing",
        isContinuation: false,
        suggestedModel: "claude-haiku-5-5",
        suggestDisableThinking: true,
        canUpgrade: true,
      },
    });
    expect(streamMock).not.toHaveBeenCalled();
  });

  it('mid-agent-loop on Opus 5.5, tells the user to switch to Haiku and send "continue"', async () => {
    await seedUser({ credits: 8, history: ["Open my inbox"] });

    const response = await post(continuationTurn({ model: "claude-opus-5-5" }));
    const body = await response.json();

    expect(response.status).toBe(402);
    expect(body).toEqual({
      error:
        'Stopped partway: not enough credits left to finish this task. Switch to Haiku 5.5 and send "continue", or buy more credits.',
      code: "INSUFFICIENT_BALANCE",
      details: {
        pricingUrl: "/pricing",
        isContinuation: true,
        suggestedModel: "claude-haiku-5-5",
        canUpgrade: true,
      },
    });
  });

  it('mid-agent-loop with not even Haiku affordable, says the task stopped and to buy credits then "continue"', async () => {
    await seedUser({ credits: 0, history: ["Open my inbox"] });

    const response = await post(continuationTurn({ model: "claude-opus-5-5" }));
    const body = await response.json();

    expect(response.status).toBe(402);
    expect(body).toEqual({
      error: `Stopped partway: you're out of credits. Buy more credits, then send "continue".`,
      code: "INSUFFICIENT_BALANCE",
      details: {
        pricingUrl: "/pricing",
        isContinuation: true,
        canUpgrade: true,
      },
    });
  });

  it("first turn with not even Haiku affordable, tells a free user to buy credits or upgrade", async () => {
    await seedUser({ credits: 0 });

    const response = await post({
      userMessage: "Hello",
      model: "claude-haiku-5-5",
    });
    const body = await response.json();

    expect(response.status).toBe(402);
    expect(body).toEqual({
      error: `You're out of credits. Buy more credits or upgrade your plan to keep going.`,
      code: "INSUFFICIENT_BALANCE",
      details: {
        pricingUrl: "/pricing",
        isContinuation: false,
        canUpgrade: true,
      },
    });
  });

  it("first turn with nothing affordable on the top plan, only offers extra credits", async () => {
    await seedUser({ credits: 0, tier: "ultra" });

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    const body = await response.json();

    expect(response.status).toBe(402);
    expect(body).toEqual({
      error: `You're out of credits. Buy extra credits to keep going.`,
      code: "INSUFFICIENT_BALANCE",
      details: {
        pricingUrl: "/pricing",
        isContinuation: false,
        canUpgrade: false,
      },
    });
  });

  it("on Haiku 5.5 + Thinking, only suggests turning Thinking off (there is no cheaper model)", async () => {
    await seedUser({ credits: 12, history: ["x".repeat(240_000)] });

    const response = await post({
      userMessage: "Hello",
      model: "claude-haiku-5-5",
      enableThinking: true,
    });
    const body = await response.json();

    expect(response.status).toBe(402);
    expect(body).toEqual({
      error:
        "Not enough credits left for Haiku 5.5 with Thinking. Turn off Thinking or buy more credits.",
      code: "INSUFFICIENT_BALANCE",
      details: {
        pricingUrl: "/pricing",
        isContinuation: false,
        suggestDisableThinking: true,
        canUpgrade: true,
      },
    });
  });
});

describe("a new Free user with the 7-Credit Free grant in POST /api/agent/chat", () => {
  const FREE_GRANT = 7;

  it("runs a Haiku Turn and charges the 1-Credit Minimum charge", async () => {
    await seedUser({ credits: FREE_GRANT });
    streamMock.mockReturnValue(
      completedTurn({ inputTokens: 1000, outputTokens: 500 }),
    );

    const response = await post({
      userMessage: "Hello",
      model: "claude-haiku-5-5",
    });
    await response.text();

    expect(response.status).toBe(200);
    expect(streamMock).toHaveBeenCalledTimes(1);
    expect(await balance()).toBe(6);
  });

  it("refuses an Opus 5.5 Turn the balance cannot cover and points to Haiku", async () => {
    await seedUser({ credits: FREE_GRANT });

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    const body = await response.json();

    expect(response.status).toBe(402);
    expect(body).toEqual({
      error:
        "Not enough credits left for Opus 5.5. Switch to Haiku 5.5 or buy more credits.",
      code: "INSUFFICIENT_BALANCE",
      details: {
        pricingUrl: "/pricing",
        isContinuation: false,
        suggestedModel: "claude-haiku-5-5",
        canUpgrade: true,
      },
    });
    expect(streamMock).not.toHaveBeenCalled();
    expect(await balance()).toBe(FREE_GRANT);
  });

  it("runs a Sonnet 5.5 Turn on a fresh chat, whose floor is exactly the 7-Credit grant, with max_tokens cut to fit", async () => {
    await seedUser({ credits: FREE_GRANT });
    streamMock.mockReturnValue(
      completedTurn({ inputTokens: 1000, outputTokens: 500 }),
    );

    const response = await post({
      userMessage: "Hello",
      model: "claude-sonnet-5-5",
    });
    const events = await response.text();

    expect(response.status).toBe(200);
    expect(streamMock).toHaveBeenCalledTimes(1);
    expect(sentMaxTokens()).toBe(4146);
    expect(doneEvent(events)).toMatchObject({
      maxTokensReducedForBalance: true,
    });
    expect(await balance()).toBe(6);
  });

  it("refuses a Sonnet 5.5 Turn with some chat history the balance cannot cover, and Haiku still runs", async () => {
    await seedUser({ credits: FREE_GRANT, history: ["a".repeat(4_000)] });

    const sonnet = await post({
      userMessage: "Hello",
      model: "claude-sonnet-5-5",
    });
    const body = await sonnet.json();

    expect(sonnet.status).toBe(402);
    expect(body).toEqual({
      error:
        "Not enough credits left for Sonnet 5.5. Switch to Haiku 5.5 or buy more credits.",
      code: "INSUFFICIENT_BALANCE",
      details: {
        pricingUrl: "/pricing",
        isContinuation: false,
        suggestedModel: "claude-haiku-5-5",
        canUpgrade: true,
      },
    });
    expect(streamMock).not.toHaveBeenCalled();

    streamMock.mockReturnValue(
      completedTurn({ inputTokens: 3000, outputTokens: 500 }),
    );
    const haiku = await post({
      userMessage: "Hello",
      model: "claude-haiku-5-5",
    });
    await haiku.text();

    expect(haiku.status).toBe(200);
    expect(await balance()).toBe(6);
  });

  it("refuses a Sonnet 5.5 + Thinking Turn and offers turning Thinking off or Haiku", async () => {
    await seedUser({ credits: FREE_GRANT });

    const response = await post({
      userMessage: "Hello",
      model: "claude-sonnet-5-5",
      enableThinking: true,
    });
    const body = await response.json();

    expect(response.status).toBe(402);
    expect(body).toMatchObject({
      code: "INSUFFICIENT_BALANCE",
      details: {
        suggestedModel: "claude-haiku-5-5",
        suggestDisableThinking: true,
        canUpgrade: true,
      },
    });
    expect(streamMock).not.toHaveBeenCalled();
    expect(await balance()).toBe(FREE_GRANT);
  });
});

describe("Subscription credits and Purchased credits in POST /api/agent/chat", () => {
  it("spends the Free grant before Purchased credits", async () => {
    await seedUser({ credits: 7, purchased: 100 });
    streamMock.mockReturnValue(
      completedTurn({ inputTokens: 1000, outputTokens: 500 }),
    );

    const response = await post({
      userMessage: "Hello",
      model: "claude-haiku-5-5",
    });
    await response.text();

    expect(response.status).toBe(200);
    expect(await balances()).toEqual({ subscription: 6, purchased: 100 });
  });

  it("runs a Turn the combined balance covers when Subscription credits alone fall short", async () => {
    await seedUser({ credits: 7, purchased: 10 });
    streamMock.mockReturnValue(
      completedTurn({ inputTokens: 1000, outputTokens: 500 }),
    );

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    await response.text();

    expect(response.status).toBe(200);
    expect(await balances()).toEqual({ subscription: 5, purchased: 10 });
  });

  it("runs a Turn on Purchased credits alone", async () => {
    await seedUser({ credits: 0, purchased: 20 });
    streamMock.mockReturnValue(
      completedTurn({ inputTokens: 1000, outputTokens: 500 }),
    );

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    await response.text();

    expect(response.status).toBe(200);
    expect(await balances()).toEqual({ subscription: 0, purchased: 18 });
  });

  it("answers 402 INSUFFICIENT_BALANCE when the combined balance cannot cover the hold", async () => {
    await seedUser({ credits: 7, purchased: 6 });

    const response = await post({
      userMessage: "Hello",
      model: "claude-opus-5-5",
    });
    const body = await response.json();

    expect(response.status).toBe(402);
    expect(body).toMatchObject({
      code: "INSUFFICIENT_BALANCE",
      details: { suggestedModel: "claude-haiku-5-5" },
    });
    expect(streamMock).not.toHaveBeenCalled();
    expect(await balances()).toEqual({ subscription: 7, purchased: 6 });
  });
});
