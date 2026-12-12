import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { users, chats } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { checkRateLimit } from "@/lib/ratelimit";
import { holdBilling } from "@/lib/turn-billing";
import { parseTurnRequest, runTurn } from "@/lib/agent/turn";
import { errorMessage } from "@prophet/shared/utils/text";
import { readRequestKind } from "@/lib/agent/request-kind";
import {
  error,
  INTERNAL_ERROR_MESSAGE,
  SESSION_EXPIRED_MESSAGE,
} from "@/types";
import { logger } from "@/lib/logger";

export const maxDuration = 300;

export async function POST(req: Request) {
  const receivedAt = Date.now();
  try {
    const auth_ = await auth();
    const userId = auth_.userId;
    if (!userId) {
      return NextResponse.json(
        error({ message: SESSION_EXPIRED_MESSAGE, code: "UNAUTHORIZED" }),
        {
          status: 401,
        },
      );
    }

    const rateLimitResult = await checkRateLimit({ userId, type: "chat" });
    if (!rateLimitResult.success) {
      logger.warn(
        { userId, remaining: rateLimitResult.remaining },
        "Rate limit exceeded for agent chat",
      );
      return NextResponse.json(
        error({
          message: "Too many requests. Please try again later.",
          code: "RATE_LIMIT_EXCEEDED",
        }),
        {
          status: 429,
          headers: {
            "Retry-After": String(
              Math.ceil(
                ((rateLimitResult.reset ?? Date.now()) - Date.now()) / 1000,
              ),
            ),
            "X-RateLimit-Limit": rateLimitResult.limit?.toString() || "",
            "X-RateLimit-Remaining":
              rateLimitResult.remaining?.toString() || "",
            "X-RateLimit-Reset": rateLimitResult.reset?.toString() || "",
          },
        },
      );
    }

    const parsed = await parseTurnRequest({ req, userId });
    if (parsed.type === "invalid") return parsed.response;
    const { data } = parsed;
    const { chatId } = data;

    const [chat, user] = await Promise.all([
      db.query.chats.findFirst({
        where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
      }),
      db.query.users.findFirst({
        where: eq(users.id, userId),
      }),
    ]);

    if (!chat) {
      return NextResponse.json(
        error({ message: "Chat not found", code: "CHAT_NOT_FOUND" }),
        {
          status: 404,
        },
      );
    }

    if (!user) {
      return NextResponse.json(
        error({ message: "User not found", code: "USER_NOT_FOUND" }),
        {
          status: 404,
        },
      );
    }

    const kind = readRequestKind(data);
    if (kind.kind === "invalid") {
      return NextResponse.json(
        error({
          message: "Either userMessage or toolResults is required",
          code: "VALIDATION_ERROR",
        }),
        { status: 400 },
      );
    }

    return await runTurn({
      request: {
        userId,
        chatId,
        data,
        kind,
        signal: req.signal,
        receivedAt,
      },
      billing: holdBilling({ db, user, chatId }),
    });
  } catch (err) {
    logger.error({ error: errorMessage(err) }, "Agent chat endpoint error");
    return NextResponse.json(
      error({ message: INTERNAL_ERROR_MESSAGE, code: "INTERNAL_ERROR" }),
      { status: 500 },
    );
  }
}
