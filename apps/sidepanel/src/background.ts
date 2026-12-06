import { createClerkClient } from "@clerk/chrome-extension/background";
import { toolExecutors } from "./lib/agent/tools";
import { debuggerManager } from "./lib/agent/debugger-manager";
import { snapshotManager } from "./lib/agent/snapshot-manager";
import { logger } from "./lib/logger";
import {
  type ExtensionMessage,
  type Reply,
  type ResponseTo,
  parseExtensionMessage,
  sendToTab,
} from "./lib/extension-messages";

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

if (!publishableKey) {
  logger.error("Background", "VITE_CLERK_PUBLISHABLE_KEY is not set");
}

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) =>
    logger.error("Background", "Failed to set sidepanel behavior:", error),
  );

chrome.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
  const message = parseExtensionMessage(raw);

  switch (message?.type) {
    case "GET_AUTH_TOKEN":
      replyWithAuthToken(sendResponse);
      return true;

    case "OPEN_SIDE_PANEL": {
      const reply: Reply<"OPEN_SIDE_PANEL"> = sendResponse;
      if (sender.tab?.id) {
        chrome.sidePanel
          .open({ tabId: sender.tab.id, windowId: sender.tab.windowId })
          .catch((err) =>
            logger.error("Background", "Failed to open side panel:", err),
          );
      }
      reply({ success: true });
      return true;
    }

    case "EXECUTE_TOOL":
      void handleToolExecution({ request: message, sendResponse });
      return true;

    case "AGENT_ABORT": {
      const reply: Reply<"AGENT_ABORT"> = sendResponse;
      logger.log("Background", "Agent abort requested");

      void chrome.tabs
        .query({ active: true, currentWindow: true })
        .then(([tab]) => {
          if (tab?.id) {
            sendToTab({
              tabId: tab.id,
              message: { type: "AGENT_INACTIVE" },
            }).catch(() => {});
          }
        });

      reply({ success: true });
      return true;
    }

    case "AGENT_ACTIVE":
    case "AGENT_INACTIVE":
    case "SIGN_OUT":
    case undefined:
      return false;

    default: {
      const _exhaustive: never = message;
      return _exhaustive;
    }
  }
});

function replyWithAuthToken(reply: Reply<"GET_AUTH_TOKEN">): void {
  createClerkClient({ publishableKey })
    .then((clerk) => {
      if (!clerk.session) {
        logger.log("Background", "No active session");
        reply({ token: null });
        return;
      }
      return clerk.session.getToken();
    })
    .then((token) => {
      if (token !== undefined) {
        reply({ token });
      }
    })
    .catch(() => {
      reply({ token: null });
    });
}

async function handleToolExecution({
  request,
  sendResponse,
}: {
  request: Extract<ExtensionMessage, { type: "EXECUTE_TOOL" }>;
  sendResponse: Reply<"EXECUTE_TOOL">;
}): Promise<void> {
  const { toolName, toolInput, requestId } = request;
  const startTime = Date.now();

  logger.log("Background", `Executing tool: ${toolName}`, toolInput);

  const executor = toolExecutors[toolName];
  if (!executor) {
    const response: ResponseTo["EXECUTE_TOOL"] = {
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

    const response: ResponseTo["EXECUTE_TOOL"] = {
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

    const response: ResponseTo["EXECUTE_TOOL"] = {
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
