import type { UserBalance } from "@prophet/shared/schemas";

export * from "./agent";

export type Tier = "free" | "pro" | "premium" | "ultra";
export type SubscriptionStatus =
  | "active"
  | "canceled"
  | "past_due"
  | "incomplete";

export type User = {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  profileImageUrl?: string | null;
  tier: Tier;
  creditsIncluded: number;
  billingPeriodStart?: Date | null;
  billingPeriodEnd?: Date | null;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  stripePriceId?: string | null;
  subscriptionStatus?: SubscriptionStatus | null;
  cancelAtPeriodEnd?: boolean | null;
  createdAt: Date;
  updatedAt: Date;
} & UserBalance;

export type Chat = {
  id: string;
  userId: string;
  title: string;
  contextTokens: number;
  contextInputTokens: number;
  contextOutputTokens: number;
  contextReasoningTokens: number;
  contextCachedInputTokens: number;
  createdAt: Date;
  updatedAt: Date;
};

export type Message = {
  id: string;
  chatId: string;
  role: "user" | "assistant";
  content: string;
  thinkingContent?: string;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  costCents?: number | null;
  createdAt: Date;
};

export type UsageRecord = {
  id: string;
  userId: string;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
  model: string;
  createdAt: Date;
};

export type PaginatedMessages = {
  messages: Message[];
  nextCursor?: { beforeCreatedAt: string } | null;
  hasMore: boolean;
};

export type ApiResponse<T> = {
  data?: T;
  error?: string;
  code?: string;
};

export type StreamEvent = {
  type: "token" | "done" | "error";
  content?: string;
  error?: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
  };
};

export type StreamChunk = {
  event: StreamEvent;
  timestamp: number;
};

export type PaginatedResponse<T> = {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    totalPages: number;
    totalItems: number;
  };
};

export type ApiError = {
  error: string;
  code: string;
  details?: unknown;
};
