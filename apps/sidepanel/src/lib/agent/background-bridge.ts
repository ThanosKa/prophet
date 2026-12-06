import type { ToolExecutionResult } from "./types";
import type { ToolExecutionResponse } from "./messages";

export async function executeToolViaBackground({
  toolName,
  toolInput,
}: {
  toolName: string;
  toolInput: Record<string, unknown>;
}): Promise<ToolExecutionResult> {
  const requestId = crypto.randomUUID();

  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      {
        type: "EXECUTE_TOOL",
        toolName,
        toolInput,
        requestId,
      },
      (response: ToolExecutionResponse) => {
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
