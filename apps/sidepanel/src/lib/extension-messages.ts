import type { ToolExecutionResult } from "./agent/types";

export type ExtensionMessage =
  | {
      type: "EXECUTE_TOOL";
      toolName: string;
      toolInput: Record<string, unknown>;
      requestId: string;
    }
  | { type: "GET_AUTH_TOKEN" }
  | { type: "AGENT_ABORT" }
  | { type: "AGENT_ACTIVE" }
  | { type: "AGENT_INACTIVE" }
  | { type: "SIGN_OUT" }
  | { type: "OPEN_SIDE_PANEL" };

type MessageType = ExtensionMessage["type"];
type MessageOf<T extends MessageType> = Extract<ExtensionMessage, { type: T }>;

export type ToolExecutionResponse = {
  type: "TOOL_RESULT";
  requestId: string;
  success: boolean;
  result?: ToolExecutionResult;
  error?: string;
};

type Success = { success: true };
type ContentResponse = Success | { success: false; error: string };

export type ResponseTo = {
  EXECUTE_TOOL: ToolExecutionResponse;
  GET_AUTH_TOKEN: { token: string | null };
  AGENT_ABORT: Success;
  OPEN_SIDE_PANEL: Success;
  AGENT_ACTIVE: ContentResponse;
  AGENT_INACTIVE: ContentResponse;
};

export type Reply<T extends keyof ResponseTo> = (
  response: ResponseTo[T],
) => void;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export function parseExtensionMessage(
  raw: unknown,
): ExtensionMessage | undefined {
  if (!isRecord(raw)) return undefined;
  const { type } = raw;
  switch (type) {
    case "EXECUTE_TOOL": {
      const { toolName, toolInput, requestId } = raw;
      return typeof toolName === "string" &&
        isRecord(toolInput) &&
        typeof requestId === "string"
        ? { type, toolName, toolInput, requestId }
        : undefined;
    }
    case "GET_AUTH_TOKEN":
    case "AGENT_ABORT":
    case "AGENT_ACTIVE":
    case "AGENT_INACTIVE":
    case "SIGN_OUT":
    case "OPEN_SIDE_PANEL":
      return { type };
    default:
      return undefined;
  }
}

export function sendToExtension(
  message: MessageOf<"AGENT_ABORT" | "SIGN_OUT" | "OPEN_SIDE_PANEL">,
): Promise<unknown> {
  return chrome.runtime.sendMessage(message);
}

export function sendToTab({
  tabId,
  message,
}: {
  tabId: number;
  message: MessageOf<"AGENT_ACTIVE" | "AGENT_INACTIVE">;
}): Promise<unknown> {
  return chrome.tabs.sendMessage(tabId, message);
}

const isAuthTokenResponse = (
  response: unknown,
): response is ResponseTo["GET_AUTH_TOKEN"] =>
  isRecord(response) &&
  (response.token === null || typeof response.token === "string");

export async function requestAuthToken(): Promise<string | undefined> {
  const message: MessageOf<"GET_AUTH_TOKEN"> = { type: "GET_AUTH_TOKEN" };
  const response: unknown = await chrome.runtime.sendMessage(message);
  return isAuthTokenResponse(response)
    ? (response.token ?? undefined)
    : undefined;
}

export function executeToolViaBackground({
  toolName,
  toolInput,
}: {
  toolName: string;
  toolInput: Record<string, unknown>;
}): Promise<ToolExecutionResult> {
  const message: MessageOf<"EXECUTE_TOOL"> = {
    type: "EXECUTE_TOOL",
    toolName,
    toolInput,
    requestId: crypto.randomUUID(),
  };

  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      message,
      (response: ResponseTo["EXECUTE_TOOL"] | undefined) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        if (!response) {
          reject(new Error("No response from background script"));
          return;
        }

        if (response.success && response.result) {
          resolve(response.result);
        } else {
          resolve({
            success: false,
            error: response.error || "Unknown error",
            durationMs: 0,
          });
        }
      },
    );
  });
}
