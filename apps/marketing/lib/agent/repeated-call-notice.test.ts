import { describe, it, expect } from "vitest";
import type { AgentTurn } from "@prophet/shared/schemas/agent";
import { buildAgentMessages } from "./conversation";
import { LAST_TURN_NOTICE, withLastTurnNotice } from "./last-turn";

const SOURCE = "Prophet noticed the following while you were working.";
const REPEAT =
  "You've called take_snapshot with identical parameters 3 times. " +
  "The page state is likely not changing. Either try a different approach or tell the user what's blocking you.";
const NOTICE = `${SOURCE}\n\n${REPEAT}`;

function snapshotTurn({
  id,
  result = "page snapshot",
}: {
  id: string;
  result?: string;
}): AgentTurn {
  return {
    content: [{ type: "tool_use", id, name: "take_snapshot", input: {} }],
    toolResults: [{ type: "tool_result", tool_use_id: id, content: result }],
  };
}

function build(runTurns: AgentTurn[]) {
  return buildAgentMessages({
    history: [{ role: "user", content: "Hi", toolCalls: null }],
    userMessage: undefined,
    image: undefined,
    runTurns,
  });
}

const systemMessages = (runTurns: AgentTurn[]) =>
  build(runTurns).filter((message) => message.role === "system");

const threeRepeats = ["a", "b", "c"].map((id) => snapshotTurn({ id }));

describe("the repeated-call notice", () => {
  it("follows the third identical call and result as a system message, and leaves the tool result alone", () => {
    expect(build(threeRepeats).slice(-2)).toEqual([
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "c", content: "page snapshot" },
        ],
      },
      { role: "system", content: NOTICE },
    ]);
    expect(systemMessages(threeRepeats)).toHaveLength(1);
  });

  it("keeps every earlier message as it was when the Run goes on", () => {
    const before = build(threeRepeats);
    const after = build([...threeRepeats, snapshotTurn({ id: "d" })]);

    expect(after.slice(0, before.length)).toEqual(before);
  });

  it("comes back on every third repeat, not after every tool result", () => {
    const turns = ["a", "b", "c", "d", "e", "f"].map((id) =>
      snapshotTurn({ id }),
    );

    expect(systemMessages(turns)).toEqual([
      { role: "system", content: NOTICE },
      { role: "system", content: NOTICE.replace("3 times", "6 times") },
    ]);
  });

  it("stays out when the results differ", () => {
    const turns = ["a", "b", "c"].map((id) =>
      snapshotTurn({ id, result: `page ${id}` }),
    );

    expect(systemMessages(turns)).toEqual([]);
  });

  it("does not repeat the warning an older extension build put in its result", () => {
    const [first, second] = threeRepeats;
    if (!first || !second) throw new Error("missing turns");
    const warned = snapshotTurn({
      id: "c",
      result: "[STUCK WARNING: You've called take_snapshot]\n\npage snapshot",
    });

    expect(systemMessages([first, second, warned])).toEqual([]);
  });

  it("sends one system message when two calls of a Turn repeat", () => {
    const turns = [1, 2, 3].map((n): AgentTurn => ({
      content: [
        { type: "tool_use", id: `s${n}`, name: "take_snapshot", input: {} },
        { type: "tool_use", id: `t${n}`, name: "list_tabs", input: {} },
      ],
      toolResults: [
        { type: "tool_result", tool_use_id: `s${n}`, content: "snapshot" },
        { type: "tool_result", tool_use_id: `t${n}`, content: "tabs" },
      ],
    }));

    expect(systemMessages(turns)).toEqual([
      {
        role: "system",
        content: `${NOTICE}\n\n${REPEAT.replace("take_snapshot", "list_tabs")}`,
      },
    ]);
  });

  it("waits while a web search of the Turn has no result yet", () => {
    const turns = threeRepeats.map((turn) => ({
      ...turn,
      content: [
        ...turn.content,
        {
          type: "server_tool_use" as const,
          id: "srvtoolu_1",
          name: "web_search" as const,
          input: { query: "x" },
        },
      ],
    }));

    expect(systemMessages(turns)).toEqual([]);
  });

  it("shares one system message with the last-Turn notice", () => {
    const messages = withLastTurnNotice(build(threeRepeats));

    expect(messages.filter((message) => message.role === "system")).toEqual([
      { role: "system", content: `${NOTICE}\n\n${LAST_TURN_NOTICE}` },
    ]);
  });
});
