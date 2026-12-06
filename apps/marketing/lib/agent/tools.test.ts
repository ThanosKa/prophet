import { describe, it, expect } from "vitest";
import { AGENT_TOOLS } from "./tools";

describe("AGENT_TOOLS", () => {
  it("sends the same tool list bytes, which open the cached prompt prefix", async () => {
    await expect(JSON.stringify(AGENT_TOOLS)).toMatchFileSnapshot(
      "./__golden__/agent-tools.json.txt",
    );
  });
});
