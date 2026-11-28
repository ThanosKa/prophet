import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "./route";
import type { Message } from "@/lib/db/schema";

vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    query: {
      chats: {
        findFirst: vi.fn(),
      },
      messages: {
        findMany: vi.fn(),
      },
    },
  },
}));

vi.mock("@/lib/ratelimit", () => ({
  checkRateLimit: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

const { auth } = await import("@clerk/nextjs/server");
const { db } = await import("@/lib/db");
const { checkRateLimit } = await import("@/lib/ratelimit");

const chatId = "550e8400-e29b-41d4-a716-446655440000";

function storedMessage(
  fields: Pick<Message, "id" | "content" | "createdAt" | "toolCalls">,
): Message {
  return {
    chatId,
    role: "assistant",
    model: null,
    inputTokens: null,
    outputTokens: null,
    costCents: null,
    ...fields,
  };
}

describe("GET /api/chats/[chatId]/messages", () => {
  const userId = "user_123";

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(auth).mockResolvedValue({ userId } as any);
    vi.mocked(checkRateLimit).mockResolvedValue({
      success: true,
      limit: 10,
      remaining: 9,
      reset: 60,
    });
    vi.mocked(db.query.chats.findFirst).mockResolvedValue({
      id: chatId,
      userId,
    } as any);
  });

  it("returns paginated messages with default limit", async () => {
    const mockMessages = Array.from({ length: 5 }, (_, i) => ({
      id: `msg_${i}`,
      chatId,
      content: `Message ${i}`,
      createdAt: new Date(Date.now() - i * 1000),
      role: "user",
    }));

    vi.mocked(db.query.messages.findMany).mockResolvedValue(
      mockMessages as any,
    );

    const request = new Request(
      `http://localhost:3000/api/chats/${chatId}/messages`,
    );
    const response = await GET(request, {
      params: Promise.resolve({ chatId }),
    });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.data.messages).toHaveLength(5);
    expect(data.data.hasMore).toBe(false);
    expect(data.data.nextCursor).toBe(null);
    expect(data.data.messages[0].id).toBe("msg_4");
    expect(data.data.messages[4].id).toBe("msg_0");
  });

  it("returns stored tool calls through the shared schema and drops a column that fails it", async () => {
    vi.mocked(db.query.messages.findMany).mockResolvedValue([
      storedMessage({
        id: "msg_valid",
        content: "Opened it.",
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 2)),
        toolCalls: JSON.stringify([
          {
            type: "tool_use",
            id: "toolu_1",
            name: "navigate",
            input: { url: "https://a.com" },
            isError: true,
            caller: { type: "direct" },
          },
        ]),
      }),
      storedMessage({
        id: "msg_invalid",
        content: "Broken.",
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 1)),
        toolCalls: "{not json",
      }),
    ]);

    const request = new Request(
      `http://localhost:3000/api/chats/${chatId}/messages`,
    );
    const data = await (
      await GET(request, { params: Promise.resolve({ chatId }) })
    ).json();

    expect(
      data.data.messages.map((message: { id: string; toolCalls: unknown }) => [
        message.id,
        message.toolCalls,
      ]),
    ).toEqual([
      ["msg_invalid", null],
      [
        "msg_valid",
        [
          {
            type: "tool_use",
            id: "toolu_1",
            name: "navigate",
            input: { url: "https://a.com" },
            isError: true,
          },
        ],
      ],
    ]);
  });

  it("respects the limit parameter", async () => {
    const limit = 2;
    const mockMessages = Array.from({ length: limit + 1 }, (_, i) => ({
      id: `msg_${i}`,
      chatId,
      content: `Message ${i}`,
      createdAt: new Date(Date.now() - i * 1000),
      role: "user",
    }));

    vi.mocked(db.query.messages.findMany).mockResolvedValue(
      mockMessages as any,
    );

    const request = new Request(
      `http://localhost:3000/api/chats/${chatId}/messages?limit=${limit}`,
    );
    const response = await GET(request, {
      params: Promise.resolve({ chatId }),
    });
    const data = await response.json();

    expect(data.data.messages).toHaveLength(limit);
    expect(data.data.hasMore).toBe(true);
    expect(data.data.nextCursor).toEqual({
      beforeCreatedAt: mockMessages[limit - 1].createdAt.toISOString(),
    });
  });

  it("filters by beforeCreatedAt parameter", async () => {
    const beforeDate = new Date().toISOString();
    vi.mocked(db.query.messages.findMany).mockResolvedValue([]);

    const request = new Request(
      `http://localhost:3000/api/chats/${chatId}/messages?beforeCreatedAt=${beforeDate}`,
    );
    await GET(request, { params: Promise.resolve({ chatId }) });

    expect(db.query.messages.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.anything(),
        limit: 51,
        orderBy: expect.anything(),
      }),
    );
  });

  it("returns 404 if chat is not found", async () => {
    vi.mocked(db.query.chats.findFirst).mockResolvedValue(null as any);

    const request = new Request(
      `http://localhost:3000/api/chats/${chatId}/messages`,
    );
    const response = await GET(request, {
      params: Promise.resolve({ chatId }),
    });

    expect(response.status).toBe(404);
  });

  it("returns 401 if unauthorized", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as any);

    const request = new Request(
      `http://localhost:3000/api/chats/${chatId}/messages`,
    );
    const response = await GET(request, {
      params: Promise.resolve({ chatId }),
    });

    expect(response.status).toBe(401);
  });
});
