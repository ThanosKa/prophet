import { describe, it, expect, vi, beforeAll } from "vitest";
import type * as schema from "@/lib/db/schema";
import { TIER_CONFIG } from "@/lib/pricing";
import {
  CUSTOMER_ID,
  NOW,
  PERIODS,
  createTables,
  clerkUser,
  deliverClerk,
  deliverStripe,
  emails,
  insertUser,
  invoice,
  purchaseCheckout,
  readRows,
  reset,
  signInSync,
  subscription,
  subscriptionCheckout,
  unhandledStripeEvent,
} from "./credit-events-harness";

const proSubscriber = {
  tier: "pro",
  creditsRemaining: 300,
  purchasedCredits: 1000,
  creditsIncluded: TIER_CONFIG.pro.credits,
  stripeCustomerId: CUSTOMER_ID,
  stripeSubscriptionId: "sub_1",
  stripePriceId: TIER_CONFIG.pro.priceId,
  subscriptionStatus: "active",
  billingPeriodStart: PERIODS.current.start,
  billingPeriodEnd: PERIODS.current.end,
} satisfies Partial<schema.NewUser>;

const stripeStates = {
  "Free, never paid": {
    tier: "free",
    creditsRemaining: 7,
    creditsIncluded: 7,
  },
  "Free with Purchased credits": {
    tier: "free",
    creditsRemaining: 7,
    purchasedCredits: 1000,
    creditsIncluded: 7,
    stripeCustomerId: CUSTOMER_ID,
  },
  "Pro, mid-period": proSubscriber,
  "Pro, renewal due": {
    ...proSubscriber,
    billingPeriodStart: PERIODS.previous.start,
    billingPeriodEnd: PERIODS.previous.end,
  },
  "Pro, incomplete": {
    ...proSubscriber,
    creditsRemaining: 7,
    subscriptionStatus: "incomplete",
  },
  "Pro, past due": {
    ...proSubscriber,
    creditsRemaining: 0,
    subscriptionStatus: "past_due",
  },
  "Pro, overspent": { ...proSubscriber, creditsRemaining: -50 },
  "Former subscriber": {
    tier: "free",
    creditsRemaining: 3,
    purchasedCredits: 1000,
    creditsIncluded: 7,
    stripeCustomerId: CUSTOMER_ID,
  },
} satisfies Record<string, Partial<schema.NewUser>>;

const stripeEvents = {
  "purchase checkout, paid": purchaseCheckout(),
  "purchase checkout, unpaid": purchaseCheckout({ paymentStatus: "unpaid" }),
  "purchase delayed payment succeeded": purchaseCheckout({
    type: "checkout.session.async_payment_succeeded",
  }),
  "purchase delayed payment failed": purchaseCheckout({
    type: "checkout.session.async_payment_failed",
    paymentStatus: "unpaid",
  }),
  "subscription checkout": subscriptionCheckout(),
  "subscription created, active": subscription({
    type: "customer.subscription.created",
  }),
  "subscription created, incomplete": subscription({
    type: "customer.subscription.created",
    status: "incomplete",
  }),
  "subscription created, unknown price": subscription({
    type: "customer.subscription.created",
    priceId: "price_unknown",
  }),
  "another subscription created, Ultra": subscription({
    type: "customer.subscription.created",
    subscriptionId: "sub_2",
    priceId: TIER_CONFIG.ultra.priceId,
  }),
  "subscription updated, active": subscription({
    type: "customer.subscription.updated",
  }),
  "subscription updated, upgrade to Ultra": subscription({
    type: "customer.subscription.updated",
    priceId: TIER_CONFIG.ultra.priceId,
  }),
  "subscription updated, cancel at period end": subscription({
    type: "customer.subscription.updated",
    cancelAtPeriodEnd: true,
  }),
  "subscription updated, past due": subscription({
    type: "customer.subscription.updated",
    status: "past_due",
  }),
  "subscription updated, previous period": subscription({
    type: "customer.subscription.updated",
    period: PERIODS.previous,
  }),
  "subscription deleted": subscription({
    type: "customer.subscription.deleted",
    status: "canceled",
  }),
  "another subscription deleted": subscription({
    type: "customer.subscription.deleted",
    subscriptionId: "sub_other",
    status: "canceled",
  }),
  "renewal invoice paid, current period, subscription in parent": invoice({
    period: PERIODS.current,
  }),
  "renewal invoice paid, previous period, subscription in parent": invoice({
    period: PERIODS.previous,
  }),
  "renewal invoice paid, current period, top-level subscription": invoice({
    period: PERIODS.current,
    subscriptionField: "top-level",
  }),
  "renewal invoice paid, previous period, top-level subscription": invoice({
    period: PERIODS.previous,
    subscriptionField: "top-level",
  }),
  "first invoice paid, top-level subscription": invoice({
    period: PERIODS.current,
    billingReason: "subscription_create",
    subscriptionField: "top-level",
  }),
  "invoice payment failed": invoice({
    type: "invoice.payment_failed",
    period: PERIODS.current,
    subscriptionField: "top-level",
  }),
  "unhandled event": unhandledStripeEvent(),
};

const accountSteps = {
  "Clerk user.created": () => deliverClerk(clerkUser({ type: "user.created" })),
  "Clerk user.updated": () => deliverClerk(clerkUser({ type: "user.updated" })),
  "Clerk user.deleted": () => deliverClerk(clerkUser({ type: "user.deleted" })),
  "sign-in sync": async () => {
    await signInSync();
    return 200;
  },
};

type AccountStep = keyof typeof accountSteps;

const accountSequences: AccountStep[][] = [
  ["Clerk user.created"],
  ["Clerk user.created", "Clerk user.created"],
  ["sign-in sync"],
  ["sign-in sync", "sign-in sync"],
  ["Clerk user.created", "sign-in sync"],
  ["sign-in sync", "Clerk user.created"],
  ["Clerk user.updated"],
  ["Clerk user.created", "Clerk user.updated"],
  ["Clerk user.created", "Clerk user.deleted"],
];

const accountStates = {
  "no user": null,
  "Pro, mid-period": proSubscriber,
} satisfies Record<string, Partial<schema.NewUser> | null>;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await createTables();
});

describe("credit events today (golden)", () => {
  it("records what each Stripe event leaves in users and credit_purchases", async () => {
    const results: Record<string, unknown> = {};
    for (const [stateName, state] of Object.entries(stripeStates)) {
      for (const [eventName, event] of Object.entries(stripeEvents)) {
        await reset();
        await insertUser(state);
        const status = await deliverStripe(event);
        results[`${stateName} + ${eventName}`] = {
          status,
          purchaseEmails: emails.purchase.mock.calls.length,
          ...(await readRows()),
        };
      }
    }
    await expect(`${JSON.stringify(results, null, 2)}\n`).toMatchFileSnapshot(
      "./__golden__/stripe-events.json",
    );
  });

  it("records what Clerk events and sign-in sync leave in users", async () => {
    const results: Record<string, unknown> = {};
    for (const [stateName, state] of Object.entries(accountStates)) {
      for (const sequence of accountSequences) {
        await reset();
        if (state) await insertUser(state);
        const statuses: number[] = [];
        for (const step of sequence) statuses.push(await accountSteps[step]());
        results[`${stateName} + ${sequence.join(", ")}`] = {
          statuses: statuses.join(" "),
          welcomeEmails: emails.welcome.mock.calls.length,
          ...(await readRows()),
        };
      }
    }
    await expect(`${JSON.stringify(results, null, 2)}\n`).toMatchFileSnapshot(
      "./__golden__/account-events.json",
    );
  });

  it("records what Clerk user.created and sign-in sync leave when they race", async () => {
    const results: Record<string, unknown> = {};
    const webhook = () => deliverClerk(clerkUser({ type: "user.created" }));
    const orders = {
      "webhook started first": () => Promise.all([webhook(), signInSync()]),
      "sign-in sync started first": () =>
        Promise.all([signInSync(), webhook()]),
    };
    for (const [orderName, race] of Object.entries(orders)) {
      await reset();
      await race();
      results[orderName] = {
        welcomeEmails: emails.welcome.mock.calls.length,
        ...(await readRows()),
      };
    }
    await expect(`${JSON.stringify(results, null, 2)}\n`).toMatchFileSnapshot(
      "./__golden__/account-race.json",
    );
  });
});
