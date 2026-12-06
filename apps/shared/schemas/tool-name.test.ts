import { describe, it, expect } from "vitest";
import { toolUseSchema } from "./agent";

describe("toolUseSchema", () => {
  it("names every tool, in the tool list's order, when a request sends an unknown one", () => {
    const result = toolUseSchema.safeParse({
      type: "tool_use",
      id: "toolu_1",
      name: "teleport",
      input: {},
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      {
        code: "invalid_enum_value",
        message:
          "Invalid enum value. Expected 'take_snapshot' | 'click_element_by_uid' | 'fill_element_by_uid' | 'hover_element_by_uid' | 'navigate' | 'scroll_page' | 'get_page_content' | 'search_snapshot' | 'wait_for_selector' | 'wait_for_navigation' | 'wait_for_timeout' | 'list_tabs' | 'switch_tab' | 'close_tab' | 'open_new_tab' | 'go_back' | 'go_forward' | 'reload_page' | 'get_page_info', received 'teleport'",
        options: [
          "take_snapshot",
          "click_element_by_uid",
          "fill_element_by_uid",
          "hover_element_by_uid",
          "navigate",
          "scroll_page",
          "get_page_content",
          "search_snapshot",
          "wait_for_selector",
          "wait_for_navigation",
          "wait_for_timeout",
          "list_tabs",
          "switch_tab",
          "close_tab",
          "open_new_tab",
          "go_back",
          "go_forward",
          "reload_page",
          "get_page_info",
        ],
        path: ["name"],
        received: "teleport",
      },
    ]);
  });
});
