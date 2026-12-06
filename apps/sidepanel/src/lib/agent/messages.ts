import type { ToolExecutionResult } from "./types";

export type ExecuteToolRequest = {
  type: "EXECUTE_TOOL";
  toolName: string;
  toolInput: Record<string, unknown>;
  requestId: string;
};

export type OpenSidePanelRequest = {
  type: "OPEN_SIDE_PANEL";
};

export type ToolExecutionResponse = {
  type: "TOOL_RESULT";
  requestId: string;
  success: boolean;
  result?: ToolExecutionResult;
  error?: string;
};

function messageOfType(type: string) {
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

export function getMessageType(msg: unknown): unknown {
  return typeof msg === "object" && msg !== null && "type" in msg
    ? msg.type
    : undefined;
}

export function authTokenFrom(response: unknown): string | undefined {
  return typeof response === "object" &&
    response !== null &&
    "token" in response &&
    typeof response.token === "string"
    ? response.token
    : undefined;
}
