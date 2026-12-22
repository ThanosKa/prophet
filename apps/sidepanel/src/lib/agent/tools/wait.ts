import { cdpCommander } from "@/lib/agent/cdp-commander";
import { evaluateResultSchema } from "@/lib/agent/cdp-results";
import { type ToolExecutionResult } from "@/lib/agent/types";
import type { ToolInput } from "@prophet/shared/schemas/tool-catalogue";
import { activeTabTool, waitForLoadUnlessComplete } from "./tab-tool";

const MAX_TIMEOUT_MS = 30000;
const DEFAULT_TIMEOUT_MS = 10000;

export const waitForSelector = activeTabTool<ToolInput<"wait_for_selector">>({
  failure: "Failed to wait for selector",
  run: async ({ input, tab }) => {
    const timeout = Math.min(
      input.timeout || DEFAULT_TIMEOUT_MS,
      MAX_TIMEOUT_MS,
    );
    const escapedSelector = input.selector
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'");
    const checkVisible = input.visible;

    const result = evaluateResultSchema.parse(
      await cdpCommander.sendCommand(
        tab.id,
        "Runtime.evaluate",
        {
          expression: `
          new Promise((resolve, reject) => {
            const checkElement = () => {
              const el = document.querySelector('${escapedSelector}');
              if (!el) return null;
              
              if (${checkVisible}) {
                const rect = el.getBoundingClientRect();
                if (rect.width === 0 || rect.height === 0) return null;
                const style = window.getComputedStyle(el);
                if (style.visibility === 'hidden' || style.display === 'none') return null;
              }
              
              return el;
            };

            // Check immediately first
            if (checkElement()) {
              resolve({ found: true, immediate: true });
              return;
            }

            // Set up MutationObserver
            const observer = new MutationObserver(() => {
              if (checkElement()) {
                observer.disconnect();
                resolve({ found: true, immediate: false });
              }
            });

            observer.observe(document.body, {
              childList: true,
              subtree: true,
              attributes: true,
              attributeFilter: ['style', 'class', 'hidden']
            });

            // Timeout handler
            setTimeout(() => {
              observer.disconnect();
              reject(new Error('Timeout waiting for selector: ${escapedSelector}'));
            }, ${timeout});
          })
        `,
          awaitPromise: true,
          returnByValue: true,
        },
        timeout + 1000,
      ),
    );

    if (result.exceptionDetails) {
      return {
        error:
          result.exceptionDetails.exception?.description?.split("\n")[0] ||
          result.exceptionDetails.text ||
          "Timeout waiting for selector",
      };
    }

    return {
      data: `Element '${input.selector}' found${input.visible ? " and visible" : ""}`,
    };
  },
});

export const waitForNavigation = activeTabTool<
  ToolInput<"wait_for_navigation">
>({
  failure: "Failed to wait for navigation",
  run: async ({ input, tab }) => {
    const timeout = Math.min(input.timeout || MAX_TIMEOUT_MS, MAX_TIMEOUT_MS);

    const outcome = await waitForLoadUnlessComplete({
      tabId: tab.id,
      timeoutMs: timeout,
    });
    if (outcome === "already_loaded") {
      return { data: "Page already loaded" };
    }
    if (outcome === "timed_out") {
      return { error: "Timeout waiting for navigation" };
    }
    return { data: "Navigation complete" };
  },
});

export async function waitForTimeout(
  input: ToolInput<"wait_for_timeout">,
): Promise<ToolExecutionResult> {
  const startTime = Date.now();
  const timeout = Math.min(input.ms, MAX_TIMEOUT_MS);

  await new Promise((resolve) => setTimeout(resolve, timeout));

  return {
    success: true,
    data: `Waited ${timeout}ms`,
    durationMs: Date.now() - startTime,
  };
}
