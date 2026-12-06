import { readFileSync } from "node:fs";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import {
  createTables,
  streamMock,
} from "@/app/api/agent/chat/route-test-harness";
import {
  GOLDEN_TURNS,
  captureTurn,
  goldenPath,
} from "@/app/api/agent/chat/turn-golden";

const { POST: devPost } = await import("./route");

const DEV_URL = "http://localhost:3000/api/agent/chat/dev";

beforeAll(createTables);
afterEach(() => vi.unstubAllEnvs());

const nothingCharged = `${JSON.stringify(
  {
    balance: { creditsRemaining: 1, purchasedCredits: 1000 },
    usageRecords: [],
    holdLog: [],
  },
  null,
  2,
)}\n`;

describe("the dev route runs production's Turn for free", () => {
  it.each(GOLDEN_TURNS.map((turn) => [turn.name, turn] as const))(
    "%s",
    async (_name, turn) => {
      vi.stubEnv("NODE_ENV", "development");

      const captured = await captureTurn({ turn, post: devPost, url: DEV_URL });

      const golden = (file: "response" | "anthropicRequest" | "runRecord") =>
        readFileSync(goldenPath({ turn, file }), "utf8");
      expect(captured.response).toBe(golden("response"));
      expect(captured.anthropicRequest).toBe(golden("anthropicRequest"));
      expect(captured.runRecord).toBe(golden("runRecord"));
      expect(captured.billing).toBe(nothingCharged);
    },
  );
});

describe("the dev route outside development", () => {
  it("answers 403 and calls no model", async () => {
    vi.clearAllMocks();
    vi.stubEnv("NODE_ENV", "production");

    const response = await devPost(
      new Request(DEV_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
          userMessage: "Hello",
        }),
      }),
    );

    expect(response.status).toBe(403);
    expect(streamMock).not.toHaveBeenCalled();
  });
});
