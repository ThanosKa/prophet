import type {
  ContentBlock,
  ContentBlockParam,
  ToolUnion,
} from "@anthropic-ai/sdk/resources/messages";
import {
  CLAUDE_MODELS,
  type CurrentAgentModel,
} from "@prophet/shared/schemas/agent";
import { AGENT_MAX_TOKENS } from "./system-prompt";

export const WEB_SEARCH_TOOL_TYPE = "web_search_20250305" as const;

export const WEB_SEARCH_MAX_USES = 5;

export const WEB_SEARCH_TOOL: ToolUnion = {
  type: WEB_SEARCH_TOOL_TYPE,
  name: "web_search",
  max_uses: WEB_SEARCH_MAX_USES,
};

export function isWebSearchEnabled(): boolean {
  return process.env.ENABLE_WEB_SEARCH === "true";
}

export function shouldUseWebSearch(requested: boolean): boolean {
  return requested && isWebSearchEnabled();
}

export function buildAgentTools({
  clientTools,
  enableWebSearch,
}: {
  clientTools: ToolUnion[];
  enableWebSearch: boolean;
}): ToolUnion[] {
  return shouldUseWebSearch(enableWebSearch)
    ? [...clientTools, WEB_SEARCH_TOOL]
    : clientTools;
}

const THINKING_HEADROOM_TOKENS = 8000;

export const AGENT_TURN_MAX_TOKENS = 16000;

export function buildThinkingConfig(
  enableThinking: boolean,
): { type: "adaptive"; display: "summarized" } | null {
  return enableThinking ? { type: "adaptive", display: "summarized" } : null;
}

export function buildOutputConfig({
  model,
  enableThinking,
}: {
  model: CurrentAgentModel;
  enableThinking: boolean;
}): { effort: "low" | "medium" } | null {
  if (!enableThinking) return { effort: "low" };
  return model === CLAUDE_MODELS.HAIKU ? null : { effort: "medium" };
}

export function getAgentMinTokens(enableThinking: boolean): number {
  return enableThinking
    ? THINKING_HEADROOM_TOKENS + AGENT_MAX_TOKENS
    : AGENT_MAX_TOKENS;
}

export function toEchoableContent(blocks: ContentBlock[]): ContentBlockParam[] {
  return blocks.flatMap((block): ContentBlockParam[] => {
    if (
      block.type === "thinking" ||
      block.type === "redacted_thinking" ||
      block.type === "text" ||
      block.type === "tool_use" ||
      block.type === "server_tool_use" ||
      block.type === "web_search_tool_result"
    ) {
      return [block];
    }
    return [];
  });
}
