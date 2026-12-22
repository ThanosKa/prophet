import type { MessageParam } from "@anthropic-ai/sdk/resources/messages";
import {
  LEGACY_MAX_AGENT_TURNS,
  MAX_AGENT_TURNS,
  RUN_BUDGET_TOKENS,
  type AgentTurn,
  type RunEnd,
} from "@prophet/shared/schemas/agent";

export const LAST_TURN_NOTICE =
  "This is the last Turn of this Run. Do not call any tools now. " +
  "Reply to the user with a short summary of what you did and what is left to do, " +
  'and tell them they can say "continue" to carry on from here.';

export function lastTurnReason({
  runTurns,
  hasRunId,
  estimatedPromptTokens,
}: {
  runTurns: AgentTurn[];
  hasRunId: boolean;
  estimatedPromptTokens: number;
}): RunEnd | null {
  const newest = runTurns.at(-1);
  if (!newest || newest.toolResults.length === 0) return null;
  if (runTurns.length >= MAX_AGENT_TURNS - 1) return "turn_limit";
  if (!hasRunId && runTurns.length >= LEGACY_MAX_AGENT_TURNS - 1)
    return "turn_limit";
  if (estimatedPromptTokens >= RUN_BUDGET_TOKENS) return "run_budget";
  return null;
}

export function withLastTurnNotice(messages: MessageParam[]): MessageParam[] {
  const newest = messages.at(-1);
  if (newest?.role === "system" && typeof newest.content === "string") {
    return [
      ...messages.slice(0, -1),
      { role: "system", content: `${newest.content}\n\n${LAST_TURN_NOTICE}` },
    ];
  }
  return [...messages, { role: "system", content: LAST_TURN_NOTICE }];
}
