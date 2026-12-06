import { createClerkClient } from "@clerk/chrome-extension/background";
import { toolExecutors } from "./lib/agent/tools";
import { debuggerManager } from "./lib/agent/debugger-manager";
import { snapshotManager } from "./lib/agent/snapshot-manager";
import { logger } from "./lib/logger";
import {
  type ExecuteToolRequest,
  type ToolExecutionResponse,
  isExecuteToolRequest,
  getMessageType,
} from "./lib/agent/messages";

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

if (!publishableKey) {
  logger.error("Background", "VITE_CLERK_PUBLISHABLE_KEY is not set");
}

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) =>
    logger.error("Background", "Failed to set sidepanel behavior:", error),
  );

chrome.runtime.onMessage.addListener(
  (message: unknown, sender, sendResponse) => {
    const messageType = getMessageType(message);

    if (messageType === "GET_AUTH_TOKEN") {
      createClerkClient({ publishableKey })
        .then((clerk) => {
          if (!clerk.session) {
            logger.log("Background", "No active session");
            sendResponse({ token: null });
            return;
          }
          return clerk.session.getToken();
        })
        .then((token) => {
          if (token !== undefined) {
            sendResponse({ token });
          }
        })
        .catch(() => {
          sendResponse({ token: null });
        });
      return true;
    }

    if (messageType === "OPEN_SIDE_PANEL") {
      if (sender.tab?.id) {
        chrome.sidePanel
          .open({ tabId: sender.tab.id, windowId: sender.tab.windowId })
          .catch((err) =>
            logger.error("Background", "Failed to open side panel:", err),
          );
      }
      sendResponse({ success: true });
      return true;
    }

    if (isExecuteToolRequest(message)) {
      void handleToolExecution({ request: message, sendResponse });
      return true;
    }

    if (messageType === "AGENT_ABORT") {
      logger.log("Background", "Agent abort requested");

      void chrome.tabs
        .query({ active: true, currentWindow: true })
        .then(([tab]) => {
          if (tab?.id) {
            chrome.tabs
              .sendMessage(tab.id, { type: "AGENT_INACTIVE" })
              .catch(() => {});
          }
        });

      sendResponse({ success: true });
      return true;
    }

    return false;
  },
);

async function handleToolExecution({
  request,
  sendResponse,
}: {
  request: ExecuteToolRequest;
  sendResponse: (response: ToolExecutionResponse) => void;
}): Promise<void> {
  const { toolName, toolInput, requestId } = request;
  const startTime = Date.now();

  logger.log("Background", `Executing tool: ${toolName}`, toolInput);

  const executor = toolExecutors[toolName];
  if (!executor) {
    const response: ToolExecutionResponse = {
      type: "TOOL_RESULT",
      requestId,
      success: false,
      error: `Unknown tool: ${toolName}`,
    };
    sendResponse(response);
    return;
  }

  try {
    const result = await executor(toolInput);
    const durationMs = Date.now() - startTime;

    logger.log(
      "Background",
      `Tool ${toolName} completed in ${durationMs}ms`,
      result.success,
    );

    const response: ToolExecutionResponse = {
      type: "TOOL_RESULT",
      requestId,
      success: true,
      result: {
        ...result,
        durationMs,
      },
    };

    sendResponse(response);
  } catch (error) {
    const durationMs = Date.now() - startTime;
    logger.error("Background", `Tool ${toolName} failed:`, error);

    const response: ToolExecutionResponse = {
      type: "TOOL_RESULT",
      requestId,
      success: false,
      error:
        error instanceof Error
          ? error.message
          : `Failed to execute tool: ${toolName}`,
      result: {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
        durationMs,
      },
    };

    sendResponse(response);
  }
}

chrome.tabs.onRemoved.addListener((tabId) => {
  debuggerManager.handleTabRemoved(tabId);
  snapshotManager.clearSnapshot(tabId);
});
