import type { ToolName } from "@prophet/shared/schemas/agent";

export type WebSearchSource = {
  url: string;
  title: string;
  pageAge?: string | null;
};

export type WebSearchCitationRef = {
  url: string;
  title: string;
  citedText: string;
};

export type ToolDefinition = {
  name: ToolName;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
  };
};

export type AgentMetrics = {
  inputTokens: number;
  cacheCreationInputTokens?: number;
  cacheReadInputTokens?: number;
  outputTokens: number;
  costCents?: number;
  durationMs?: number;
  webSearchRequests?: number;
  webSearchCostCents?: number;
};

export type AgentStatus =
  | "idle"
  | "submitted"
  | "streaming"
  | "executing_tools"
  | "error";

export type AgentLoopEvent =
  | { type: "session_created"; sessionId: string }
  | { type: "session_resumed"; sessionId: string; itemCount: number }
  | { type: "content_delta"; delta: string }
  | { type: "thinking_delta"; delta: string }
  | {
      type: "tool_call_start";
      toolName: ToolName;
      params: unknown;
      toolCallId: string;
    }
  | {
      type: "tool_call_complete";
      toolName: ToolName;
      result: unknown;
      toolCallId: string;
    }
  | {
      type: "tool_call_error";
      toolName: ToolName;
      error: string;
      toolCallId: string;
    }
  | { type: "web_search_start"; toolUseId: string; query: string }
  | {
      type: "web_search_results";
      toolUseId: string;
      sources: WebSearchSource[];
    }
  | { type: "web_search_error"; toolUseId: string; errorCode: string }
  | { type: "citations"; citations: WebSearchCitationRef[] }
  | { type: "metrics_update"; metrics: AgentMetrics }
  | { type: "execution_complete"; finalOutput: string; metrics: AgentMetrics }
  | {
      type: "error";
      error: string;
      code?: string;
      details?: {
        pricingUrl?: string;
        retryAfter?: number;
        remaining?: number;
      };
    }
  | {
      type: "done";
      usage?: {
        inputTokens: number;
        cacheCreationInputTokens?: number;
        cacheReadInputTokens?: number;
        outputTokens: number;
        costCents?: number;
        webSearchRequests?: number;
        webSearchCostCents?: number;
      };
    };

export type AgentEvent = AgentLoopEvent;

export type AgentMessage = {
  id: string;
  chatId: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolCall[];
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  costCents?: number;
  createdAt: Date;
};

export type ToolCall = {
  id: string;
  name: ToolName;
  input: Record<string, unknown>;
  result?: string;
  isError?: boolean;
  durationMs?: number;
};

export type SnapshotNode = {
  uid: string;
  role: string;
  name: string;
  value?: string;
  tagName?: string;
  focused?: boolean;
  disabled?: boolean;
  checked?: boolean;
  selected?: boolean;
  backendDOMNodeId?: number;
  children: SnapshotNode[];
};

export type Snapshot = {
  root: SnapshotNode;
  tabId: number;
  url: string;
  title: string;
  timestamp: number;
};

export type ScreenshotResult = {
  base64: string;
  mimeType: "image/png" | "image/jpeg";
  width: number;
  height: number;
};

export type PageContent = {
  url: string;
  title: string;
  text: string;
  html?: string;
};

export type ScrollDirection =
  | "up"
  | "down"
  | "left"
  | "right"
  | "top"
  | "bottom";

export type ToolExecutionResult = {
  success: boolean;
  data?: unknown;
  error?: string;
  durationMs?: number;
};
