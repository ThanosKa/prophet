import { z } from "zod";

export const chatSchema = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string(),
  contextTokens: z.number(),
  contextInputTokens: z.number(),
  contextOutputTokens: z.number(),
  contextReasoningTokens: z.number(),
  contextCachedInputTokens: z.number(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const chatsPageSchema = z.object({
  chats: z.array(chatSchema),
  nextCursor: z.object({ beforeUpdatedAt: z.string() }).optional(),
  hasMore: z.boolean(),
});

const messageSchema = z.object({
  id: z.string(),
  chatId: z.string(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  thinkingContent: z.string().optional(),
  model: z.string().nullish(),
  inputTokens: z.number().nullish(),
  outputTokens: z.number().nullish(),
  costCents: z.number().nullish(),
  createdAt: z.coerce.date(),
});

export const messagesPageSchema = z.object({
  messages: z.array(messageSchema),
  nextCursor: z.object({ beforeCreatedAt: z.string() }).nullish(),
  hasMore: z.boolean(),
});

export const syncResultSchema = z.object({ success: z.boolean() });
export const deleteResultSchema = z.object({ deleted: z.boolean() });
export const autoTitleResultSchema = z.object({
  chatId: z.string(),
  title: z.string(),
});
