import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { chats } from "@/lib/db/schema";
import { freeBilling } from "@/lib/turn-billing";
import { parseTurnRequest, runTurn } from "@/lib/agent/turn";
import { readRequestKind } from "@/lib/agent/request-kind";
import { errorMessage } from "@prophet/shared/utils/text";
import { error, INTERNAL_ERROR_MESSAGE } from "@/types";
import { logger } from "@/lib/logger";

export async function POST(req: Request) {
  const receivedAt = Date.now();
  if (process.env.NODE_ENV !== "development") {
    logger.warn({}, "[DEV] Endpoint called in non-development environment");
    return NextResponse.json(
      error({
        message: "This endpoint is only available in development",
        code: "FORBIDDEN",
      }),
      { status: 403 },
    );
  }

  try {
    const parsed = await parseTurnRequest({ req, userId: null });
    if (parsed.type === "invalid") return parsed.response;
    const { data } = parsed;
    const { chatId } = data;

    const chat = await db.query.chats.findFirst({
      where: eq(chats.id, chatId),
    });
    if (!chat) {
      return NextResponse.json(
        error({ message: "Chat not found", code: "CHAT_NOT_FOUND" }),
        { status: 404 },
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
        userId: null,
        chatId,
        data,
        kind,
        signal: req.signal,
        receivedAt,
      },
      billing: freeBilling({ db, chatId }),
    });
  } catch (err) {
    logger.error(
      { error: errorMessage(err) },
      "[DEV] Agent chat endpoint error",
    );
    return NextResponse.json(
      error({ message: INTERNAL_ERROR_MESSAGE, code: "INTERNAL_ERROR" }),
      { status: 500 },
    );
  }
}
