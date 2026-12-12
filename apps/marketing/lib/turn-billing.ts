import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { getModelContextWindow } from "@prophet/shared/schemas/agent";
import { errorMessage } from "@prophet/shared/utils/text";
import { chats, usageRecords, users } from "@/lib/db/schema";
import {
  estimateTextTokens,
  planHold,
  holdCredits,
  settleCredits,
  type CreditHold,
} from "@/lib/credit-hold";
import { totalCredits } from "@/lib/credit-balance";
import { describeInsufficientBalance } from "@/lib/agent/insufficient-balance";
import {
  AGENT_TURN_MAX_TOKENS,
  getAgentMinTokens,
  WEB_SEARCH_MAX_USES,
} from "@/lib/agent/web-search";
import { error } from "@/types";
import {
  writeRunRecord,
  type RunRequest,
  type TurnEnding,
} from "@/lib/agent/run-record";
import { logger } from "@/lib/logger";
import {
  calculateUsageCostInCredits,
  type ModelName,
  type TokenUsage,
} from "@/lib/pricing";

type HoldStore = Pick<
  PgDatabase<PgQueryResultHKT>,
  "$with" | "with" | "select" | "insert" | "update"
>;
type HoldDatabase = HoldStore & {
  transaction: <T>(run: (tx: HoldStore) => Promise<T>) => Promise<T>;
};

type HoldContext = {
  db: HoldDatabase;
  userId: string;
  chatId: string;
  model: ModelName;
  holdId: string;
  hold: CreditHold;
  holdCents: number;
};

export type PartialTurn = {
  usageReported: boolean;
  usage: TokenUsage;
  streamedOutput: string;
  text: string;
};

export type TurnOutcome =
  | { type: "not_started" }
  | {
      type: "finished";
      request: RunRequest;
      usage: TokenUsage;
      ending: TurnEnding;
      isFinalTurn: boolean;
    }
  | { type: "unfinished"; request: RunRequest; partial: PartialTurn };

export type TurnHold = {
  readonly holdCents: number;
  close(outcome: TurnOutcome): Promise<{ chargedCents: number } | null>;
};

export type TurnEstimate = {
  model: ModelName;
  enableThinking: boolean;
  webSearchEnabled: boolean;
  cachedPrefixTokens: number;
  restTokens: number;
  isContinuation: boolean;
};

export type TurnBilling = (
  estimate: TurnEstimate,
) => Promise<
  | { type: "open"; hold: TurnHold; maxTokens: number }
  | { type: "refused"; response: Response }
>;

function unfinishedTurnUsage({
  model,
  partial,
}: {
  model: ModelName;
  partial: PartialTurn;
}): { usage: TokenUsage; costCents: number } {
  const usage = {
    ...partial.usage,
    outputTokens: Math.max(
      partial.usage.outputTokens,
      estimateTextTokens(partial.streamedOutput),
    ),
  };
  return {
    usage,
    costCents: partial.usageReported
      ? calculateUsageCostInCredits({ model, usage })
      : 0,
  };
}

async function writeChatContext({
  tx,
  chatId,
  model,
  usage,
}: {
  tx: HoldStore;
  chatId: string;
  model: ModelName;
  usage: TokenUsage;
}): Promise<void> {
  const {
    inputTokens,
    cacheCreationInputTokens,
    cacheReadInputTokens,
    outputTokens,
  } = usage;
  const promptTokens =
    inputTokens + cacheCreationInputTokens + cacheReadInputTokens;
  await tx
    .update(chats)
    .set({
      contextTokens: Math.min(
        promptTokens + outputTokens,
        getModelContextWindow(model),
      ),
      contextInputTokens: promptTokens,
      contextOutputTokens: outputTokens,
      contextCachedInputTokens: cacheReadInputTokens,
      updatedAt: new Date(),
    })
    .where(eq(chats.id, chatId));
}

async function settleUnfinishedTurn({
  context: { db, userId, chatId, model, holdId, hold, holdCents },
  request,
  partial,
}: {
  context: HoldContext;
  request: RunRequest;
  partial: PartialTurn;
}): Promise<number | null> {
  const { usage, costCents } = unfinishedTurnUsage({ model, partial });
  const {
    inputTokens,
    cacheCreationInputTokens,
    cacheReadInputTokens,
    outputTokens,
  } = usage;
  const actualCents = Math.min(holdCents, costCents);
  try {
    await db.transaction(async (tx) => {
      await writeRunRecord({
        tx,
        chatId,
        request,
        ending: { type: "reply", text: partial.text, releasedToolCalls: [] },
        model,
        usage: { inputTokens, outputTokens, costCents: actualCents },
      });
      await settleCredits({ db: tx, userId, hold, actualCents });
      if (actualCents > 0) {
        await tx.insert(usageRecords).values({
          userId,
          inputTokens,
          cacheCreationInputTokens,
          cacheReadInputTokens,
          outputTokens,
          costCents: actualCents,
          model,
        });
      }
    });
    return actualCents;
  } catch (settleError) {
    logger.error(
      {
        userId,
        chatId,
        holdId,
        reserveCents: holdCents,
        actualCents,
        error: errorMessage(settleError),
      },
      "Failed to settle credit reservation; hold kept",
    );
    return null;
  }
}

async function settleFinishedTurn({
  context: { db, userId, chatId, model, hold },
  request,
  ending,
  usage,
  isFinalTurn,
}: {
  context: HoldContext;
  request: RunRequest;
  ending: TurnEnding;
  usage: TokenUsage;
  isFinalTurn: boolean;
}): Promise<number> {
  const {
    inputTokens,
    cacheCreationInputTokens,
    cacheReadInputTokens,
    outputTokens,
  } = usage;
  const costCents = calculateUsageCostInCredits({ model, usage });
  await db.transaction(async (tx) => {
    await writeRunRecord({
      tx,
      chatId,
      request,
      ending,
      model,
      usage: { inputTokens, outputTokens, costCents },
    });

    await settleCredits({ db: tx, userId, hold, actualCents: costCents });

    await tx.insert(usageRecords).values({
      userId,
      inputTokens,
      cacheCreationInputTokens,
      cacheReadInputTokens,
      outputTokens,
      costCents,
      model,
    });

    if (isFinalTurn) await writeChatContext({ tx, chatId, model, usage });
  });
  return costCents;
}

async function returnUnstartedHold({
  context: { db, userId, chatId, holdId, hold, holdCents },
}: {
  context: HoldContext;
}): Promise<number | null> {
  return settleCredits({ db, userId, hold, actualCents: 0 }).then(
    () => 0,
    (settleError: unknown) => {
      logger.error(
        {
          userId,
          chatId,
          holdId,
          reserveCents: holdCents,
          error: errorMessage(settleError),
        },
        "Failed to return the hold of a Turn that never started; hold kept",
      );
      return null;
    },
  );
}

function settle({
  context,
  outcome,
}: {
  context: HoldContext;
  outcome: TurnOutcome;
}): Promise<number | null> {
  switch (outcome.type) {
    case "not_started":
      return returnUnstartedHold({ context });
    case "finished":
      return settleFinishedTurn({ context, ...outcome });
    case "unfinished":
      return settleUnfinishedTurn({ context, ...outcome });
  }
}

export async function takeHold({
  db,
  userId,
  chatId,
  model,
  holdCents,
}: {
  db: HoldDatabase;
  userId: string;
  chatId: string;
  model: ModelName;
  holdCents: number;
}): Promise<TurnHold | null> {
  const hold = await holdCredits({ db, userId, holdCents });
  if (!hold) return null;
  const holdId = crypto.randomUUID();
  logger.info(
    { userId, chatId, holdId, reserveCents: holdCents, ...hold },
    "Credit hold taken",
  );
  const context: HoldContext = {
    db,
    userId,
    chatId,
    model,
    holdId,
    hold,
    holdCents,
  };

  let closed = false;
  return {
    holdCents,
    async close(outcome) {
      if (closed) return null;
      const settleStartedAt = Date.now();
      const actualCents = await settle({ context, outcome });
      if (actualCents === null) return null;
      closed = true;
      logger.info(
        {
          userId,
          chatId,
          holdId,
          actualCents,
          settleMs: Date.now() - settleStartedAt,
        },
        "Credit hold settled",
      );
      if (outcome.type === "finished" && actualCents > holdCents) {
        logger.warn(
          {
            userId,
            chatId,
            model,
            reserveCents: holdCents,
            costCents: actualCents,
            inputTokens: outcome.usage.inputTokens,
          },
          "Turn cost exceeded its Hold (cache miss or input estimate miss)",
        );
      }
      return { chargedCents: actualCents };
    },
  };
}

const BALANCE_HELD_RETRY_AFTER_SECONDS = 5;

type BilledUser = Pick<
  typeof users.$inferSelect,
  "id" | "tier" | "creditsRemaining" | "purchasedCredits"
>;

export function holdBilling({
  db,
  user,
  chatId,
}: {
  db: HoldDatabase;
  user: BilledUser;
  chatId: string;
}): TurnBilling {
  const userId = user.id;
  return async ({
    model,
    enableThinking,
    webSearchEnabled,
    cachedPrefixTokens,
    restTokens,
    isContinuation,
  }) => {
    const balanceCents = totalCredits(user);
    const planFor = (option: { model: ModelName; enableThinking: boolean }) =>
      planHold({
        model: option.model,
        balanceCents,
        cachedPrefixTokens,
        restTokens,
        maxTokens: AGENT_TURN_MAX_TOKENS,
        minTokens: getAgentMinTokens(option.enableThinking),
        webSearchMaxUses: webSearchEnabled ? WEB_SEARCH_MAX_USES : 0,
      });
    const plan = planFor({ model, enableThinking });

    if (!plan.ok) {
      logger.warn(
        {
          userId,
          model,
          balanceCents,
          requiredCents: plan.requiredCents,
        },
        "Insufficient balance for agent chat",
      );
      const { message, details } = describeInsufficientBalance({
        model,
        enableThinking,
        isContinuation,
        tier: user.tier,
        fits: (option) => planFor(option).ok,
      });
      return {
        type: "refused",
        response: NextResponse.json(
          error({ message, code: "INSUFFICIENT_BALANCE", details }),
          { status: 402 },
        ),
      };
    }

    const hold = await takeHold({
      db,
      userId,
      chatId,
      model,
      holdCents: plan.holdCents,
    });
    if (!hold) {
      logger.warn(
        { userId, model, balanceCents, requiredCents: plan.holdCents },
        "Credit reservation lost a race for the balance",
      );
      return {
        type: "refused",
        response: NextResponse.json(
          error({
            message:
              "Some of your balance is held by another request that's still running. Try again in a few seconds.",
            code: "BALANCE_HELD",
            details: { retryAfter: BALANCE_HELD_RETRY_AFTER_SECONDS },
          }),
          {
            status: 409,
            headers: {
              "Retry-After": String(BALANCE_HELD_RETRY_AFTER_SECONDS),
            },
          },
        ),
      };
    }
    return { type: "open", hold, maxTokens: plan.maxTokens };
  };
}

async function recordFreeTurn({
  db,
  chatId,
  model,
  outcome,
}: {
  db: HoldDatabase;
  chatId: string;
  model: ModelName;
  outcome: TurnOutcome;
}): Promise<void> {
  switch (outcome.type) {
    case "not_started":
      return;
    case "finished": {
      const { request, ending, usage, isFinalTurn } = outcome;
      const { inputTokens, outputTokens } = usage;
      const costCents = calculateUsageCostInCredits({ model, usage });
      await db.transaction(async (tx) => {
        await writeRunRecord({
          tx,
          chatId,
          request,
          ending,
          model,
          usage: { inputTokens, outputTokens, costCents },
        });
        if (isFinalTurn) await writeChatContext({ tx, chatId, model, usage });
      });
      return;
    }
    case "unfinished": {
      const { request, partial } = outcome;
      const { usage, costCents } = unfinishedTurnUsage({ model, partial });
      await db.transaction((tx) =>
        writeRunRecord({
          tx,
          chatId,
          request,
          ending: { type: "reply", text: partial.text, releasedToolCalls: [] },
          model,
          usage: {
            inputTokens: usage.inputTokens,
            outputTokens: usage.outputTokens,
            costCents,
          },
        }),
      );
      return;
    }
  }
}

export function freeBilling({
  db,
  chatId,
}: {
  db: HoldDatabase;
  chatId: string;
}): TurnBilling {
  return async ({ model }) => {
    let closed = false;
    const hold: TurnHold = {
      holdCents: 0,
      async close(outcome) {
        if (closed) return null;
        try {
          await recordFreeTurn({ db, chatId, model, outcome });
        } catch (recordError) {
          if (outcome.type === "finished") throw recordError;
          logger.error(
            { chatId, error: errorMessage(recordError) },
            "Failed to write the Run record of a free Turn",
          );
          return null;
        }
        closed = true;
        return { chargedCents: 0 };
      },
    };
    return { type: "open", hold, maxTokens: AGENT_TURN_MAX_TOKENS };
  };
}
