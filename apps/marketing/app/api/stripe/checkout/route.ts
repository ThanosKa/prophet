import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/ratelimit";
import { error as errorBody } from "@/types";
import { PURCHASED_CREDITS, TIER_CONFIG, hasLivePlan } from "@/lib/pricing";
import { getAppUrl } from "@/lib/constants";

const subscriptionCheckoutSchema = z.object({
  priceId: z.string().optional(),
  tier: z.enum(["pro", "premium", "ultra"]),
  mode: z.literal("subscription").optional().default("subscription"),
});
const paymentCheckoutSchema = z.object({
  priceId: z.string().optional(),
  mode: z.literal("payment"),
  credits: z.number().optional(),
});

const checkoutSchema = z.discriminatedUnion("mode", [
  subscriptionCheckoutSchema,
  paymentCheckoutSchema,
]);

export async function POST(request: Request) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimitResult = await checkRateLimit({ userId, type: "api" });
    if (!rateLimitResult.success) {
      return NextResponse.json(
        errorBody({
          message: "Too many requests",
          code: "RATE_LIMIT_EXCEEDED",
        }),
        {
          status: 429,
          headers: {
            "X-RateLimit-Limit": rateLimitResult.limit?.toString() || "",
            "X-RateLimit-Remaining":
              rateLimitResult.remaining?.toString() || "",
            "X-RateLimit-Reset": rateLimitResult.reset?.toString() || "",
          },
        },
      );
    }

    const body: unknown = await request.json();
    const { mode, ...rest } = z
      .object({ mode: z.unknown() })
      .passthrough()
      .parse(body);
    const parseBody = { ...rest, mode: mode || "subscription" };
    const data = checkoutSchema.parse(parseBody);

    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (data.mode === "subscription" && hasLivePlan(user)) {
      logger.info(
        {
          userId,
          tier: data.tier,
          subscriptionStatus: user.subscriptionStatus,
        },
        "Plan checkout refused: subscription exists",
      );
      return NextResponse.json(
        errorBody({
          message:
            "You already have a plan. Switch plans in the billing portal.",
          code: "SUBSCRIPTION_EXISTS",
        }),
        { status: 409 },
      );
    }

    const appUrl = getAppUrl();

    const priceId =
      data.mode === "payment"
        ? PURCHASED_CREDITS.priceId
        : TIER_CONFIG[data.tier].priceId;

    if (!priceId) {
      const tierOrType = data.mode === "subscription" ? data.tier : "payment";
      logger.error({ tier: tierOrType }, "Stripe price ID not configured");
      return NextResponse.json(
        { error: `Checkout not configured. Please contact support.` },
        { status: 500 },
      );
    }

    const isPayment = data.mode === "payment";
    const metadata: Record<string, string> = isPayment
      ? {
          userId,
          type: "extra_credits",
          credits: String(PURCHASED_CREDITS.credits),
        }
      : { userId, tier: data.tier };

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      mode: data.mode,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${appUrl}/account`,
      cancel_url: isPayment ? `${appUrl}/account/billing` : `${appUrl}/pricing`,
      allow_promotion_codes: !isPayment,
      metadata,
      ...(user.stripeCustomerId
        ? { customer: user.stripeCustomerId }
        : { customer_email: user.email }),
    };

    const session = await stripe.checkout.sessions.create(sessionParams);

    logger.info(
      { userId, mode: data.mode, sessionId: session.id },
      isPayment
        ? "Extra credits checkout session created"
        : "Subscription checkout session created",
    );

    return NextResponse.json({ url: session.url });
  } catch (error) {
    logger.error({ error }, "Failed to create checkout session");

    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    return NextResponse.json(
      { error: "Failed to create checkout session" },
      { status: 500 },
    );
  }
}
