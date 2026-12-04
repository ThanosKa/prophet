import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { checkRateLimit } from "@/lib/ratelimit";
import { error, success, INTERNAL_ERROR_MESSAGE } from "@/types";
import { logger } from "@/lib/logger";
import { withTotalBalance } from "@/lib/credit-balance";

export async function GET() {
  let userId: string | null = null;
  try {
    const auth_ = await auth();
    userId = auth_.userId;
    if (!userId) {
      return NextResponse.json(
        error({ message: "Unauthorized", code: "UNAUTHORIZED" }),
        { status: 401 },
      );
    }

    const rateLimitResult = await checkRateLimit({ userId, type: "api" });
    if (!rateLimitResult.success) {
      return NextResponse.json(
        error({ message: "Too many requests", code: "RATE_LIMIT_EXCEEDED" }),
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
      return NextResponse.json(
        error({ message: "User not found", code: "USER_NOT_FOUND" }),
        { status: 404 },
      );
    }

    logger.info({ userId }, "User profile fetched");
    return NextResponse.json(success(withTotalBalance(user)));
  } catch (err) {
    logger.error(
      { error: err instanceof Error ? err.message : String(err), userId },
      "Failed to fetch user profile",
    );
    return NextResponse.json(
      error({ message: INTERNAL_ERROR_MESSAGE, code: "INTERNAL_ERROR" }),
      { status: 500 },
    );
  }
}
