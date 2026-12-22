import { z } from "zod";
import { AGENT_SIZE_LIMITS } from "@prophet/shared/schemas/agent";
import { cdpCommander } from "@/lib/agent/cdp-commander";
import { evaluateResultSchema } from "@/lib/agent/cdp-results";
import type { ToolInput } from "@prophet/shared/schemas/tool-catalogue";
import {
  activeTabTool,
  navigateAndWaitForLoad,
  unfinishedLoadNote,
  type NoInput,
} from "./tab-tool";
import { type PageContent } from "@/lib/agent/types";

const PAGE_LOAD_TIMEOUT_MS = 30000;
const HISTORY_LOAD_TIMEOUT_MS = 5000;

const pageInfoSchema = z.object({
  readyState: z.string(),
  viewport: z.object({
    width: z.number(),
    height: z.number(),
    scrollX: z.number(),
    scrollY: z.number(),
    scrollHeight: z.number(),
    scrollWidth: z.number(),
  }),
});

export const navigate = activeTabTool<ToolInput<"navigate">>({
  failure: "Failed to navigate",
  run: async ({ input, tab }) => {
    let url = input.url;
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      url = `https://${url}`;
    }

    const load = await navigateAndWaitForLoad({
      tabId: tab.id,
      timeoutMs: PAGE_LOAD_TIMEOUT_MS,
      navigate: () => chrome.tabs.update(tab.id, { url }),
    });

    return {
      data: `Navigated to ${url}${unfinishedLoadNote({ load, timeoutMs: PAGE_LOAD_TIMEOUT_MS })}`,
    };
  },
});

export const scrollPage = activeTabTool<ToolInput<"scroll_page">>({
  failure: "Failed to scroll",
  run: async ({ input, tab }) => {
    const { pixels } = input;
    let scrollExpression: string;

    switch (input.direction) {
      case "up":
        scrollExpression = `window.scrollBy(0, ${-pixels})`;
        break;
      case "down":
        scrollExpression = `window.scrollBy(0, ${pixels})`;
        break;
      case "left":
        scrollExpression = `window.scrollBy(${-pixels}, 0)`;
        break;
      case "right":
        scrollExpression = `window.scrollBy(${pixels}, 0)`;
        break;
      case "top":
        scrollExpression = `window.scrollTo(0, 0)`;
        break;
      case "bottom":
        scrollExpression = `window.scrollTo(0, document.body.scrollHeight)`;
        break;
      default: {
        const _exhaustive: never = input.direction;
        return _exhaustive;
      }
    }

    await cdpCommander.sendCommand(tab.id, "Runtime.evaluate", {
      expression: scrollExpression,
      awaitPromise: false,
    });

    await new Promise((resolve) => setTimeout(resolve, 100));

    return {
      data: `Scrolled ${input.direction}${input.direction !== "top" && input.direction !== "bottom" ? ` by ${pixels}px` : ""}`,
    };
  },
});

export const getPageContent = activeTabTool<NoInput>({
  failure: "Failed to get page content",
  run: async ({ tab }) => {
    const result = evaluateResultSchema.parse(
      await cdpCommander.sendCommand(tab.id, "Runtime.evaluate", {
        expression: `
          (function() {
            const MAX_CONTENT_LENGTH = ${AGENT_SIZE_LIMITS.pageContentChars};
            const walker = document.createTreeWalker(
              document.body,
              NodeFilter.SHOW_TEXT,
              {
                acceptNode: function(node) {
                  // Skip script and style elements
                  const parent = node.parentElement;
                  if (parent && (parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE' || parent.tagName === 'NOSCRIPT')) {
                    return NodeFilter.FILTER_REJECT;
                  }
                  return NodeFilter.FILTER_ACCEPT;
                }
              }
            );
            const textNodes = [];
            let node;
            let totalLength = 0;
            while ((node = walker.nextNode()) && totalLength < MAX_CONTENT_LENGTH) {
              const text = node.textContent.trim();
              // Filter out obvious JS/CSS noise
              if (text && text.length > 1 && !text.match(/^[]{}()[;,]+$/) && !text.startsWith('!function')) {
                textNodes.push(text);
                totalLength += text.length;
              }
            }
            return textNodes.join(' ').substring(0, MAX_CONTENT_LENGTH);
          })()
        `,
        returnByValue: true,
      }),
    );

    if (result.exceptionDetails) {
      throw new Error(
        result.exceptionDetails.text || "Failed to get page content",
      );
    }

    const content: PageContent = {
      url: tab.url || "",
      title: tab.title || "",
      text:
        (typeof result.result.value === "string" && result.result.value) || "",
    };

    return {
      data: `Page: ${content.title}\nURL: ${content.url}\n\nContent:\n${content.text}${pageTextNote(content.text)}`,
    };
  },
});

function pageTextNote(text: string): string {
  const limit = AGENT_SIZE_LIMITS.pageContentChars;
  if (text.length === 0) return "\n\n[No text found on this page.]";
  if (text.length >= limit)
    return `\n\n[Page text shortened: showing the first ${limit} characters; the rest of the page was left out.]`;
  return "";
}

export const goBack = activeTabTool<NoInput>({
  failure: "Failed to go back",
  run: async ({ tab }) => {
    const load = await navigateAndWaitForLoad({
      tabId: tab.id,
      timeoutMs: HISTORY_LOAD_TIMEOUT_MS,
      navigate: () => chrome.tabs.goBack(tab.id),
    });

    const updatedTab = await chrome.tabs.get(tab.id);

    return {
      data: `Navigated back to: ${updatedTab.title || updatedTab.url}${unfinishedLoadNote({ load, timeoutMs: HISTORY_LOAD_TIMEOUT_MS })}`,
    };
  },
});

export const goForward = activeTabTool<NoInput>({
  failure: "Failed to go forward",
  run: async ({ tab }) => {
    const load = await navigateAndWaitForLoad({
      tabId: tab.id,
      timeoutMs: HISTORY_LOAD_TIMEOUT_MS,
      navigate: () => chrome.tabs.goForward(tab.id),
    });

    const updatedTab = await chrome.tabs.get(tab.id);

    return {
      data: `Navigated forward to: ${updatedTab.title || updatedTab.url}${unfinishedLoadNote({ load, timeoutMs: HISTORY_LOAD_TIMEOUT_MS })}`,
    };
  },
});

export const reloadPage = activeTabTool<NoInput>({
  failure: "Failed to reload page",
  run: async ({ tab }) => {
    const load = await navigateAndWaitForLoad({
      tabId: tab.id,
      timeoutMs: PAGE_LOAD_TIMEOUT_MS,
      navigate: () => chrome.tabs.reload(tab.id),
    });

    return {
      data: `Page reloaded${unfinishedLoadNote({ load, timeoutMs: PAGE_LOAD_TIMEOUT_MS })}`,
    };
  },
});

export const getPageInfo = activeTabTool<NoInput>({
  failure: "Failed to get page info",
  run: async ({ tab }) => {
    const result = evaluateResultSchema.parse(
      await cdpCommander.sendCommand(tab.id, "Runtime.evaluate", {
        expression: `
          (function() {
            return {
              readyState: document.readyState,
              viewport: {
                width: window.innerWidth,
                height: window.innerHeight,
                scrollX: Math.round(window.scrollX),
                scrollY: Math.round(window.scrollY),
                scrollHeight: document.body.scrollHeight,
                scrollWidth: document.body.scrollWidth
              }
            };
          })()
        `,
        returnByValue: true,
      }),
    );

    const pageData = pageInfoSchema.parse(result.result.value);

    const info = {
      title: tab.title || "Untitled",
      url: tab.url || "",
      tabId: tab.id,
      ...pageData,
    };

    return { data: JSON.stringify(info, null, 2) };
  },
});
