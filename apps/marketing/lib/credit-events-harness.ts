import { vi } from "vitest";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { asc, sql } from "drizzle-orm";
import { Webhook } from "svix";
import * as schema from "@/lib/db/schema";
import { TIER_CONFIG } from "@/lib/pricing";

const STRIPE_SECRET = "whsec_credit_events_harness";
const CLERK_SECRET = `whsec_${Buffer.from("credit-events-harness-secret-key").toString("base64")}`;

export const NOW = new Date("2026-06-15T12:00:00.000Z");
export const SEED_TIME = new Date("2026-01-01T00:00:00.000Z");
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const PERIODS = {
  previous: {
    start: new Date(NOW.getTime() - 31 * DAY_MS - HOUR_MS),
    end: new Date(NOW.getTime() - HOUR_MS),
  },
  current: {
    start: new Date(NOW.getTime() - HOUR_MS),
    end: new Date(NOW.getTime() + 30 * DAY_MS - HOUR_MS),
  },
} as const;

export type Period = { start: Date; end: Date };

export const USER_ID = "user_credit_events";
export const CUSTOMER_ID = "cus_credit_events";

const mocks = vi.hoisted(() => ({
  requestHeaders: new Headers(),
  authUserId: "user_credit_events",
  sendPurchaseEmail: vi.fn(() => Promise.resolve()),
  sendWelcomeEmail: vi.fn(() => Promise.resolve()),
  invalidateUserTierCache: vi.fn(() => Promise.resolve()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/db", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const dbSchema = await import("@/lib/db/schema");
  return { db: drizzle(new PGlite(), { schema: dbSchema }) };
});
vi.mock("@/lib/stripe", async () => {
  const { default: Stripe } = await import("stripe");
  return { stripe: new Stripe("sk_test_credit_events_harness") };
});
vi.mock("next/headers", () => ({ headers: () => mocks.requestHeaders }));
vi.mock("@/lib/email", () => ({
  sendPurchaseEmail: mocks.sendPurchaseEmail,
  sendWelcomeEmail: mocks.sendWelcomeEmail,
}));
vi.mock("@/lib/cache", () => ({
  invalidateUserTierCache: mocks.invalidateUserTierCache,
}));
vi.mock("@/lib/logger", () => ({ logger: mocks.logger }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: () => Promise.resolve({ userId: mocks.authUserId }),
  clerkClient: () =>
    Promise.resolve({
      users: {
        getUser: (id: string) =>
          Promise.resolve({
            emailAddresses: [{ emailAddress: `${id}@example.com` }],
            firstName: "Ada",
            lastName: "Lovelace",
            imageUrl: `https://example.com/${id}.png`,
          }),
      },
    }),
}));

const { db } = await import("@/lib/db");
const { stripe } = await import("@/lib/stripe");
const stripeWebhook = await import("@/app/api/stripe/webhook/route");
const clerkWebhook = await import("@/app/api/webhooks/clerk/route");
const { ensureDbUser } = await import("@/lib/db/user");

export { db };
export const emails = {
  purchase: mocks.sendPurchaseEmail,
  welcome: mocks.sendWelcomeEmail,
};

export async function createTables(): Promise<void> {
  const statements = await generateMigration(
    generateDrizzleJson({}),
    generateDrizzleJson(schema),
  );
  for (const statement of statements) {
    await db.execute(sql.raw(statement));
  }
}

export async function reset(): Promise<void> {
  vi.clearAllMocks();
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", STRIPE_SECRET);
  vi.stubEnv("CLERK_WEBHOOK_SECRET", CLERK_SECRET);
  await db.delete(schema.creditPurchases);
  await db.delete(schema.users);
}

export async function insertUser(
  values: Partial<schema.NewUser>,
): Promise<void> {
  await db.insert(schema.users).values({
    id: USER_ID,
    email: `${USER_ID}@example.com`,
    createdAt: SEED_TIME,
    updatedAt: SEED_TIME,
    ...values,
  });
}

export async function spendSubscriptionCredits(
  creditsRemaining: number,
): Promise<void> {
  await db.update(schema.users).set({ creditsRemaining });
}

let deliveries = 0;

export async function deliverStripe(event: StripeEvent): Promise<number> {
  const payload = JSON.stringify(event);
  const signature = await stripe.webhooks.generateTestHeaderStringAsync({
    payload,
    secret: STRIPE_SECRET,
  });
  mocks.requestHeaders = new Headers({ "stripe-signature": signature });
  const response = await stripeWebhook.POST(
    new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: payload,
    }),
  );
  return response.status;
}

export async function deliverClerk(event: ClerkEvent): Promise<number> {
  const payload = JSON.stringify(event);
  deliveries += 1;
  const messageId = `msg_${deliveries}`;
  const signature = new Webhook(CLERK_SECRET).sign(
    messageId,
    new Date(),
    payload,
  );
  mocks.requestHeaders = new Headers({
    "svix-id": messageId,
    "svix-timestamp": String(Math.floor(Date.now() / 1000)),
    "svix-signature": signature,
  });
  const response = await clerkWebhook.POST(
    new Request("http://localhost/api/webhooks/clerk", {
      method: "POST",
      body: payload,
    }),
  );
  return response.status;
}

export async function signInSync(userId: string = USER_ID) {
  mocks.authUserId = userId;
  return ensureDbUser();
}

function iso(date: Date | null): string | null {
  if (date === null) return null;
  if (date.getTime() === NOW.getTime()) return "<now>";
  if (date.getTime() === SEED_TIME.getTime()) return "<seed>";
  return date.toISOString();
}

function stamp(date: Date): string {
  if (date.getTime() === NOW.getTime()) return "<now>";
  if (date.getTime() === SEED_TIME.getTime()) return "<seed>";
  return "<database now>";
}

export async function readRows() {
  const userRows = await db
    .select()
    .from(schema.users)
    .orderBy(asc(schema.users.id));
  const purchaseRows = await db
    .select()
    .from(schema.creditPurchases)
    .orderBy(asc(schema.creditPurchases.stripeCheckoutSessionId));
  return {
    users: userRows.map(({ createdAt: _createdAt, ...user }) => ({
      ...user,
      billingPeriodStart: iso(user.billingPeriodStart),
      billingPeriodEnd: iso(user.billingPeriodEnd),
      updatedAt: stamp(user.updatedAt),
    })),
    creditPurchases: purchaseRows.map(
      ({ createdAt: _createdAt, ...purchase }) => purchase,
    ),
  };
}

export async function balances() {
  const [user] = await db.select().from(schema.users);
  if (!user) return null;
  return {
    subscriptionCredits: user.creditsRemaining,
    purchasedCredits: user.purchasedCredits,
  };
}

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

type StripeEvent = {
  id: string;
  object: "event";
  type: string;
  data: { object: Record<string, unknown> };
};

function stripeEvent({
  type,
  object,
}: {
  type: string;
  object: Record<string, unknown>;
}): StripeEvent {
  return {
    id: `evt_${type}_${String(object.id)}`,
    object: "event",
    type,
    data: { object },
  };
}

export function purchaseCheckout({
  sessionId = "cs_purchase_1",
  type = "checkout.session.completed",
  paymentStatus = "paid",
  userId = USER_ID,
}: {
  sessionId?: string;
  type?:
    | "checkout.session.completed"
    | "checkout.session.async_payment_succeeded"
    | "checkout.session.async_payment_failed";
  paymentStatus?: "paid" | "unpaid" | "no_payment_required";
  userId?: string;
} = {}): StripeEvent {
  return stripeEvent({
    type: type,
    object: {
      id: sessionId,
      object: "checkout.session",
      mode: "payment",
      customer: CUSTOMER_ID,
      payment_status: paymentStatus,
      metadata: { userId, type: "extra_credits", credits: "1000" },
    },
  });
}

export function subscriptionCheckout({
  sessionId = "cs_subscription_1",
  tier = "pro",
}: { sessionId?: string; tier?: "pro" | "premium" | "ultra" } = {}) {
  return stripeEvent({
    type: "checkout.session.completed",
    object: {
      id: sessionId,
      object: "checkout.session",
      mode: "subscription",
      customer: CUSTOMER_ID,
      payment_status: "paid",
      subscription: "sub_1",
      metadata: { userId: USER_ID, tier },
    },
  });
}

export function subscription({
  type,
  subscriptionId = "sub_1",
  priceId = TIER_CONFIG.pro.priceId,
  status = "active",
  cancelAtPeriodEnd = false,
  period = PERIODS.current,
}: {
  type:
    | "customer.subscription.created"
    | "customer.subscription.updated"
    | "customer.subscription.deleted";
  subscriptionId?: string;
  priceId?: string;
  status?: string;
  cancelAtPeriodEnd?: boolean;
  period?: Period;
}): StripeEvent {
  const event = stripeEvent({
    type: type,
    object: {
      id: subscriptionId,
      object: "subscription",
      customer: CUSTOMER_ID,
      status,
      cancel_at_period_end: cancelAtPeriodEnd,
      items: {
        object: "list",
        data: [
          {
            id: `si_${subscriptionId}`,
            object: "subscription_item",
            price: { id: priceId, object: "price" },
            current_period_start: seconds(period.start),
            current_period_end: seconds(period.end),
          },
        ],
      },
    },
  });
  return {
    ...event,
    id: `${event.id}_${status}_${priceId}_${String(cancelAtPeriodEnd)}_${seconds(period.end)}`,
  };
}

export function invoice({
  type = "invoice.payment_succeeded",
  billingReason = "subscription_cycle",
  period,
  subscriptionField = "parent",
  invoiceId = "in_1",
}: {
  type?: "invoice.payment_succeeded" | "invoice.payment_failed";
  billingReason?: "subscription_cycle" | "subscription_create";
  period: Period;
  subscriptionField?: "parent" | "top-level";
  invoiceId?: string;
}): StripeEvent {
  const subscriptionRef =
    subscriptionField === "parent"
      ? {
          parent: {
            type: "subscription_details",
            subscription_details: { subscription: "sub_1", metadata: {} },
          },
        }
      : { subscription: "sub_1" };
  return stripeEvent({
    type: type,
    object: {
      id: invoiceId,
      object: "invoice",
      customer: CUSTOMER_ID,
      billing_reason: billingReason,
      period_start: seconds(period.start),
      period_end: seconds(period.end),
      ...subscriptionRef,
    },
  });
}

export function unhandledStripeEvent(): StripeEvent {
  return stripeEvent({
    type: "customer.created",
    object: {
      id: CUSTOMER_ID,
      object: "customer",
    },
  });
}

type ClerkEvent = { type: string; data: Record<string, unknown> };

export function clerkUser({
  type,
  userId = USER_ID,
}: {
  type: "user.created" | "user.updated" | "user.deleted";
  userId?: string;
}): ClerkEvent {
  if (type === "user.deleted") {
    return { type, data: { id: userId, deleted: true } };
  }
  return {
    type,
    data: {
      id: userId,
      email_addresses: [{ email_address: `${userId}@example.com` }],
      first_name: "Ada",
      last_name: "Lovelace",
    },
  };
}
