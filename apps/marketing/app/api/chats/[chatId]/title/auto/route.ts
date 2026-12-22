import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { chats, messages, users } from "@/lib/db/schema";
import { and, eq, asc } from "drizzle-orm";
import { checkRateLimit } from "@/lib/ratelimit";
import { anthropic } from "@/lib/anthropic";
import { CLAUDE_MODELS } from "@prophet/shared/schemas/agent";
import { error, success, INTERNAL_ERROR_MESSAGE } from "@/types";
import { logger } from "@/lib/logger";
import { totalCredits } from "@/lib/credit-balance";

const TITLE_GENERATION_PROMPT = `Generate a concise, descriptive title for a chat conversation based on the first user message and assistant response. The title should:
- Be 2-7 words
- Summarize the main topic
- Not start with "Chat about" or similar generic phrases
- Be professional and clear

First user message: {userMessage}

Assistant response: {assistantMessage}

Respond with only the title, without quotes or an explanation.`;

function sanitizeTitle(title: string): string {
  return title
    .trim()
    .replace(/^["']|["']$/g, "")
    .substring(0, 100);
}

const MAX_SOURCE_CHARS = 1000;
const MAX_FALLBACK_TITLE_CHARS = 50;
const UNTITLED_CHAT = "Untitled Chat";

function isDefaultTitle(title: string): boolean {
  return title.startsWith("New Chat");
}

function fallbackTitle(firstUserMessage: string): string {
  const title = firstUserMessage
    .replace(/\s+/g, " ")
    .trim()
    .substring(0, MAX_FALLBACK_TITLE_CHARS)
    .trim();
  return title && !isDefaultTitle(title) ? title : UNTITLED_CHAT;
}

async function generateTitle({
  userMessage,
  assistantMessage,
}: {
  userMessage: string;
  assistantMessage: string;
}) {
  const prompt = TITLE_GENERATION_PROMPT.replace("{userMessage}", () =>
    userMessage.substring(0, MAX_SOURCE_CHARS),
  ).replace("{assistantMessage}", () =>
    assistantMessage.substring(0, MAX_SOURCE_CHARS),
  );

  const response = await anthropic.messages.create({
    model: CLAUDE_MODELS.HAIKU,
    max_tokens: 50,
    // oxlint-disable-next-line local/no-comments -- Anthropic Haiku 5.5 thinks by default
    // Haiku 5.5 thinks by default, which would spend this small budget before the title. https://docs.claude.com/en/docs/build-with-claude/extended-thinking
    thinking: { type: "disabled" },
    messages: [
      {
        role: "user",
        content: prompt,
      },
    ],
  });

  if (response.stop_reason !== "end_turn") return "";
  const textBlock = response.content.find((block) => block.type === "text");
  return textBlock?.type === "text" ? sanitizeTitle(textBlock.text) : "";
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ chatId: string }> },
) {
  let userId: string | null = null;
  try {
    const { chatId } = await params;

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

    const chat = await db.query.chats.findFirst({
      where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
    });

    if (!chat) {
      return NextResponse.json(
        error({ message: "Chat not found", code: "CHAT_NOT_FOUND" }),
        { status: 404 },
      );
    }

    if (!isDefaultTitle(chat.title)) {
      logger.info(
        { userId, chatId, currentTitle: chat.title },
        "Skipping auto-title: title already customized",
      );
      return NextResponse.json(success({ chatId, title: chat.title }));
    }

    const chatMessages = await db.query.messages.findMany({
      where: eq(messages.chatId, chatId),
      orderBy: [asc(messages.createdAt)],
    });

    const firstUser = chatMessages.find((m) => m.role === "user");
    const firstAssistant = chatMessages.find((m) => m.role === "assistant");

    if (!firstUser || !firstAssistant) {
      logger.info(
        { userId, chatId },
        "Skipping auto-title: insufficient messages",
      );
      return NextResponse.json(success({ chatId, title: chat.title }));
    }

    const firstUserMessage = firstUser.content;
    const firstAssistantMessage = firstAssistant.content;
    const fallback = fallbackTitle(firstUserMessage);

    const claimed = await db
      .update(chats)
      .set({ title: fallback, updatedAt: new Date() })
      .where(and(eq(chats.id, chatId), eq(chats.title, chat.title)))
      .returning({ id: chats.id });

    if (claimed.length === 0) {
      logger.info(
        { userId, chatId },
        "Skipping auto-title: already claimed by another request",
      );
      return NextResponse.json(success({ chatId, title: fallback }));
    }

    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { creditsRemaining: true, purchasedCredits: true },
    });

    if (!user || totalCredits(user) <= 0) {
      logger.info(
        { userId, chatId },
        "Skipping auto-title generation: no credits, using fallback title",
      );
      return NextResponse.json(success({ chatId, title: fallback }));
    }

    logger.debug({ userId, chatId }, "Generating title with Haiku");

    let generatedTitle = "";
    try {
      generatedTitle = await generateTitle({
        userMessage: firstUserMessage,
        assistantMessage: firstAssistantMessage,
      });
    } catch (err) {
      logger.warn(
        {
          userId,
          chatId,
          error: err instanceof Error ? err.message : String(err),
        },
        "Title generation failed, keeping fallback title",
      );
    }

    if (!generatedTitle || isDefaultTitle(generatedTitle)) {
      return NextResponse.json(success({ chatId, title: fallback }));
    }

    await db
      .update(chats)
      .set({
        title: generatedTitle,
        updatedAt: new Date(),
      })
      .where(eq(chats.id, chatId));

    logger.info(
      { userId, chatId, newTitle: generatedTitle },
      "Chat title auto-generated successfully",
    );

    return NextResponse.json(success({ chatId, title: generatedTitle }), {
      status: 200,
    });
  } catch (err) {
    logger.error(
      { error: err instanceof Error ? err.message : String(err), userId },
      "Failed to auto-generate chat title",
    );
    return NextResponse.json(
      error({ message: INTERNAL_ERROR_MESSAGE, code: "INTERNAL_ERROR" }),
      { status: 500 },
    );
  }
}
