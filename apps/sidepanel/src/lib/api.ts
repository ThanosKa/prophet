import { z } from "zod";
import { config } from "./config";
import {
  autoTitleResultSchema,
  chatSchema,
  chatsPageSchema,
  deleteResultSchema,
  messagesPageSchema,
  syncResultSchema,
} from "./api-schemas";
import { userSchema } from "@prophet/shared/schemas";
import { authTokenFrom } from "./agent/messages";
import { logger } from "./logger";
import {
  USER_FACING_TEXT,
  describeHttpFailure,
  describeThrownError,
  parseErrorBody,
} from "./user-facing-errors";
import type {
  ApiResponse,
  Chat,
  User,
  PaginatedMessages,
} from "@prophet/shared/types";

class ApiClient {
  private _baseUrl: string;

  constructor(baseUrl: string) {
    this._baseUrl = baseUrl;
  }

  get baseUrl(): string {
    return this._baseUrl;
  }

  private async request<T>(
    endpoint: string,
    dataSchema: z.ZodType<T, z.ZodTypeDef, unknown>,
    options?: RequestInit,
  ): Promise<ApiResponse<T>> {
    try {
      const tokenResponse: unknown = await chrome.runtime.sendMessage({
        type: "GET_AUTH_TOKEN",
      });
      const token = authTokenFrom(tokenResponse);

      const url = new URL(endpoint, this._baseUrl);
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };

      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const mergedHeaders = new Headers(headers);
      new Headers(options?.headers).forEach((value, key) => {
        mergedHeaders.set(key, value);
      });

      const response = await fetch(url, {
        ...options,
        headers: mergedHeaders,
      });

      if (!response.ok) {
        const errorData = parseErrorBody(
          await response.json().catch(() => ({})),
        );
        if (!errorData.error)
          logger.error(
            "API",
            `${endpoint} failed with HTTP ${response.status}`,
          );
        return {
          error: describeHttpFailure({
            status: response.status,
            body: errorData,
          }),
          code: errorData.code || "HTTP_ERROR",
        };
      }

      const body: unknown = await response.json();
      const parsed = z
        .object({
          data: dataSchema.optional(),
          error: z.string().optional(),
          code: z.string().optional(),
        })
        .safeParse(body);
      if (!parsed.success) {
        logger.error("API", `${endpoint} returned an unexpected reply`);
        return { error: USER_FACING_TEXT.generic, code: "INVALID_RESPONSE" };
      }
      return parsed.data;
    } catch (err) {
      logger.error("API", `${endpoint} request failed:`, err);
      return {
        error: describeThrownError(err),
        code: "NETWORK_ERROR",
      };
    }
  }

  async getUser(): Promise<ApiResponse<User>> {
    return this.request("/api/auth/user", userSchema);
  }

  async syncUser(): Promise<ApiResponse<{ success: boolean }>> {
    return this.request("/api/auth/sync", syncResultSchema, {
      method: "POST",
    });
  }

  async getChats(
    limit?: number,
    beforeUpdatedAt?: string,
  ): Promise<
    ApiResponse<{
      chats: Chat[];
      nextCursor?: { beforeUpdatedAt: string };
      hasMore: boolean;
    }>
  > {
    const params = new URLSearchParams();
    if (limit) params.append("limit", limit.toString());
    if (beforeUpdatedAt) params.append("beforeUpdatedAt", beforeUpdatedAt);
    const query = params.toString();
    const endpoint = query ? `/api/chats?${query}` : "/api/chats";
    return this.request(endpoint, chatsPageSchema);
  }

  async createChat(title: string): Promise<ApiResponse<Chat>> {
    return this.request("/api/chats", chatSchema, {
      method: "POST",
      body: JSON.stringify({ title }),
    });
  }

  async getChat(chatId: string): Promise<ApiResponse<Chat>> {
    return this.request(`/api/chats/${chatId}`, chatSchema);
  }

  async deleteChat(chatId: string): Promise<ApiResponse<{ deleted: boolean }>> {
    return this.request(`/api/chats/${chatId}`, deleteResultSchema, {
      method: "DELETE",
    });
  }

  async autoTitleChat(
    chatId: string,
  ): Promise<ApiResponse<{ chatId: string; title: string }>> {
    return this.request(
      `/api/chats/${chatId}/title/auto`,
      autoTitleResultSchema,
      {
        method: "POST",
      },
    );
  }

  async getMessages(
    chatId: string,
    limit?: number,
    beforeCreatedAt?: string,
  ): Promise<ApiResponse<PaginatedMessages>> {
    const params = new URLSearchParams();
    if (limit) params.append("limit", limit.toString());
    if (beforeCreatedAt) params.append("beforeCreatedAt", beforeCreatedAt);
    const query = params.toString();
    const endpoint = query
      ? `/api/chats/${chatId}/messages?${query}`
      : `/api/chats/${chatId}/messages`;
    return this.request(endpoint, messagesPageSchema);
  }
}

export const apiClient = new ApiClient(config.apiUrl);
