import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({
  chatsFindMany: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    query: {
      chats: {
        findMany: mocks.chatsFindMany,
      },
    },
    insert: vi.fn(() => ({
      values: vi.fn(() => ({
        returning: vi.fn(),
      })),
    })),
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
const { checkRateLimit } = await import("@/lib/ratelimit");

describe("GET /api/chats", () => {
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
  });

  it("returns unauthorized when user is not authenticated", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as any);

    const request = new Request("http://localhost:3000/api/chats");
    const response = await GET(request);
    const data: unknown = await response.json();

    expect(response.status).toBe(401);
    expect(data).toHaveProperty("error", "Unauthorized");
    expect(data).toHaveProperty("code", "UNAUTHORIZED");
  });

  it("returns 429 when rate limited", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({
      success: false,
      limit: 10,
      remaining: 0,
      reset: Date.now() + 60000,
    });

    const request = new Request("http://localhost:3000/api/chats");
    const response = await GET(request);
    const data: unknown = await response.json();

    expect(response.status).toBe(429);
    expect(data).toHaveProperty("error", "Too many requests");
    expect(data).toHaveProperty("code", "RATE_LIMIT_EXCEEDED");
  });

  it("returns paginated chats with default limit", async () => {
    const mockChats = Array.from({ length: 5 }, (_, i) => ({
      id: `chat_${i}`,
      userId,
      title: `Chat ${i}`,
      updatedAt: new Date(Date.now() - i * 1000),
      createdAt: new Date(Date.now() - i * 1000),
    }));

    mocks.chatsFindMany.mockResolvedValue(mockChats as any);

    const request = new Request("http://localhost:3000/api/chats");
    const response = await GET(request);
    const data: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(data).toHaveProperty("data.chats.length", 5);
    expect(data).toHaveProperty("data.hasMore", false);
    expect(data).toHaveProperty("data.nextCursor", null);
  });

  it("respects the limit parameter and returns nextCursor", async () => {
    const limit = 10;
    const mockChats = Array.from({ length: limit + 1 }, (_, i) => ({
      id: `chat_${i}`,
      userId,
      title: `Chat ${i}`,
      updatedAt: new Date(Date.now() - i * 1000),
      createdAt: new Date(Date.now() - i * 1000),
    }));

    mocks.chatsFindMany.mockResolvedValue(mockChats as any);

    const request = new Request(
      `http://localhost:3000/api/chats?limit=${limit}`,
    );
    const response = await GET(request);
    const data: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(data).toHaveProperty("data.chats.length", limit);
    expect(data).toHaveProperty("data.hasMore", true);
    expect(data).toHaveProperty("data.nextCursor", expect.anything());
    expect(data).toHaveProperty(
      "data.nextCursor.beforeUpdatedAt",
      mockChats[9]?.updatedAt.toISOString(),
    );
  });

  it("returns hasMore=false when no more chats exist", async () => {
    const limit = 10;
    const mockChats = Array.from({ length: 3 }, (_, i) => ({
      id: `chat_${i}`,
      userId,
      title: `Chat ${i}`,
      updatedAt: new Date(Date.now() - i * 1000),
      createdAt: new Date(Date.now() - i * 1000),
    }));

    mocks.chatsFindMany.mockResolvedValue(mockChats as any);

    const request = new Request(
      `http://localhost:3000/api/chats?limit=${limit}`,
    );
    const response = await GET(request);
    const data: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(data).toHaveProperty("data.chats.length", 3);
    expect(data).toHaveProperty("data.hasMore", false);
    expect(data).toHaveProperty("data.nextCursor", null);
  });

  it("filters chats using beforeUpdatedAt cursor", async () => {
    const cursorDate = new Date("2024-01-15T12:00:00Z");
    const mockChats = Array.from({ length: 5 }, (_, i) => ({
      id: `chat_${i}`,
      userId,
      title: `Chat ${i}`,
      updatedAt: new Date(cursorDate.getTime() - (i + 1) * 1000),
      createdAt: new Date(cursorDate.getTime() - (i + 1) * 1000),
    }));

    mocks.chatsFindMany.mockResolvedValue(mockChats as any);

    const request = new Request(
      `http://localhost:3000/api/chats?beforeUpdatedAt=${cursorDate.toISOString()}`,
    );
    const response = await GET(request);
    const data: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(data).toHaveProperty("data.chats.length", 5);

    expect(mocks.chatsFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.anything(),
        orderBy: expect.anything(),
        limit: expect.any(Number),
      }),
    );
  });

  it("clamps limit to maximum of 200", async () => {
    const mockChats = Array.from({ length: 201 }, (_, i) => ({
      id: `chat_${i}`,
      userId,
      title: `Chat ${i}`,
      updatedAt: new Date(Date.now() - i * 1000),
      createdAt: new Date(Date.now() - i * 1000),
    }));

    mocks.chatsFindMany.mockResolvedValue(mockChats as any);

    const request = new Request("http://localhost:3000/api/chats?limit=500");
    const response = await GET(request);
    const data: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(data).toHaveProperty("data.chats.length", 200);
    expect(data).toHaveProperty("data.hasMore", true);

    expect(mocks.chatsFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: 201,
      }),
    );
  });

  it("orders chats by updatedAt DESC", async () => {
    const mockChats = [
      {
        id: "chat_1",
        userId,
        title: "Newest Chat",
        updatedAt: new Date("2024-01-15T12:00:00Z"),
        createdAt: new Date("2024-01-15T12:00:00Z"),
      },
      {
        id: "chat_2",
        userId,
        title: "Older Chat",
        updatedAt: new Date("2024-01-14T12:00:00Z"),
        createdAt: new Date("2024-01-14T12:00:00Z"),
      },
    ];

    mocks.chatsFindMany.mockResolvedValue(mockChats as any);

    const request = new Request("http://localhost:3000/api/chats");
    const response = await GET(request);
    const data: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(data).toHaveProperty("data.chats[0].id", "chat_1");
    expect(data).toHaveProperty("data.chats[1].id", "chat_2");
  });

  it("answers a database failure with a generic 500 that leaks no connection details", async () => {
    const dbError = Object.assign(
      new Error("connect ECONNREFUSED 10.0.0.12:6543"),
      {
        code: "ECONNREFUSED",
        address: "10.0.0.12",
        port: 6543,
        detail: "Key (id)=(user_123) already exists.",
      },
    );
    mocks.chatsFindMany.mockRejectedValue(dbError);

    const response = await GET(new Request("http://localhost:3000/api/chats"));
    const body = await response.text();

    expect(response.status).toBe(500);
    expect(JSON.parse(body)).toEqual({
      error: "Something went wrong on our side. Please try again in a moment.",
      code: "INTERNAL_ERROR",
    });
    expect(body).not.toContain("10.0.0.12");
    expect(body).not.toContain("6543");
    expect(body).not.toContain("user_123");
  });
});
