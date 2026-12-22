import { z } from "zod/v4";

function opensAsUrl(url: string): boolean {
  const opened =
    url.startsWith("http://") || url.startsWith("https://")
      ? url
      : `https://${url}`;
  try {
    new URL(opened);
    return true;
  } catch {
    return false;
  }
}

const filled = (message: string) =>
  z.string().refine((text) => text.length > 0, message);
const toolUrl = filled("URL is required").refine(opensAsUrl, "Invalid URL");
const waitMs = z.number().min(0);
const tabId = z
  .number()
  .refine(Number.isInteger, "Expected integer, received float");
const noInput = z.looseObject({});

type ToolSpec = { description: string; input: z.ZodObject };

export const TOOL_CATALOGUE = {
  take_snapshot: {
    description: `Take an accessibility tree snapshot of the active tab, across the whole page and not only the visible part. Returns the page title, the URL and one line per element: its UID, role, name, current value and state (focused, disabled, checked, selected, expanded or collapsed).

The UIDs are what the click, fill and hover tools take. An element keeps its UID in later snapshots while it stays on the page. Plain body text is not listed; get_page_content returns it. A very long snapshot is shortened, and a note at the end says so.

Example output lines:
uid=Ab12Cd3E button "Submit"
uid=Xy98Zw7V textbox "Email" value="user@example.com" [focused]
uid=Mn45Op6Q link "Forgot password?"`,
    input: noInput,
  },
  click_element_by_uid: {
    description: `Click an element, using its UID from the most recent take_snapshot of the active tab. A UID that is not in that snapshot returns an error. The element is scrolled into view first.`,
    input: z.object({
      uid: filled("UID is required").describe(
        'The unique ID of the element from the snapshot (e.g., "Ab12Cd3E")',
      ),
      doubleClick: z
        .boolean()
        .optional()
        .default(false)
        .describe(
          "Whether to double-click instead of single-click. Default: false",
        ),
    }),
  },
  fill_element_by_uid: {
    description: `Set the value of a text field (input, textarea, search box, or a Monaco, CodeMirror or Ace code editor), using its UID from the most recent take_snapshot of the active tab. A UID that is not in that snapshot returns an error.

The new value replaces everything already in the field; an empty string clears it. Input and change events fire as they would for typing. It does not press Enter, so a form or search is submitted by clicking its button.`,
    input: z.object({
      uid: filled("UID is required").describe(
        "The unique ID of the input element from the snapshot",
      ),
      value: z.string().describe("The full new value of the field"),
    }),
  },
  hover_element_by_uid: {
    description: `Move the mouse over an element, using its UID from the most recent take_snapshot of the active tab, to open hover menus or show tooltips. The element is scrolled into view first. Anything the hover reveals appears in the next snapshot.`,
    input: z.object({
      uid: filled("UID is required").describe(
        "The unique ID of the element from the snapshot",
      ),
    }),
  },
  navigate: {
    description: `Open a URL in the active tab and wait for the page to load, for up to 30 seconds. UIDs from the previous page no longer work. To keep the current page open, use open_new_tab.`,
    input: z.object({
      url: toolUrl.describe(
        'The full URL to navigate to (e.g., "https://example.com")',
      ),
    }),
  },
  scroll_page: {
    description: `Scroll the page window of the active tab. Scrollable areas inside the page do not move. Returns only a confirmation. take_snapshot already covers content below the visible area, so scrolling matters for pages that load more content as they are scrolled.`,
    input: z.object({
      direction: z
        .enum(["up", "down", "left", "right", "top", "bottom"])
        .describe(
          'Direction to scroll. "top" and "bottom" scroll to the very top/bottom of the page.',
        ),
      pixels: z
        .number()
        .optional()
        .default(500)
        .describe(
          'Number of pixels to scroll (ignored for "top"/"bottom"). Default: 500',
        ),
    }),
  },
  get_page_content: {
    description: `Return the title, URL and text of the active tab, in page order and without HTML. It includes menu and footer text, and a long page is cut, with a note at the end. Use it to read or summarize a page; it returns no UIDs.`,
    input: noInput,
  },
  search_snapshot: {
    description: `Search the most recent take_snapshot of the active tab for elements whose name, role or value contains the query. Returns the total number of matches and the first 20, each with its UID. It searches the stored snapshot, not the live page, so changes since then are not found, and it returns an error when there is no snapshot. It also covers elements that a shortened snapshot left out.`,
    input: z.object({
      query: filled("Query is required").describe(
        "Text to search for (case-insensitive, partial match)",
      ),
    }),
  },
  wait_for_selector: {
    description: `Wait until an element matching a CSS selector is in the page of the active tab, for content that loads after the page does. Returns an error if it has not appeared when the timeout ends.`,
    input: z.object({
      selector: filled("Selector is required").describe(
        "CSS selector to wait for",
      ),
      timeout: waitMs
        .optional()
        .default(10000)
        .describe("Timeout in ms (default 10000, at most 30000)"),
      visible: z
        .boolean()
        .optional()
        .default(false)
        .describe(
          "Wait until the element is also visible, not only present (default false)",
        ),
    }),
  },
  wait_for_navigation: {
    description: `Wait until the active tab has finished loading. Returns at once if it is already loaded, and an error if it is still loading when the timeout ends.`,
    input: z.object({
      timeout: waitMs
        .optional()
        .default(30000)
        .describe("Timeout in ms (default 30000, at most 30000)"),
    }),
  },
  wait_for_timeout: {
    description: `Pause for a fixed time, at most 30 seconds. When you know which element to expect, wait_for_selector returns as soon as it appears.`,
    input: z.object({
      ms: waitMs.describe("Milliseconds to wait (at most 30000)"),
    }),
  },
  list_tabs: {
    description: `List the open tabs in all browser windows, with each tab's ID, title and URL. An asterisk marks active tabs. Browser-internal pages (chrome://) and extension pages are left out.`,
    input: noInput,
  },
  switch_tab: {
    description: `Make a tab active and bring its window to the front. The page tools then act on that tab. Tab IDs come from list_tabs or open_new_tab.`,
    input: z.object({
      tabId: tabId.describe("ID of tab to switch to"),
    }),
  },
  close_tab: {
    description: `Close a tab. Unsaved input in it is lost. Tab IDs come from list_tabs or open_new_tab.`,
    input: z.object({
      tabId: tabId.describe("ID of tab to close"),
    }),
  },
  open_new_tab: {
    description: `Open a URL in a new tab, wait for it to load for up to 30 seconds, and return the new tab's ID.`,
    input: z.object({
      url: toolUrl.describe("URL to open"),
      active: z
        .boolean()
        .optional()
        .default(true)
        .describe(
          "Make the new tab active (default true). With false, the page tools keep acting on the current tab.",
        ),
    }),
  },
  go_back: {
    description: `Go back one page in the active tab's history. Returns the title of the page it lands on, or its URL when it has no title.`,
    input: noInput,
  },
  go_forward: {
    description: `Go forward one page in the active tab's history. Returns the title of the page it lands on, or its URL when it has no title.`,
    input: noInput,
  },
  reload_page: {
    description: `Reload the active tab and wait for it to load, for up to 30 seconds. Unsaved input on the page is lost.`,
    input: noInput,
  },
  get_page_info: {
    description: `Return the active tab's title, URL, tab ID, loading state, viewport size, scroll position and full page size. It returns no page content.`,
    input: noInput,
  },
} satisfies Record<string, ToolSpec>;

export type ToolName = keyof typeof TOOL_CATALOGUE;
export type ToolInput<Name extends ToolName> = z.output<
  (typeof TOOL_CATALOGUE)[Name]["input"]
>;

const INPUT_SCHEMAS: {
  [Name in ToolName]: { input: z.ZodType<ToolInput<Name>> };
} = TOOL_CATALOGUE;

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(TOOL_CATALOGUE, name);
}

const [FIRST_TOOL_NAME, ...OTHER_TOOL_NAMES] =
  Object.keys(TOOL_CATALOGUE).filter(isToolName);
if (!FIRST_TOOL_NAME) throw new Error("The tool catalogue has no tools");
export const TOOL_NAMES: [ToolName, ...ToolName[]] = [
  FIRST_TOOL_NAME,
  ...OTHER_TOOL_NAMES,
];

function receivedType(input: unknown): string {
  if (input === null) return "null";
  if (Array.isArray(input)) return "array";
  if (typeof input === "number" && Number.isNaN(input)) return "nan";
  return typeof input;
}

const quoted = (values: readonly unknown[]) =>
  values.map((value) => `'${String(value)}'`).join(" | ");

const zod3Wording: z.core.$ZodErrorMap = (issue) => {
  const missing =
    issue.input === undefined &&
    (issue.code === "invalid_type" || issue.code === "invalid_value");
  if (missing) return "Required";
  switch (issue.code) {
    case "invalid_type":
      return `Expected ${issue.expected}, received ${receivedType(issue.input)}`;
    case "invalid_value":
      return typeof issue.input === "string"
        ? `Invalid enum value. Expected ${quoted(issue.values)}, received '${issue.input}'`
        : `Expected ${quoted(issue.values)}, received ${receivedType(issue.input)}`;
    case "too_small":
      return `Number must be greater than ${issue.inclusive ? "or equal to " : ""}${String(issue.minimum)}`;
    case "too_big":
    case "invalid_format":
    case "not_multiple_of":
    case "unrecognized_keys":
    case "invalid_union":
    case "invalid_key":
    case "invalid_element":
    case "custom":
      return undefined;
    default: {
      const _exhaustive: never = issue;
      return _exhaustive;
    }
  }
};

type ToolInputCheck<Name extends ToolName> =
  | { ok: true; input: ToolInput<Name> }
  | { ok: false; error: string };

export function parseToolInput<Name extends ToolName>({
  name,
  input,
}: {
  name: Name;
  input: unknown;
}): ToolInputCheck<Name> {
  const parsed = INPUT_SCHEMAS[name].input.safeParse(input, {
    error: zod3Wording,
  });
  if (parsed.success) return { ok: true, input: parsed.data };
  const fields = parsed.error.issues.map(
    (issue) =>
      `${issue.path.map(String).join(".") || "input"}: ${issue.message}`,
  );
  return {
    ok: false,
    error: `Invalid input for ${name}, so it did not run. ${fields.join("; ")}`,
  };
}
