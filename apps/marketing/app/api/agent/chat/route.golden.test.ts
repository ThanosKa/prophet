import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { AGENT_CHAT_URL, createTables, postRaw } from "./route-test-harness";
import {
  GOLDEN_TURNS,
  captureTurn,
  goldenPath,
  type GoldenFiles,
} from "./turn-golden";

beforeAll(createTables);
afterEach(() => vi.unstubAllEnvs());

const FILES: Array<keyof GoldenFiles> = [
  "response",
  "anthropicRequest",
  "runRecord",
  "billing",
  "logs",
];

describe("POST /api/agent/chat matches its golden files", () => {
  it.each(GOLDEN_TURNS.map((turn) => [turn.name, turn] as const))(
    "%s",
    async (_name, turn) => {
      const captured = await captureTurn({
        turn,
        post: postRaw,
        url: AGENT_CHAT_URL,
      });

      for (const file of FILES) {
        await expect(captured[file]).toMatchFileSnapshot(
          goldenPath({ turn, file }),
        );
      }
    },
  );
});
