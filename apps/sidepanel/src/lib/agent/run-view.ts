import type { Message } from "@prophet/shared/types";
import type { ToolCallView } from "@/components/chat/tool-call-collapsible";
import type { AgentRunEvent } from "@/lib/agent/agent-loop";
import { USER_FACING_TEXT, type ErrorInfo } from "@/lib/user-facing-errors";
import { isRecord } from "@/lib/utils";

export type TextPart = {
  type: "text";
  text: string;
};

export type ToolPart = {
  type: "tool";
  toolCallId: string;
  toolName: string;
  state: "executing" | "completed" | "error";
  input?: Record<string, unknown>;
  output?: string;
  error?: string;
};

export type MessagePart = TextPart | ToolPart;

export type ToolPartView = {
  id: string;
  name: string;
  input: Record<string, unknown>;
  result?: string;
  isError: boolean;
};

export function toolPartView(part: ToolPart): ToolPartView {
  return {
    id: part.toolCallId,
    name: part.toolName,
    input: part.input ?? {},
    result: part.output ?? part.error,
    isError: part.state === "error",
  };
}

export type StoredMessage = Message & {
  toolCalls?: ToolPartView[];
  parts?: MessagePart[];
};

type AssistantMessage = StoredMessage & { parts: MessagePart[] };

export type ContextUsage = {
  contextTokens: number;
  contextInputTokens: number;
  contextOutputTokens: number;
  contextReasoningTokens: number;
  contextCachedInputTokens: number;
};

export type RunError = {
  error: string;
  errorInfo: ErrorInfo;
  retryAfter: number | null;
  remaining: number | null;
};

export type RunOutcome = "pending" | "succeeded" | "cut_short";

export type RunView = {
  user: StoredMessage;
  assistant: AssistantMessage;
  error: RunError | null;
  notice: string | null;
  currentToolCall: ToolCallView | null;
  contextUsage: ContextUsage | null;
  outcome: RunOutcome;
};

export function startRunView({
  chatId,
  userMessageId,
  assistantMessageId,
  content,
  hasImage,
  createdAt,
}: {
  chatId: string;
  userMessageId: string;
  assistantMessageId: string;
  content: string;
  hasImage: boolean;
  createdAt: Date;
}): RunView {
  return {
    user: {
      id: userMessageId,
      chatId,
      role: "user",
      content: hasImage ? `${content}\n[Image attached]` : content,
      createdAt,
    },
    assistant: {
      id: assistantMessageId,
      chatId,
      role: "assistant",
      content: "",
      createdAt,
      parts: [],
    },
    error: null,
    notice: null,
    currentToolCall: null,
    contextUsage: null,
    outcome: "pending",
  };
}

function appendText({
  message,
  delta,
}: {
  message: AssistantMessage;
  delta: string;
}): AssistantMessage {
  const { parts } = message;
  const last = parts.at(-1);
  if (last?.type === "text") {
    return {
      ...message,
      content: message.content + delta,
      parts: [...parts.slice(0, -1), { type: "text", text: last.text + delta }],
    };
  }
  const text = parts.length > 0 ? `\n${delta}` : delta;
  return {
    ...message,
    content: message.content + text,
    parts: [...parts, { type: "text", text }],
  };
}

function withToolParts({
  message,
  parts,
}: {
  message: AssistantMessage;
  parts: MessagePart[];
}): AssistantMessage {
  const settled = parts.filter(
    (p): p is ToolPart => p.type === "tool" && p.state !== "executing",
  );
  return {
    ...message,
    parts,
    toolCalls: settled.length > 0 ? settled.map(toolPartView) : undefined,
  };
}

function settleTool({
  message,
  toolCallId,
  settle,
}: {
  message: AssistantMessage;
  toolCallId: string;
  settle: (part: ToolPart) => ToolPart;
}): AssistantMessage {
  return withToolParts({
    message,
    parts: message.parts.map((p) =>
      p.type === "tool" && p.toolCallId === toolCallId ? settle(p) : p,
    ),
  });
}

const finish = (outcome: RunOutcome): RunOutcome =>
  outcome === "cut_short" ? outcome : "succeeded";

export function reduceRunView(view: RunView, event: AgentRunEvent): RunView {
  const { assistant } = view;
  switch (event.type) {
    case "content_delta":
      return event.delta
        ? {
            ...view,
            assistant: appendText({ message: assistant, delta: event.delta }),
          }
        : view;

    case "thinking_delta":
      return event.delta
        ? {
            ...view,
            assistant: {
              ...assistant,
              thinkingContent: (assistant.thinkingContent ?? "") + event.delta,
            },
          }
        : view;

    case "tool_call_start": {
      const input = isRecord(event.params) ? event.params : undefined;
      return {
        ...view,
        currentToolCall: {
          id: event.toolCallId,
          name: event.toolName,
          input: input ?? {},
        },
        assistant: withToolParts({
          message: assistant,
          parts: [
            ...assistant.parts,
            {
              type: "tool",
              toolCallId: event.toolCallId,
              toolName: event.toolName,
              state: "executing",
              input,
            },
          ],
        }),
      };
    }

    case "tool_call_complete":
      return {
        ...view,
        currentToolCall: null,
        assistant: settleTool({
          message: assistant,
          toolCallId: event.toolCallId,
          settle: (part) => ({
            ...part,
            state: "completed",
            output: typeof event.result === "string" ? event.result : undefined,
          }),
        }),
      };

    case "tool_call_error":
      return {
        ...view,
        currentToolCall: null,
        assistant: settleTool({
          message: assistant,
          toolCallId: event.toolCallId,
          settle: (part) => ({ ...part, state: "error", error: event.error }),
        }),
      };

    case "metrics_update": {
      const { metrics } = event;
      return {
        ...view,
        assistant: {
          ...assistant,
          inputTokens: (assistant.inputTokens ?? 0) + metrics.inputTokens,
          outputTokens: (assistant.outputTokens ?? 0) + metrics.outputTokens,
        },
        contextUsage: {
          contextTokens: metrics.inputTokens + metrics.outputTokens,
          contextInputTokens: metrics.inputTokens,
          contextOutputTokens: metrics.outputTokens,
          contextReasoningTokens: 0,
          contextCachedInputTokens: metrics.cacheReadInputTokens ?? 0,
        },
      };
    }

    case "execution_complete":
      return {
        ...view,
        outcome: finish(view.outcome),
        assistant: {
          ...assistant,
          inputTokens: event.metrics.inputTokens,
          outputTokens: event.metrics.outputTokens,
        },
      };

    case "done":
      return { ...view, outcome: finish(view.outcome) };

    case "output_truncated":
      return {
        ...view,
        outcome: "cut_short",
        notice: event.reducedForBalance
          ? USER_FACING_TEXT.truncatedLowBalance
          : USER_FACING_TEXT.truncated,
      };

    case "run_notice":
      return { ...view, outcome: "cut_short", notice: event.message };

    case "error": {
      const { details } = event;
      return {
        ...view,
        outcome: "cut_short",
        error: {
          error: event.error || USER_FACING_TEXT.generic,
          errorInfo: {
            code: event.code,
            pricingUrl: details?.pricingUrl,
            suggestedModel: details?.suggestedModel,
            suggestDisableThinking: details?.suggestDisableThinking,
            canUpgrade: details?.canUpgrade,
          },
          retryAfter: details?.retryAfter ?? view.error?.retryAfter ?? null,
          remaining: details?.remaining ?? view.error?.remaining ?? null,
        },
      };
    }

    case "session_created":
    case "session_resumed":
    case "web_search_start":
    case "web_search_results":
    case "web_search_error":
    case "citations":
      return view;

    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
}
