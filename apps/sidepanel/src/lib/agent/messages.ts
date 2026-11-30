import type { ToolExecutionResult, AgentLoopEvent } from "./types";

export type ExecuteToolRequest = {
  type: "EXECUTE_TOOL";
  toolName: string;
  toolInput: Record<string, unknown>;
  requestId: string;
};

export type StartAgentLoopRequest = {
  type: "START_AGENT_LOOP";
  chatId: string;
  userMessage: string;
  model: string;
  image?: {
    base64: string;
    mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  };
};

export type GetAgentStateRequest = {
  type: "GET_AGENT_STATE";
};

export type StopAgentLoopRequest = {
  type: "STOP_AGENT_LOOP";
};

export type SubscribeAgentEventsRequest = {
  type: "SUBSCRIBE_AGENT_EVENTS";
};

export type CloseAuthTabRequest = {
  type: "CLOSE_AUTH_TAB";
};

export type OpenSidePanelRequest = {
  type: "OPEN_SIDE_PANEL";
};

export type SidepanelToBackgroundMessage =
  | ExecuteToolRequest
  | StartAgentLoopRequest
  | GetAgentStateRequest
  | StopAgentLoopRequest
  | SubscribeAgentEventsRequest
  | CloseAuthTabRequest
  | OpenSidePanelRequest;

export type ToolExecutionResponse = {
  type: "TOOL_RESULT";
  requestId: string;
  success: boolean;
  result?: ToolExecutionResult;
  error?: string;
};

export type AgentEventMessage = {
  type: "AGENT_EVENT";
  event: AgentLoopEvent;
};

export type AgentStateResponse = {
  type: "AGENT_STATE";
  state: AgentState;
};

export type BackgroundToSidepanelMessage =
  | ToolExecutionResponse
  | AgentEventMessage
  | AgentStateResponse;

export type AgentActiveRequest = {
  type: "AGENT_ACTIVE";
};

export type AgentInactiveRequest = {
  type: "AGENT_INACTIVE";
};

export type BackgroundToContentMessage =
  | AgentActiveRequest
  | AgentInactiveRequest;

export type AgentState = {
  isRunning: boolean;
  chatId: string | null;
  model: string | null;
  currentToolExecution: {
    toolName: string;
    toolInput: unknown;
    startedAt: number;
  } | null;
  pendingEvents: AgentLoopEvent[];
  accumulatedContent: string;
  error: string | null;
};

export const DEFAULT_AGENT_STATE: AgentState = {
  isRunning: false,
  chatId: null,
  model: null,
  currentToolExecution: null,
  pendingEvents: [],
  accumulatedContent: "",
  error: null,
};

export function messageOfType(type: string) {
  return (msg: unknown): msg is { type: string } =>
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === type;
}

export function isExecuteToolRequest(msg: unknown): msg is ExecuteToolRequest {
  return (
    messageOfType("EXECUTE_TOOL")(msg) &&
    "toolName" in msg &&
    typeof msg.toolName === "string" &&
    "toolInput" in msg &&
    typeof msg.toolInput === "object" &&
    msg.toolInput !== null &&
    "requestId" in msg &&
    typeof msg.requestId === "string"
  );
}

export function isStartAgentLoopRequest(
  msg: unknown,
): msg is StartAgentLoopRequest {
  return (
    messageOfType("START_AGENT_LOOP")(msg) &&
    "chatId" in msg &&
    typeof msg.chatId === "string" &&
    "userMessage" in msg &&
    typeof msg.userMessage === "string" &&
    "model" in msg &&
    typeof msg.model === "string" &&
    (!("image" in msg) ||
      msg.image === undefined ||
      (typeof msg.image === "object" && msg.image !== null))
  );
}

export function isGetAgentStateRequest(
  msg: unknown,
): msg is GetAgentStateRequest {
  return messageOfType("GET_AGENT_STATE")(msg);
}

export function isStopAgentLoopRequest(
  msg: unknown,
): msg is StopAgentLoopRequest {
  return messageOfType("STOP_AGENT_LOOP")(msg);
}

const AGENT_LOOP_EVENT_TYPES: Record<AgentLoopEvent["type"], true> = {
  session_created: true,
  session_resumed: true,
  content_delta: true,
  thinking_delta: true,
  tool_call_start: true,
  tool_call_complete: true,
  tool_call_error: true,
  web_search_start: true,
  web_search_results: true,
  web_search_error: true,
  citations: true,
  metrics_update: true,
  execution_complete: true,
  error: true,
  done: true,
};

function isAgentLoopEvent(value: unknown): value is AgentLoopEvent {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    typeof value.type === "string" &&
    Object.hasOwn(AGENT_LOOP_EVENT_TYPES, value.type)
  );
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isToolExecution(
  value: unknown,
): value is AgentState["currentToolExecution"] {
  return (
    value === null ||
    (typeof value === "object" &&
      "toolName" in value &&
      typeof value.toolName === "string" &&
      "startedAt" in value &&
      typeof value.startedAt === "number")
  );
}

function isAgentState(value: unknown): value is AgentState {
  return (
    typeof value === "object" &&
    value !== null &&
    "isRunning" in value &&
    typeof value.isRunning === "boolean" &&
    "chatId" in value &&
    isStringOrNull(value.chatId) &&
    "model" in value &&
    isStringOrNull(value.model) &&
    "currentToolExecution" in value &&
    isToolExecution(value.currentToolExecution) &&
    "pendingEvents" in value &&
    Array.isArray(value.pendingEvents) &&
    value.pendingEvents.every(isAgentLoopEvent) &&
    "accumulatedContent" in value &&
    typeof value.accumulatedContent === "string" &&
    "error" in value &&
    isStringOrNull(value.error)
  );
}

export function isAgentEventMessage(msg: unknown): msg is AgentEventMessage {
  return (
    messageOfType("AGENT_EVENT")(msg) &&
    "event" in msg &&
    isAgentLoopEvent(msg.event)
  );
}

export function isAgentStateResponse(msg: unknown): msg is AgentStateResponse {
  return (
    messageOfType("AGENT_STATE")(msg) &&
    "state" in msg &&
    isAgentState(msg.state)
  );
}

/** The `type` field of a message from `chrome.runtime`, or `undefined`. */
export function getMessageType(msg: unknown): unknown {
  return typeof msg === "object" && msg !== null && "type" in msg
    ? msg.type
    : undefined;
}

/** The token in a reply to `GET_AUTH_TOKEN`; `undefined` unless it is a string. */
export function authTokenFrom(response: unknown): string | undefined {
  return typeof response === "object" &&
    response !== null &&
    "token" in response &&
    typeof response.token === "string"
    ? response.token
    : undefined;
}

/** Whether a reply to `STOP_AGENT_LOOP` or similar reports `success: true`. */
export function isSuccessResponse(response: unknown): boolean {
  return (
    typeof response === "object" &&
    response !== null &&
    "success" in response &&
    response.success === true
  );
}
