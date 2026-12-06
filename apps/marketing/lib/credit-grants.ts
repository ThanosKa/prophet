import { and, eq, or, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";
import {
  creditPurchases,
  users,
  type NewUser,
  type User,
} from "@/lib/db/schema";
import { TIER_CONFIG } from "@/lib/pricing";

type GrantStore = Pick<PgDatabase<PgQueryResultHKT>, "insert" | "update">;

const FREE_GRANT = TIER_CONFIG.free.credits;

export type SignUp = Pick<
  NewUser,
  "id" | "email" | "firstName" | "lastName" | "profileImageUrl"
>;

export type SubscriptionCredits =
  | {
      kind: "subscription_started";
      userId: string;
      subscriptionId: string;
      credits: number;
    }
  | {
      kind: "renewed";
      userId: string;
      credits: number;
      period: { start: Date; end: Date };
    };

export type CreditPurchase = {
  checkoutSessionId: string;
  userId: string;
  credits: number;
};

export async function grantFreeCredits(
  signUp: SignUp,
): Promise<User | undefined> {
  const [created] = await db
    .insert(users)
    .values({
      ...signUp,
      tier: "free",
      creditsRemaining: FREE_GRANT,
      creditsIncluded: FREE_GRANT,
    })
    .onConflictDoNothing()
    .returning();
  return created;
}

export async function setSubscriptionCredits({
  store,
  grant,
}: {
  store: GrantStore;
  grant: SubscriptionCredits;
}): Promise<boolean> {
  switch (grant.kind) {
    case "subscription_started": {
      const started = await store
        .update(users)
        .set({ creditsRemaining: grant.credits, updatedAt: new Date() })
        .where(
          and(
            eq(users.id, grant.userId),
            or(
              sql`${users.stripeSubscriptionId} is distinct from ${grant.subscriptionId}`,
              eq(users.subscriptionStatus, "incomplete"),
            ),
          ),
        )
        .returning({ id: users.id });
      return started.length > 0;
    }
    case "renewed": {
      const renewed = await store
        .update(users)
        .set({
          creditsRemaining: grant.credits,
          billingPeriodStart: grant.period.start,
          billingPeriodEnd: grant.period.end,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(users.id, grant.userId),
            sql`${users.billingPeriodEnd} is distinct from ${grant.period.end}`,
          ),
        )
        .returning({ id: users.id });
      return renewed.length > 0;
    }
    default: {
      const _exhaustive: never = grant;
      return _exhaustive;
    }
  }
}

export async function addPurchasedCredits({
  store,
  purchase,
}: {
  store: GrantStore;
  purchase: CreditPurchase;
}): Promise<boolean> {
  const recorded = await store
    .insert(creditPurchases)
    .values({
      stripeCheckoutSessionId: purchase.checkoutSessionId,
      userId: purchase.userId,
      credits: purchase.credits,
    })
    .onConflictDoNothing()
    .returning({ id: creditPurchases.stripeCheckoutSessionId });
  if (recorded.length === 0) return false;

  await store
    .update(users)
    .set({
      purchasedCredits: sql`${users.purchasedCredits} + ${purchase.credits}`,
      updatedAt: new Date(),
    })
    .where(eq(users.id, purchase.userId));
  return true;
}

export async function endSubscriptionCredits({
  store,
  userId,
  subscriptionId,
}: {
  store: GrantStore;
  userId: string;
  subscriptionId: string;
}): Promise<boolean> {
  const ended = await store
    .update(users)
    .set({
      creditsRemaining: sql`least(${users.creditsRemaining}, ${FREE_GRANT})`,
      updatedAt: new Date(),
    })
    .where(
      and(eq(users.id, userId), eq(users.stripeSubscriptionId, subscriptionId)),
    )
    .returning({ id: users.id });
  return ended.length > 0;
}
