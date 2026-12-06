import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/ratelimit";
import { error as errorBody } from "@/types";
import { PURCHASED_CREDITS } from "@/lib/pricing";
import { getAppUrl } from "@/lib/constants";

export async function POST() {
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

    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (!PURCHASED_CREDITS.priceId) {
      logger.error("STRIPE_PRICE_EXTRA_CREDITS not configured");
      return NextResponse.json(
        { error: "Extra credits not configured" },
        { status: 500 },
      );
    }

    const appUrl = getAppUrl();

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      mode: "payment",
      line_items: [{ price: PURCHASED_CREDITS.priceId, quantity: 1 }],
      success_url: `${appUrl}/account/billing`,
      cancel_url: `${appUrl}/account/billing`,
      allow_promotion_codes: false,
      metadata: {
        userId,
        type: "extra_credits",
        credits: String(PURCHASED_CREDITS.credits),
      },
      ...(user.stripeCustomerId
        ? { customer: user.stripeCustomerId }
        : { customer_email: user.email }),
    };

    const session = await stripe.checkout.sessions.create(sessionParams);

    logger.info(
      { userId, sessionId: session.id },
      "Extra credits checkout session created",
    );

    return NextResponse.json({ url: session.url });
  } catch (error) {
    logger.error({ error }, "Failed to create extra credits checkout session");
    return NextResponse.json(
      { error: "Failed to create checkout session" },
      { status: 500 },
    );
  }
}
