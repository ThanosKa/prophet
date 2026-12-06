import {
  TOOL_NAMES,
  parseToolInput,
  type ToolInput,
  type ToolName,
} from "@prophet/shared/schemas/tool-catalogue";
import { type ToolExecutionResult } from "@/lib/agent/types";
import { takeSnapshot, searchSnapshot } from "./snapshot";
import {
  clickElementByUid,
  fillElementByUid,
  hoverElementByUid,
} from "./element";
import {
  navigate,
  scrollPage,
  getPageContent,
  goBack,
  goForward,
  reloadPage,
  getPageInfo,
} from "./page";
import { waitForSelector, waitForNavigation, waitForTimeout } from "./wait";
import { listTabs, switchTab, closeTab, openNewTab } from "./tabs";

export type ToolExecutor<T> = (input: T) => Promise<ToolExecutionResult>;

const executors: { [Name in ToolName]: ToolExecutor<ToolInput<Name>> } = {
  take_snapshot: takeSnapshot,
  search_snapshot: searchSnapshot,

  click_element_by_uid: clickElementByUid,
  fill_element_by_uid: fillElementByUid,
  hover_element_by_uid: hoverElementByUid,

  navigate,
  go_back: goBack,
  go_forward: goForward,
  reload_page: reloadPage,

  scroll_page: scrollPage,
  get_page_content: getPageContent,
  get_page_info: getPageInfo,

  wait_for_selector: waitForSelector,
  wait_for_navigation: waitForNavigation,
  wait_for_timeout: waitForTimeout,

  list_tabs: listTabs,
  switch_tab: switchTab,
  close_tab: closeTab,
  open_new_tab: openNewTab,
};

function parseThenRun<Name extends ToolName>(
  name: Name,
): ToolExecutor<Record<string, unknown>> {
  return async (input) => {
    const checked = parseToolInput({ name, input });
    if (!checked.ok) {
      return { success: false, error: checked.error, durationMs: 0 };
    }
    return executors[name](checked.input);
  };
}

export const toolExecutors: Partial<
  Record<string, ToolExecutor<Record<string, unknown>>>
> = Object.fromEntries(TOOL_NAMES.map((name) => [name, parseThenRun(name)]));
