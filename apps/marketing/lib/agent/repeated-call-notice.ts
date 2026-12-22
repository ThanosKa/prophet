import type { AgentTurn } from "@prophet/shared/schemas/agent";

const NOTICE_SOURCE = "Prophet noticed the following while you were working.";
const REPEATS_PER_NOTICE = 3;

function repeatedCallNotice({
  name,
  count,
}: {
  name: string;
  count: number;
}): string {
  return (
    `You've called ${name} with identical parameters ${count} times. ` +
    "The page state is likely not changing. Either try a different approach or tell the user what's blocking you."
  );
}

function awaitsServerToolResult(turn: AgentTurn): boolean {
  const answered = new Set(
    turn.content.flatMap((block) =>
      block.type === "web_search_tool_result" ? [block.tool_use_id] : [],
    ),
  );
  return turn.content.some(
    (block) => block.type === "server_tool_use" && !answered.has(block.id),
  );
}

export function repeatedCallNotices(
  runTurns: AgentTurn[],
): Array<string | null> {
  const seen = new Map<string, number>();
  return runTurns.map((turn) => {
    const results = new Map(
      turn.toolResults.map((result) => [result.tool_use_id, result.content]),
    );
    const notices = new Map<string, string>();
    for (const block of turn.content) {
      if (block.type !== "tool_use") continue;
      const result = results.get(block.id);
      if (result === undefined) continue;
      const key = JSON.stringify([block.name, block.input, result]);
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      if (count % REPEATS_PER_NOTICE === 0)
        notices.set(key, repeatedCallNotice({ name: block.name, count }));
    }
    if (notices.size === 0 || awaitsServerToolResult(turn)) return null;
    return [NOTICE_SOURCE, ...notices.values()].join("\n\n");
  });
}
