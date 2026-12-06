import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import type * as schema from "@/lib/db/schema";
import { TIER_CONFIG } from "@/lib/pricing";
import {
  CUSTOMER_ID,
  NOW,
  PERIODS,
  balances,
  clerkUser,
  createTables,
  deliverClerk,
  deliverStripe,
  insertUser,
  invoice,
  purchaseCheckout,
  reset,
  signInSync,
  spendSubscriptionCredits,
  subscription,
  subscriptionCheckout,
} from "./credit-events-harness";

type Balances = { subscriptionCredits: number; purchasedCredits: number };
type StripeEvent = Parameters<typeof deliverStripe>[0];

const FREE = TIER_CONFIG.free.credits;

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

const proRenewalDue = {
  ...proSubscriber,
  billingPeriodStart: PERIODS.previous.start,
  billingPeriodEnd: PERIODS.previous.end,
} satisfies Partial<schema.NewUser>;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await createTables();
});

beforeEach(reset);

const signUpSteps = {
  webhook: () => deliverClerk(clerkUser({ type: "user.created" })),
  "sign-in sync": () => signInSync(),
};

describe("the Free grant happens once", () => {
  it.each([
    ["webhook", "sign-in sync"],
    ["sign-in sync", "webhook"],
  ] as const)("when the %s fires before the %s", async (first, second) => {
    await signUpSteps[first]();
    await signUpSteps[second]();

    expect(await balances()).toEqual({
      subscriptionCredits: FREE,
      purchasedCredits: 0,
    });
  });

  it.each([
    ["webhook", "sign-in sync"],
    ["sign-in sync", "webhook"],
  ] as const)("when the %s and the %s race", async (first, second) => {
    await Promise.all([signUpSteps[first](), signUpSteps[second]()]);

    expect(await balances()).toEqual({
      subscriptionCredits: FREE,
      purchasedCredits: 0,
    });
  });

  it("and is not given again after the user spent it", async () => {
    await signUpSteps.webhook();
    await spendSubscriptionCredits(2);

    await signUpSteps["sign-in sync"]();
    await signUpSteps.webhook();

    expect(await balances()).toEqual({
      subscriptionCredits: 2,
      purchasedCredits: 0,
    });
  });
});

describe("Subscription credits", () => {
  it("are replaced at a renewal", async () => {
    await insertUser({ ...proRenewalDue, creditsRemaining: -25 });

    await deliverStripe(
      subscription({ type: "customer.subscription.updated" }),
    );
    await deliverStripe(
      invoice({ period: PERIODS.previous, subscriptionField: "top-level" }),
    );

    expect(await balances()).toEqual({
      subscriptionCredits: TIER_CONFIG.pro.credits,
      purchasedCredits: 1000,
    });
  });

  it.fails("are replaced at a renewal whose invoice names its subscription under parent, as Stripe API 2025-03-31.basil and later send it [pre-existing: the renewal invoice is ignored, so a subscriber's Subscription credits never refill]", async () => {
    await insertUser({ ...proRenewalDue, creditsRemaining: 40 });

    await deliverStripe(
      subscription({ type: "customer.subscription.updated" }),
    );
    await deliverStripe(invoice({ period: PERIODS.previous }));

    expect(await balances()).toEqual({
      subscriptionCredits: TIER_CONFIG.pro.credits,
      purchasedCredits: 1000,
    });
  });

  it("end only when the deleted subscription is the user's current one", async () => {
    await insertUser({
      ...proSubscriber,
      tier: "ultra",
      creditsRemaining: 5000,
      stripeSubscriptionId: "sub_2",
      stripePriceId: TIER_CONFIG.ultra.priceId,
    });

    await deliverStripe(
      subscription({
        type: "customer.subscription.deleted",
        subscriptionId: "sub_1",
        status: "canceled",
      }),
    );

    expect(await balances()).toEqual({
      subscriptionCredits: 5000,
      purchasedCredits: 1000,
    });
  });

  it("lapse to the Free grant at a cancel, and Purchased credits stay", async () => {
    await insertUser(proSubscriber);

    await deliverStripe(
      subscription({
        type: "customer.subscription.deleted",
        status: "canceled",
      }),
    );

    expect(await balances()).toEqual({
      subscriptionCredits: FREE,
      purchasedCredits: 1000,
    });
  });
});

describe("Purchased credits never expire", () => {
  it("through a subscription, a renewal, an upgrade and a cancel", async () => {
    await insertUser({
      tier: "free",
      creditsRemaining: FREE,
      creditsIncluded: FREE,
      stripeCustomerId: CUSTOMER_ID,
    });
    const lifecycle: StripeEvent[] = [
      purchaseCheckout(),
      subscription({
        type: "customer.subscription.created",
        period: PERIODS.previous,
      }),
      subscription({ type: "customer.subscription.updated" }),
      invoice({ period: PERIODS.previous, subscriptionField: "top-level" }),
      subscription({
        type: "customer.subscription.updated",
        priceId: TIER_CONFIG.ultra.priceId,
      }),
      subscription({
        type: "customer.subscription.deleted",
        priceId: TIER_CONFIG.ultra.priceId,
        status: "canceled",
      }),
    ];

    const purchased: number[] = [];
    for (const event of lifecycle) {
      await deliverStripe(event);
      purchased.push((await balances())?.purchasedCredits ?? -1);
    }

    expect(purchased).toEqual([1000, 1000, 1000, 1000, 1000, 1000]);
  });
});

type Scenario = {
  start: Partial<schema.NewUser>;
  events: Record<string, StripeEvent>;
  expected: Balances;
};

const scenarios: Record<string, Scenario> = {
  "first subscription through Checkout": {
    start: { tier: "free", creditsRemaining: FREE, creditsIncluded: FREE },
    events: {
      "checkout completed": subscriptionCheckout(),
      "subscription created": subscription({
        type: "customer.subscription.created",
      }),
      "first invoice paid": invoice({
        period: PERIODS.current,
        billingReason: "subscription_create",
      }),
    },
    expected: {
      subscriptionCredits: TIER_CONFIG.pro.credits,
      purchasedCredits: 0,
    },
  },
  "first payment completes later": {
    start: {
      tier: "free",
      creditsRemaining: FREE,
      purchasedCredits: 1000,
      creditsIncluded: FREE,
      stripeCustomerId: CUSTOMER_ID,
    },
    events: {
      "subscription created, incomplete": subscription({
        type: "customer.subscription.created",
        status: "incomplete",
      }),
      "subscription updated, active": subscription({
        type: "customer.subscription.updated",
      }),
    },
    expected: {
      subscriptionCredits: TIER_CONFIG.pro.credits,
      purchasedCredits: 1000,
    },
  },
  "renewal, invoice with top-level subscription": {
    start: proRenewalDue,
    events: {
      "subscription updated to the new period": subscription({
        type: "customer.subscription.updated",
      }),
      "renewal invoice paid": invoice({
        period: PERIODS.previous,
        subscriptionField: "top-level",
      }),
    },
    expected: {
      subscriptionCredits: TIER_CONFIG.pro.credits,
      purchasedCredits: 1000,
    },
  },
  "renewal, invoice with subscription under parent": {
    start: proRenewalDue,
    events: {
      "subscription updated to the new period": subscription({
        type: "customer.subscription.updated",
      }),
      "renewal invoice paid": invoice({ period: PERIODS.previous }),
    },
    expected: {
      subscriptionCredits: TIER_CONFIG.pro.credits,
      purchasedCredits: 1000,
    },
  },
  "upgrade mid-period": {
    start: proSubscriber,
    events: {
      "subscription updated to Ultra": subscription({
        type: "customer.subscription.updated",
        priceId: TIER_CONFIG.ultra.priceId,
      }),
    },
    expected: { subscriptionCredits: 300, purchasedCredits: 1000 },
  },
  "cancel at period end": {
    start: proSubscriber,
    events: {
      "cancel scheduled": subscription({
        type: "customer.subscription.updated",
        cancelAtPeriodEnd: true,
      }),
      "subscription deleted": subscription({
        type: "customer.subscription.deleted",
        status: "canceled",
        cancelAtPeriodEnd: true,
      }),
    },
    expected: { subscriptionCredits: FREE, purchasedCredits: 1000 },
  },
  "subscribe again after a cancel": {
    start: proSubscriber,
    events: {
      "old subscription deleted": subscription({
        type: "customer.subscription.deleted",
        status: "canceled",
      }),
      "new subscription created": subscription({
        type: "customer.subscription.created",
        subscriptionId: "sub_2",
        priceId: TIER_CONFIG.ultra.priceId,
      }),
    },
    expected: {
      subscriptionCredits: TIER_CONFIG.ultra.credits,
      purchasedCredits: 1000,
    },
  },
  "extra credits with a delayed payment": {
    start: {
      tier: "free",
      creditsRemaining: FREE,
      purchasedCredits: 1000,
      creditsIncluded: FREE,
      stripeCustomerId: CUSTOMER_ID,
    },
    events: {
      "checkout completed, unpaid": purchaseCheckout({
        paymentStatus: "unpaid",
      }),
      "delayed payment succeeded": purchaseCheckout({
        type: "checkout.session.async_payment_succeeded",
      }),
    },
    expected: { subscriptionCredits: FREE, purchasedCredits: 2000 },
  },
};

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map(
      (rest) => [item, ...rest],
    ),
  );
}

function deliveries(events: Record<string, StripeEvent>) {
  const names = Object.keys(events);
  const orders = permutations(names).map((order) => ({
    label: order.join(" → "),
    order,
  }));
  return [
    ...orders,
    {
      label: `each twice: ${names.map((name) => `${name} ×2`).join(" → ")}`,
      order: names.flatMap((name) => [name, name]),
    },
    {
      label: `all, then all again: ${names.join(" → ")} → ${names.join(" → ")}`,
      order: [...names, ...names],
    },
  ];
}

const knownBroken: Record<string, string> = {
  "first subscription through Checkout / subscription created → checkout completed → first invoice paid":
    "a new subscriber whose subscription.created arrives before checkout.session.completed is not found by Stripe customer id, so they pay and stay on the Free grant",
  "first subscription through Checkout / subscription created → first invoice paid → checkout completed":
    "a new subscriber whose subscription.created arrives before checkout.session.completed is not found by Stripe customer id, so they pay and stay on the Free grant",
  "first subscription through Checkout / first invoice paid → subscription created → checkout completed":
    "a new subscriber whose subscription.created arrives before checkout.session.completed is not found by Stripe customer id, so they pay and stay on the Free grant",
  "renewal, invoice with top-level subscription / renewal invoice paid → subscription updated to the new period":
    "when the renewal invoice arrives before subscription.updated, its period end equals the stored one, so the renewal is taken as already done and Subscription credits do not refill",
  "renewal, invoice with subscription under parent / subscription updated to the new period → renewal invoice paid":
    "the renewal invoice is ignored, so Subscription credits never refill",
  "renewal, invoice with subscription under parent / renewal invoice paid → subscription updated to the new period":
    "the renewal invoice is ignored, so Subscription credits never refill",
  "renewal, invoice with subscription under parent / each twice: subscription updated to the new period ×2 → renewal invoice paid ×2":
    "the renewal invoice is ignored, so Subscription credits never refill",
  "renewal, invoice with subscription under parent / all, then all again: subscription updated to the new period → renewal invoice paid → subscription updated to the new period → renewal invoice paid":
    "the renewal invoice is ignored, so Subscription credits never refill",
  "cancel at period end / subscription deleted → cancel scheduled":
    "a cancel-scheduled subscription.updated that arrives after the deletion counts as a new subscription: Pro comes back with fresh Subscription credits",
};

describe("Stripe events replayed or out of order leave the balances of one in-order delivery", () => {
  for (const [scenarioName, scenario] of Object.entries(scenarios)) {
    describe(scenarioName, () => {
      for (const { label, order } of deliveries(scenario.events)) {
        const broken = knownBroken[`${scenarioName} / ${label}`];
        const test = broken ? it.fails : it;
        test(
          broken ? `${label} [pre-existing: ${broken}]` : label,
          async () => {
            await insertUser(scenario.start);

            for (const name of order) {
              const event = scenario.events[name];
              if (!event) throw new Error(`no event named ${name}`);
              await deliverStripe(event);
            }

            expect(await balances()).toEqual(scenario.expected);
          },
        );
      }
    });
  }

  it.fails("a subscription.created redelivered after the cancel grants nothing [pre-existing: the late redelivery counts as a new subscription and brings Pro back with fresh Subscription credits]", async () => {
    await insertUser(proSubscriber);
    const created = subscription({ type: "customer.subscription.created" });

    await deliverStripe(
      subscription({
        type: "customer.subscription.deleted",
        status: "canceled",
      }),
    );
    await deliverStripe(created);

    expect(await balances()).toEqual({
      subscriptionCredits: FREE,
      purchasedCredits: 1000,
    });
  });
});
