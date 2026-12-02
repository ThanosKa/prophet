import { describe, it, expect, vi, beforeEach } from "vitest";
import { TIER_CONFIG } from "@/lib/pricing";

const mocks = vi.hoisted(() => {
  const where = vi.fn();
  const set = vi.fn((_values: Record<string, unknown>) => ({ where }));
  const inserted = vi.fn(() => Promise.resolve([{ id: "user_123" }]));
  const values = vi.fn((_values: Record<string, unknown>) => ({
    onConflictDoNothing: () => ({ returning: inserted }),
    onConflictDoUpdate: () => ({ returning: () => Promise.resolve([{}]) }),
  }));
  return {
    inserted,
    logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
    verify: vi.fn<(...args: unknown[]) => unknown>(),
    set,
    update: vi.fn(() => ({ set })),
    values,
    insert: vi.fn(() => ({ values })),
    deleteWhere: vi.fn(),
    findFirst: vi.fn(() => Promise.resolve(undefined)),
    invalidateUserTierCache: vi.fn(),
    sendWelcomeEmail: vi.fn(() => Promise.resolve()),
  };
});

vi.mock("svix", () => ({
  Webhook: class {
    verify(...args: unknown[]) {
      return mocks.verify(...args);
    }
  },
}));

vi.mock("@/lib/db", () => ({
  db: {
    update: mocks.update,
    insert: mocks.insert,
    query: { users: { findFirst: mocks.findFirst } },
    delete: vi.fn(() => ({ where: mocks.deleteWhere })),
  },
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(() => Promise.resolve({ userId: "user_123" })),
  clerkClient: vi.fn(() =>
    Promise.resolve({
      users: {
        getUser: vi.fn(() =>
          Promise.resolve({
            emailAddresses: [{ emailAddress: "ada@example.com" }],
            firstName: "Ada",
            lastName: "Lovelace",
            imageUrl: "https://example.com/ada.png",
          }),
        ),
      },
    }),
  ),
}));

vi.mock("@/lib/cache", () => ({
  invalidateUserTierCache: mocks.invalidateUserTierCache,
}));

vi.mock("@/lib/email", () => ({
  sendWelcomeEmail: mocks.sendWelcomeEmail,
}));

vi.mock("@/lib/logger", () => ({ logger: mocks.logger }));

vi.mock("next/headers", () => ({
  headers: vi.fn(() => ({
    get: vi.fn((name: string) => `mock-${name}`),
  })),
}));

function userEvent({
  type,
  publicMetadata,
}: {
  type: "user.created" | "user.updated";
  publicMetadata?: Record<string, unknown>;
}) {
  return {
    type,
    data: {
      id: "user_123",
      email_addresses: [{ email_address: "ada@example.com" }],
      first_name: "Ada",
      last_name: "Lovelace",
      public_metadata: publicMetadata ?? {},
    },
  };
}

async function postWebhook(event: unknown, rawBody = JSON.stringify(event)) {
  mocks.verify.mockReturnValue(event);
  const { POST } = await import("./route");
  return POST(
    new Request("http://localhost/api/webhooks/clerk", {
      method: "POST",
      body: rawBody,
    }),
  );
}

function lastCallArg(fn: {
  mock: { calls: Array<[Record<string, unknown>]> };
}) {
  const call = fn.mock.calls.at(-1);
  if (!call) throw new Error("expected the db mock to have been called");
  return call[0];
}

describe("POST /api/webhooks/clerk", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CLERK_WEBHOOK_SECRET", "whsec_test");
  });

  describe("user.updated", () => {
    it("does not downgrade a paying user to free on a profile update without tier metadata", async () => {
      const response = await postWebhook(userEvent({ type: "user.updated" }));

      expect(response.status).toBe(200);
      const payload = lastCallArg(mocks.set);
      expect(payload).toMatchObject({
        email: "ada@example.com",
        firstName: "Ada",
        lastName: "Lovelace",
      });
      expect(payload.tier).toBeUndefined();
    });

    it("leaves an existing user's balance untouched", async () => {
      await postWebhook(userEvent({ type: "user.updated" }));

      expect(lastCallArg(mocks.set)).not.toHaveProperty("creditsRemaining");
      expect(lastCallArg(mocks.set)).not.toHaveProperty("creditsIncluded");
    });

    it("ignores an invalid tier in public_metadata", async () => {
      await postWebhook(
        userEvent({
          type: "user.updated",
          publicMetadata: { tier: "enterprise" },
        }),
      );

      expect(lastCallArg(mocks.set).tier).toBeUndefined();
    });

    it("ignores a valid-looking tier in public_metadata (Stripe is the source of truth)", async () => {
      await postWebhook(
        userEvent({ type: "user.updated", publicMetadata: { tier: "ultra" } }),
      );

      expect(lastCallArg(mocks.set).tier).toBeUndefined();
    });
  });

  describe("user.created", () => {
    it("answers Clerk only after the welcome email has settled", async () => {
      let finishEmail = () => {};
      mocks.sendWelcomeEmail.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishEmail = resolve;
          }),
      );
      let answered = false;

      const answer = postWebhook(userEvent({ type: "user.created" })).then(
        (response) => {
          answered = true;
          return response;
        },
      );
      await vi.waitFor(() =>
        expect(mocks.sendWelcomeEmail).toHaveBeenCalledTimes(1),
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(answered).toBe(false);

      finishEmail();
      expect((await answer).status).toBe(200);
    });

    it("always starts new users on the free tier, ignoring public_metadata", async () => {
      const response = await postWebhook(
        userEvent({
          type: "user.created",
          publicMetadata: { tier: "enterprise" },
        }),
      );

      expect(response.status).toBe(200);
      expect(lastCallArg(mocks.values)).toMatchObject({
        id: "user_123",
        email: "ada@example.com",
        tier: "free",
      });
    });

    it("acknowledges a redelivered user.created without a second user or welcome email", async () => {
      mocks.inserted.mockResolvedValueOnce([]);

      const response = await postWebhook(userEvent({ type: "user.created" }));

      expect(response.status).toBe(200);
      expect(mocks.sendWelcomeEmail).not.toHaveBeenCalled();
    });

    it("logs the new user by id, never by email address", async () => {
      await postWebhook(userEvent({ type: "user.created" }));
      await postWebhook(userEvent({ type: "user.updated" }));

      expect(JSON.stringify(mocks.logger.info.mock.calls)).not.toContain(
        "ada@example.com",
      );
      expect(mocks.logger.info).toHaveBeenCalledWith(
        { userId: "user_123" },
        "User created from webhook",
      );
    });

    it("gives a new user the Free grant of 7 Credits", async () => {
      await postWebhook(userEvent({ type: "user.created" }));

      expect(lastCallArg(mocks.values).creditsRemaining).toBe(7);
    });

    it("records the Free grant's included Credits, so the usage bar has a total", async () => {
      await postWebhook(userEvent({ type: "user.created" }));

      expect(lastCallArg(mocks.values).creditsIncluded).toBe(
        TIER_CONFIG.free.credits,
      );
    });

    it("creates the same tier, balance and included Credits as sign-in sync", async () => {
      await postWebhook(userEvent({ type: "user.created" }));
      const fromWebhook = lastCallArg(mocks.values);

      const { ensureDbUser } = await import("@/lib/db/user");
      await ensureDbUser();
      const fromSignInSync = lastCallArg(mocks.values);

      expect({
        tier: fromWebhook.tier,
        creditsRemaining: fromWebhook.creditsRemaining,
        creditsIncluded: fromWebhook.creditsIncluded,
      }).toEqual({
        tier: fromSignInSync.tier,
        creditsRemaining: fromSignInSync.creditsRemaining,
        creditsIncluded: fromSignInSync.creditsIncluded,
      });
    });
  });

  it("verifies the signature over the body exactly as Clerk sent it", async () => {
    const rawBody =
      '{"data": {"id": "sess_123"}, "type": "session.created", "amount": 1.0}';

    await postWebhook(
      { type: "session.created", data: { id: "sess_123" } },
      rawBody,
    );

    expect(mocks.verify).toHaveBeenCalledWith(rawBody, expect.any(Object));
  });

  it("deletes the user on user.deleted", async () => {
    const response = await postWebhook({
      type: "user.deleted",
      data: { id: "user_123", deleted: true },
    });

    expect(response.status).toBe(200);
    expect(mocks.deleteWhere).toHaveBeenCalledTimes(1);
  });

  it("acknowledges event types it does not handle without touching the db", async () => {
    const response = await postWebhook({
      type: "session.created",
      data: { id: "sess_123" },
    });

    expect(response.status).toBe(200);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("rejects a verified payload that does not match the expected shape", async () => {
    const response = await postWebhook({
      type: "user.updated",
      data: { id: 42 },
    });

    expect(response.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
