import type { ToolExecutionResult } from "@/lib/agent/types";
import type { ToolExecutor } from "./index";

export type NoInput = void | Record<string, unknown>;
export type ActiveTab = chrome.tabs.Tab & { id: number };
export type ToolOutcome = { data: unknown } | { error: string };

function isActiveTab(tab: chrome.tabs.Tab | undefined): tab is ActiveTab {
  return Boolean(tab?.id);
}

export function activeTabTool<Input>({
  failure,
  run,
}: {
  failure: string;
  run: (args: { input: Input; tab: ActiveTab }) => Promise<ToolOutcome>;
}): ToolExecutor<Input> {
  return async (input: Input): Promise<ToolExecutionResult> => {
    const startTime = Date.now();
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!isActiveTab(tab)) {
        return {
          success: false,
          error: "No active tab found",
          durationMs: Date.now() - startTime,
        };
      }
      const outcome = await run({ input, tab });
      if ("data" in outcome) {
        return {
          success: true,
          data: outcome.data,
          durationMs: Date.now() - startTime,
        };
      }
      return {
        success: false,
        error: outcome.error,
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : failure,
        durationMs: Date.now() - startTime,
      };
    }
  };
}

type TabLoad = "complete" | "timed_out";

export function unfinishedLoadNote({
  load,
  timeoutMs,
}: {
  load: TabLoad;
  timeoutMs: number;
}): string {
  if (load === "complete") return "";
  return `\n\n[Chrome had not reported the page as loaded after ${timeoutMs / 1000} seconds, so it may still be loading.]`;
}

function watchTabStatus(): {
  statusesOf: (tabId: number) => string[];
  waitFor: (args: { tabId: number; timeoutMs: number }) => Promise<TabLoad>;
  stop: () => void;
} {
  const seen = new Map<number, string[]>();
  let onComplete: ((tabId: number) => void) | undefined;
  const listener = (tabId: number, changeInfo: chrome.tabs.OnUpdatedInfo) => {
    if (!changeInfo.status) return;
    if (onComplete) {
      if (changeInfo.status === "complete") onComplete(tabId);
      return;
    }
    seen.set(tabId, [...(seen.get(tabId) ?? []), changeInfo.status]);
  };
  const stop = () => chrome.tabs.onUpdated.removeListener(listener);
  chrome.tabs.onUpdated.addListener(listener);

  return {
    statusesOf: (tabId) => seen.get(tabId) ?? [],
    stop,
    waitFor: ({ tabId, timeoutMs }) =>
      new Promise((resolve) => {
        const finish = (result: TabLoad) => {
          clearTimeout(timer);
          stop();
          resolve(result);
        };
        onComplete = (updatedTabId) => {
          if (updatedTabId === tabId) finish("complete");
        };
        const timer = setTimeout(() => finish("timed_out"), timeoutMs);
      }),
  };
}

export function waitForTabComplete({
  tabId,
  timeoutMs,
}: {
  tabId: number;
  timeoutMs: number;
}): Promise<TabLoad> {
  return watchTabStatus().waitFor({ tabId, timeoutMs });
}

export async function navigateAndWaitForLoad({
  tabId,
  timeoutMs,
  navigate,
}: {
  tabId: number;
  timeoutMs: number;
  navigate: () => Promise<unknown>;
}): Promise<TabLoad> {
  const watch = watchTabStatus();
  try {
    await navigate();
  } catch (error) {
    watch.stop();
    throw error;
  }
  const statuses = watch.statusesOf(tabId);
  if (statuses.includes("loading") && statuses.at(-1) === "complete") {
    watch.stop();
    return "complete";
  }
  return watch.waitFor({ tabId, timeoutMs });
}

export async function openTabAndWaitForLoad({
  timeoutMs,
  open,
}: {
  timeoutMs: number;
  open: () => Promise<chrome.tabs.Tab>;
}): Promise<{ tab: chrome.tabs.Tab; load: TabLoad }> {
  const watch = watchTabStatus();
  let tab: chrome.tabs.Tab;
  try {
    tab = await open();
  } catch (error) {
    watch.stop();
    throw error;
  }
  if (!tab.id || watch.statusesOf(tab.id).at(-1) === "complete") {
    watch.stop();
    return { tab, load: "complete" };
  }
  return { tab, load: await watch.waitFor({ tabId: tab.id, timeoutMs }) };
}

export async function waitForLoadUnlessComplete({
  tabId,
  timeoutMs,
}: {
  tabId: number;
  timeoutMs: number;
}): Promise<"already_loaded" | TabLoad> {
  const watch = watchTabStatus();
  let status: chrome.tabs.Tab["status"];
  try {
    status = (await chrome.tabs.get(tabId)).status;
  } catch (error) {
    watch.stop();
    throw error;
  }
  if (status === "complete") {
    watch.stop();
    return "already_loaded";
  }
  if (watch.statusesOf(tabId).at(-1) === "complete") {
    watch.stop();
    return "complete";
  }
  return watch.waitFor({ tabId, timeoutMs });
}
