import type {
  MessageParam,
  ToolUnion,
} from "@anthropic-ai/sdk/resources/messages";
import { and, eq, gte, sql } from "drizzle-orm";
import type {
  AnyPgColumn,
  PgDatabase,
  PgQueryResultHKT,
} from "drizzle-orm/pg-core";
import { users } from "@/lib/db/schema";
import { calculateUsageCostInCredits, type ModelName } from "@/lib/pricing";

type CreditStore = Pick<PgDatabase<PgQueryResultHKT>, "update">;
type CreditReserveStore = Pick<
  PgDatabase<PgQueryResultHKT>,
  "$with" | "with" | "select"
>;

const ASCII_BYTES_PER_TOKEN = 2;
const TOKENS_PER_NON_ASCII_CHAR = 2;
const REQUEST_OVERHEAD_TOKENS = 500;
const IMAGE_TOKEN_ALLOWANCE = 4800;

function isImageBlock(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    value.type === "image"
  );
}

export function estimateTextTokens(text: string): number {
  let asciiChars = 0;
  let nonAsciiChars = 0;
  for (const char of text) {
    if (char.charCodeAt(0) < 0x80) asciiChars++;
    else nonAsciiChars++;
  }
  return Math.ceil(
    asciiChars / ASCII_BYTES_PER_TOKEN +
      nonAsciiChars * TOKENS_PER_NON_ASCII_CHAR,
  );
}

export function estimateInputTokens({
  system,
  tools,
  messages,
}: {
  system: string;
  tools: ToolUnion[];
  messages: MessageParam[];
}): number {
  let images = 0;
  const serialized = JSON.stringify(
    { system, tools, messages },
    (_key, value: unknown) => {
      if (!isImageBlock(value)) return value;
      images += 1;
      return undefined;
    },
  );

  return (
    estimateTextTokens(serialized) +
    images * IMAGE_TOKEN_ALLOWANCE +
    REQUEST_OVERHEAD_TOKENS
  );
}

export type CreditReservationPlan =
  | { ok: true; reserveCents: number; maxTokens: number }
  | { ok: false; reason: "INSUFFICIENT_BALANCE"; requiredCents: number };

export function planCreditReservation({
  model,
  balanceCents,
  cachedPrefixTokens,
  restTokens,
  maxTokens,
  minTokens,
  webSearchMaxUses,
}: {
  model: ModelName;
  balanceCents: number;
  cachedPrefixTokens: number;
  restTokens: number;
  maxTokens: number;
  minTokens: number;
  webSearchMaxUses: number;
}): CreditReservationPlan {
  const costWith = (outputTokens: number) =>
    calculateUsageCostInCredits({
      model,
      usage: {
        inputTokens: 0,
        cacheCreationInputTokens: restTokens,
        cacheReadInputTokens: cachedPrefixTokens,
        outputTokens,
        webSearchRequests: webSearchMaxUses,
      },
    });

  const floorCents = costWith(minTokens);
  if (floorCents > balanceCents) {
    return {
      ok: false,
      reason: "INSUFFICIENT_BALANCE",
      requiredCents: floorCents,
    };
  }

  const fullCents = costWith(maxTokens);
  if (fullCents <= balanceCents) {
    return { ok: true, reserveCents: fullCents, maxTokens };
  }

  let affordable = minTokens;
  let unaffordable = maxTokens;
  while (unaffordable - affordable > 1) {
    const mid = Math.floor((affordable + unaffordable) / 2);
    if (costWith(mid) <= balanceCents) affordable = mid;
    else unaffordable = mid;
  }

  return {
    ok: true,
    reserveCents: costWith(affordable),
    maxTokens: affordable,
  };
}

export type CreditHold = { subscriptionCents: number; purchasedCents: number };

export async function reserveCredits({
  db,
  userId,
  reserveCents,
}: {
  db: CreditReserveStore;
  userId: string;
  reserveCents: number;
}): Promise<CreditHold | null> {
  const before = db
    .$with("balance_before_hold")
    .as(
      db
        .select({ subscription: users.creditsRemaining })
        .from(users)
        .where(eq(users.id, userId))
        .for("update"),
    );
  const fromSubscription = (subscription: AnyPgColumn) =>
    sql`LEAST(GREATEST(${subscription}, 0), ${reserveCents}::integer)`;

  const [row] = await db
    .with(before)
    .update(users)
    .set({
      creditsRemaining: sql`${users.creditsRemaining} - ${fromSubscription(users.creditsRemaining)}`,
      purchasedCredits: sql`${users.purchasedCredits} - (${reserveCents}::integer - ${fromSubscription(users.creditsRemaining)})`,
      updatedAt: new Date(),
    })
    .from(before)
    .where(
      and(
        eq(users.id, userId),
        gte(
          sql`${users.creditsRemaining} + ${users.purchasedCredits}`,
          reserveCents,
        ),
        gte(
          users.purchasedCredits,
          sql`${reserveCents}::integer - ${fromSubscription(users.creditsRemaining)}`,
        ),
      ),
    )
    .returning({
      subscriptionCents: fromSubscription(before.subscription).mapWith(Number),
    });

  if (!row) return null;
  return {
    subscriptionCents: row.subscriptionCents,
    purchasedCents: reserveCents - row.subscriptionCents,
  };
}

export async function settleCredits({
  db,
  userId,
  hold,
  actualCents,
}: {
  db: CreditStore;
  userId: string;
  hold: CreditHold;
  actualCents: number;
}): Promise<void> {
  const unusedCents =
    hold.subscriptionCents + hold.purchasedCents - actualCents;
  const refundToPurchased = Math.min(
    Math.max(unusedCents, 0),
    hold.purchasedCents,
  );
  const refundToSubscription = Math.max(unusedCents, 0) - refundToPurchased;
  const overageCents = Math.max(-unusedCents, 0);

  const overageFromSubscription = sql`LEAST(GREATEST(${users.creditsRemaining}, 0), ${overageCents}::integer)`;
  const overageFromPurchased = sql`LEAST(${users.purchasedCredits}, ${overageCents}::integer - ${overageFromSubscription})`;

  await db
    .update(users)
    .set({
      creditsRemaining: sql`${users.creditsRemaining} + ${refundToSubscription}::integer - (${overageCents}::integer - ${overageFromPurchased})`,
      purchasedCredits: sql`${users.purchasedCredits} + ${refundToPurchased}::integer - ${overageFromPurchased}`,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}
