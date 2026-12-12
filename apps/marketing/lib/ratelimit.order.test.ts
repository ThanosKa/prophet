import { describe, it, expect, vi, beforeEach } from "vitest";

const limit = vi.hoisted(() => {
  process.env.UPSTASH_REDIS_REST_URL = "https://ratelimit.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "token";
  return vi.fn<(prefix: string, id: string) => Promise<unknown>>();
});

vi.mock("@upstash/redis", () => ({ Redis: class {} }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow() {
      return {};
    }
    private prefix: string;
    constructor({ prefix }: { prefix: string }) {
      this.prefix = prefix;
    }
    limit(id: string) {
      return limit(this.prefix, id);
    }
  },
}));
vi.mock("@/lib/cache", () => ({ getUserTier: vi.fn() }));

const { getUserTier } = await import("@/lib/cache");
const { checkRateLimit } = await import("./ratelimit");

const verdict = (success: boolean) => ({
  success,
  limit: 10,
  remaining: success ? 9 : 0,
  reset: 0,
  pending: Promise.resolve(),
});

const userChecks = () =>
  limit.mock.calls.filter(([prefix]) => prefix !== "ratelimit:global");

describe("checkRateLimit order", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("looks up the tier while the global check is still running", async () => {
    let finishGlobal = (_value: unknown) => {};
    limit.mockImplementation((prefix) =>
      prefix === "ratelimit:global"
        ? new Promise((resolve) => {
            finishGlobal = resolve;
          })
        : Promise.resolve(verdict(true)),
    );
    vi.mocked(getUserTier).mockResolvedValue("pro");

    const checked = checkRateLimit({ userId: "user_1", type: "chat" });
    await Promise.resolve();
    const tierAskedBeforeGlobalAnswered =
      vi.mocked(getUserTier).mock.calls.length;
    finishGlobal(verdict(true));

    expect(await checked).toMatchObject({ success: true });
    expect(tierAskedBeforeGlobalAnswered).toBe(1);
    expect(userChecks()).toEqual([["ratelimit:chat:pro", "user_1"]]);
  });

  it("spends no user quota and answers with the global limit when the global check rejects, even if the tier lookup fails", async () => {
    limit.mockResolvedValue(verdict(false));
    vi.mocked(getUserTier).mockRejectedValue(new Error("database down"));

    expect(await checkRateLimit({ userId: "user_1", type: "chat" })).toEqual({
      success: false,
      limit: 10,
      remaining: 0,
      reset: 0,
    });
    expect(userChecks()).toEqual([]);
  });

  it("still fails the request when the global check passes and the tier lookup fails", async () => {
    limit.mockResolvedValue(verdict(true));
    vi.mocked(getUserTier).mockRejectedValue(new Error("database down"));

    await expect(
      checkRateLimit({ userId: "user_1", type: "api" }),
    ).rejects.toThrow("database down");
    expect(userChecks()).toEqual([]);
  });
});
