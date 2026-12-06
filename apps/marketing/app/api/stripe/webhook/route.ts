import { NextResponse } from "next/server";
import { headers } from "next/headers";
import Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { subscriptionStatusEnum, users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "@/lib/logger";
import { TIER_CONFIG } from "@/lib/pricing";
import { invalidateUserTierCache } from "@/lib/cache";
import { sendPurchaseEmail } from "@/lib/email";
import {
  addPurchasedCredits,
  endSubscriptionCredits,
  setSubscriptionCredits,
} from "@/lib/credit-grants";

type SubscriptionStatus = (typeof subscriptionStatusEnum.enumValues)[number];

function isSubscriptionStatus(value: string): value is SubscriptionStatus {
  return subscriptionStatusEnum.enumValues.some((status) => status === value);
}

function stripeId(value: string | { id: string } | null): string | null {
  if (value === null) return null;
  return typeof value === "string" ? value : value.id;
}

function hasSubscription(invoice: Stripe.Invoice): boolean {
  if (invoice.parent?.subscription_details?.subscription) return true;
  return "subscription" in invoice && Boolean(invoice.subscription);
}

export async function POST(request: Request) {
  const body = await request.text();
  const headersList = await headers();
  const signature = headersList.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "No signature" }, { status: 400 });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    logger.error("STRIPE_WEBHOOK_SECRET not set");
    return NextResponse.json(
      { error: "Webhook secret not configured" },
      { status: 500 },
    );
  }

  let event: Stripe.Event;

  try {
    // oxlint-disable-next-line local/no-comments -- Stripe sync verifier needs sync crypto, Workers WebCrypto is async
    // The sync version throws on Workers, whose WebCrypto is async, so every event would get a 400. https://github.com/stripe/stripe-node#webhook-signing
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      webhookSecret,
    );
  } catch (error) {
    logger.error({ error }, "Webhook signature verification failed");
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      await handleCheckoutCompleted(event.data.object);
    } else if (event.type === "checkout.session.async_payment_failed") {
      const session = event.data.object;
      logger.warn(
        { userId: session.metadata?.userId, sessionId: session.id },
        "Checkout delayed payment failed",
      );
    } else if (
      event.type === "customer.subscription.created" ||
      event.type === "customer.subscription.updated"
    ) {
      await handleSubscriptionChange(event.data.object);
    } else if (event.type === "customer.subscription.deleted") {
      await handleSubscriptionDeleted(event.data.object);
    } else if (event.type === "invoice.payment_succeeded") {
      await handlePaymentSucceeded(event.data.object);
    } else if (event.type === "invoice.payment_failed") {
      await handlePaymentFailed(event.data.object);
    } else {
      logger.info({ type: event.type }, "Unhandled webhook event");
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    logger.error({ error, eventType: event.type }, "Webhook handler failed");
    return NextResponse.json(
      { error: "Webhook handler failed" },
      { status: 500 },
    );
  }
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const userId = session.metadata?.userId;
  const customerId = stripeId(session.customer);

  if (!userId) {
    logger.error(
      { sessionId: session.id },
      "Missing userId in checkout session",
    );
    return;
  }

  if (session.mode === "payment") {
    const type = session.metadata?.type;
    const creditsToAdd = parseInt(session.metadata?.credits || "0", 10);

    if (type === "extra_credits" && creditsToAdd > 0) {
      if (session.payment_status !== "paid") {
        logger.info(
          {
            userId,
            sessionId: session.id,
            paymentStatus: session.payment_status,
          },
          "Extra credits not added: checkout session is not paid",
        );
        return;
      }

      const isFirstDelivery = await db.transaction(async (tx) => {
        const added = await addPurchasedCredits({
          store: tx,
          purchase: {
            checkoutSessionId: session.id,
            userId,
            credits: creditsToAdd,
          },
        });
        if (added) {
          await tx
            .update(users)
            .set({ stripeCustomerId: customerId, updatedAt: new Date() })
            .where(eq(users.id, userId));
        }
        return added;
      });

      if (!isFirstDelivery) {
        logger.info(
          { userId, sessionId: session.id },
          "Extra credits already added for this checkout session",
        );
        return;
      }

      const user = await db.query.users.findFirst({
        where: eq(users.id, userId),
      });
      if (user) {
        await sendPurchaseEmail({
          to: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          planName: "Extra Credits",
          credits: creditsToAdd,
          isSubscription: false,
        }).catch(() => {});
      }

      logger.info(
        { userId, creditsAdded: creditsToAdd, customerId },
        "Extra credits purchased",
      );
      return;
    }
  }

  const tier = session.metadata?.tier;

  if (!tier) {
    logger.error(
      { sessionId: session.id },
      "Missing tier in subscription checkout session",
    );
    return;
  }

  await db
    .update(users)
    .set({
      stripeCustomerId: customerId,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));

  logger.info({ userId, tier, customerId }, "Subscription checkout completed");
}

async function handleSubscriptionChange(subscription: Stripe.Subscription) {
  const customerId = stripeId(subscription.customer);
  const user = customerId
    ? await db.query.users.findFirst({
        where: eq(users.stripeCustomerId, customerId),
      })
    : undefined;

  if (!user) {
    logger.error({ customerId }, "User not found for subscription");
    return;
  }

  const subscriptionItem = subscription.items.data[0];
  if (!subscriptionItem) {
    logger.error(
      { subscriptionId: subscription.id },
      "No subscription item found",
    );
    return;
  }

  const priceId = subscriptionItem.price.id;
  const status = subscription.status;

  const tier = determineTierFromPrice(priceId);
  if (!tier) {
    logger.error({ priceId }, "Could not determine tier from price");
    return;
  }

  if (!isSubscriptionStatus(status)) {
    throw new Error(`Unsupported subscription status: ${status}`);
  }

  const tierConfig = TIER_CONFIG[tier];
  const stripeBillingStart = new Date(
    subscriptionItem.current_period_start * 1000,
  );
  const stripeBillingEnd = new Date(subscriptionItem.current_period_end * 1000);

  const isFirstSubscription = !user.stripeSubscriptionId;
  const now = new Date();

  const shouldPreserveBillingPeriod =
    !isFirstSubscription &&
    user.billingPeriodEnd &&
    user.billingPeriodEnd > now;

  const billingPeriodStart = shouldPreserveBillingPeriod
    ? user.billingPeriodStart
    : stripeBillingStart;
  const billingPeriodEnd = shouldPreserveBillingPeriod
    ? user.billingPeriodEnd
    : stripeBillingEnd;

  const isNewSubscription = await db.transaction(async (tx) => {
    const started =
      status === "active" &&
      (await setSubscriptionCredits({
        store: tx,
        grant: {
          kind: "subscription_started",
          userId: user.id,
          subscriptionId: subscription.id,
          credits: tierConfig.credits,
        },
      }));
    await tx
      .update(users)
      .set({
        tier,
        stripeSubscriptionId: subscription.id,
        stripePriceId: priceId,
        subscriptionStatus: status,
        cancelAtPeriodEnd: subscription.cancel_at_period_end ?? false,
        creditsIncluded: tierConfig.credits,
        billingPeriodStart,
        billingPeriodEnd,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
    return started;
  });

  await invalidateUserTierCache({ userId: user.id });

  if (isNewSubscription) {
    const tierLabel = tier.charAt(0).toUpperCase() + tier.slice(1);
    await sendPurchaseEmail({
      to: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      planName: `${tierLabel} Plan`,
      credits: tierConfig.credits,
      isSubscription: true,
    }).catch(() => {});
  }

  logger.info(
    {
      userId: user.id,
      tier,
      status,
      creditsGranted: isNewSubscription ? tierConfig.credits : 0,
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
    },
    "Subscription updated",
  );
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const customerId = stripeId(subscription.customer);
  const user = customerId
    ? await db.query.users.findFirst({
        where: eq(users.stripeCustomerId, customerId),
      })
    : undefined;

  if (!user) {
    logger.error({ customerId }, "User not found for deleted subscription");
    return;
  }

  const ended = await db.transaction(async (tx) => {
    const isCurrent = await endSubscriptionCredits({
      store: tx,
      userId: user.id,
      subscriptionId: subscription.id,
    });
    if (!isCurrent) return false;
    await tx
      .update(users)
      .set({
        tier: "free",
        stripeSubscriptionId: null,
        stripePriceId: null,
        subscriptionStatus: null,
        creditsIncluded: TIER_CONFIG.free.credits,
        billingPeriodStart: null,
        billingPeriodEnd: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
    return true;
  });

  if (!ended) {
    logger.info(
      { userId: user.id, subscriptionId: subscription.id },
      "Deleted subscription is not the user's current one; nothing ended",
    );
    return;
  }

  await invalidateUserTierCache({ userId: user.id });

  logger.info({ userId: user.id }, "Subscription canceled, downgraded to free");
}

async function handlePaymentSucceeded(invoice: Stripe.Invoice) {
  if (!hasSubscription(invoice)) {
    return;
  }

  if (invoice.billing_reason !== "subscription_cycle") {
    return;
  }

  const customerId = stripeId(invoice.customer);
  const user = customerId
    ? await db.query.users.findFirst({
        where: eq(users.stripeCustomerId, customerId),
      })
    : undefined;

  if (!user) {
    logger.error({ customerId }, "User not found for payment");
    return;
  }

  const invoicePeriodEnd = new Date(invoice.period_end * 1000);
  const tierConfig = TIER_CONFIG[user.tier];
  const billingPeriodStart = new Date(invoice.period_start * 1000);

  const renewed = await setSubscriptionCredits({
    store: db,
    grant: {
      kind: "renewed",
      userId: user.id,
      credits: tierConfig.credits,
      period: { start: billingPeriodStart, end: invoicePeriodEnd },
    },
  });

  if (!renewed) {
    logger.info(
      { userId: user.id, periodEnd: invoicePeriodEnd },
      "Credits already reset for this billing period",
    );
    return;
  }

  logger.info(
    {
      userId: user.id,
      tier: user.tier,
      creditsReset: tierConfig.credits,
      periodStart: billingPeriodStart,
      periodEnd: invoicePeriodEnd,
    },
    "Monthly credits reset",
  );
}

async function handlePaymentFailed(invoice: Stripe.Invoice) {
  const customerId = stripeId(invoice.customer);
  const user = customerId
    ? await db.query.users.findFirst({
        where: eq(users.stripeCustomerId, customerId),
      })
    : undefined;

  if (!user) {
    logger.error({ customerId }, "User not found for failed payment");
    return;
  }

  await db
    .update(users)
    .set({
      subscriptionStatus: "past_due",
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  logger.warn({ userId: user.id }, "Payment failed, subscription past due");
}

export function determineTierFromPrice(
  priceId: string,
): "pro" | "premium" | "ultra" | null {
  if (TIER_CONFIG.pro.priceId && priceId === TIER_CONFIG.pro.priceId)
    return "pro";
  if (TIER_CONFIG.premium.priceId && priceId === TIER_CONFIG.premium.priceId)
    return "premium";
  if (TIER_CONFIG.ultra.priceId && priceId === TIER_CONFIG.ultra.priceId)
    return "ultra";
  return null;
}
