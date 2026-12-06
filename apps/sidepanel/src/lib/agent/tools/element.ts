import type { ToolInput } from "@prophet/shared/schemas/tool-catalogue";
import { smartLocator } from "@/lib/agent/smart-locator";
import { activeTabTool } from "./tab-tool";

export const clickElementByUid = activeTabTool<
  ToolInput<"click_element_by_uid">
>({
  failure: "Failed to click element",
  run: async ({ input, tab }) => {
    await smartLocator.click(tab.id, input.uid, input.doubleClick);
    return {
      data: `Clicked element with uid="${input.uid}"${input.doubleClick ? " (double-click)" : ""}`,
    };
  },
});

export const fillElementByUid = activeTabTool<ToolInput<"fill_element_by_uid">>(
  {
    failure: "Failed to fill element",
    run: async ({ input, tab }) => {
      await smartLocator.fill(tab.id, input.uid, input.value);
      return {
        data: `Filled element with uid="${input.uid}" with value "${input.value}"`,
      };
    },
  },
);

export const hoverElementByUid = activeTabTool<
  ToolInput<"hover_element_by_uid">
>({
  failure: "Failed to hover over element",
  run: async ({ input, tab }) => {
    await smartLocator.hover(tab.id, input.uid);
    return { data: `Hovered over element with uid="${input.uid}"` };
  },
});
