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
    description: `Take an accessibility tree snapshot of the current browser tab. Returns a structured tree of all interactive elements on the page, each with a unique UID that can be used for subsequent interactions.

IMPORTANT: Always call this tool first before attempting to interact with elements. The snapshot shows:
- Interactive elements (buttons, links, inputs, etc.)
- Their roles, names, and current values
- Unique UIDs for targeting elements

Example output format:
uid=Ab12Cd3E button "Submit" <button>
uid=Xy98Zw7V textbox "Email" value="user@example.com" <input>
  uid=Mn45Op6Q link "Forgot password?" <a>`,
    input: noInput,
  },
  click_element_by_uid: {
    description: `Click an element by its UID from the most recent snapshot.

IMPORTANT: You must call take_snapshot first to get the UID of the element you want to click.

Use cases:
- Click buttons to submit forms
- Click links to navigate
- Click checkboxes or radio buttons
- Click any interactive element

If the element is not visible, it will be scrolled into view first.`,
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
    description: `Fill a text input or textarea with a value, using its UID from the snapshot.

IMPORTANT: You must call take_snapshot first to get the UID of the element.

This tool:
1. Focuses the element
2. Clears any existing value
3. Types the new value
4. Triggers appropriate input events

Works with:
- Text inputs
- Password inputs
- Textareas
- Search boxes
- Email inputs
- Number inputs`,
    input: z.object({
      uid: filled("UID is required").describe(
        "The unique ID of the input element from the snapshot",
      ),
      value: z.string().describe("The text value to fill into the input"),
    }),
  },
  hover_element_by_uid: {
    description: `Hover over an element by its UID to trigger hover states or reveal hidden menus.

Use cases:
- Reveal dropdown menus
- Show tooltips
- Trigger hover effects`,
    input: z.object({
      uid: filled("UID is required").describe(
        "The unique ID of the element from the snapshot",
      ),
    }),
  },
  navigate: {
    description: `Navigate the browser to a specific URL.

Use cases:
- Go to a website by URL
- Navigate to a specific page
- Open a new URL

The page will load and you should call take_snapshot afterward to see the new page content.`,
    input: z.object({
      url: toolUrl.describe(
        'The full URL to navigate to (e.g., "https://example.com")',
      ),
    }),
  },
  scroll_page: {
    description: `Scroll the current page in a specified direction.

Use when:
- Content is below the visible area
- Need to see more of the page
- Element might be off-screen

After scrolling, call take_snapshot to see the newly visible elements.`,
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
    description: `Extract the text content of the current page.

Returns:
- Page URL
- Page title
- Main text content (cleaned, no HTML)

Useful for:
- Reading article content
- Understanding page context
- Extracting information without needing to parse the snapshot`,
    input: noInput,
  },
  search_snapshot: {
    description: `Search the current snapshot for elements matching a text query.

Returns matching elements with their UIDs, roles, and context. Useful when:
- Looking for a specific button or link
- Finding elements by text content
- Narrowing down from a large snapshot`,
    input: z.object({
      query: filled("Query is required").describe(
        "Text to search for (case-insensitive, partial match)",
      ),
    }),
  },
  wait_for_selector: {
    description: `Wait for an element matching a CSS selector to appear in the DOM.
Use this when you expect dynamic content to load, especially for SPAs (React, Vue, etc).`,
    input: z.object({
      selector: filled("Selector is required").describe(
        "CSS selector to wait for",
      ),
      timeout: waitMs
        .optional()
        .default(10000)
        .describe("Timeout in ms (default 10000)"),
      visible: z
        .boolean()
        .optional()
        .default(false)
        .describe("Wait for element to be visible (default false)"),
    }),
  },
  wait_for_navigation: {
    description: `Wait for a page navigation to complete (readyState = complete).`,
    input: z.object({
      timeout: waitMs
        .optional()
        .default(30000)
        .describe("Timeout in ms (default 30000)"),
    }),
  },
  wait_for_timeout: {
    description: `Pause execution for a specified duration in milliseconds.`,
    input: z.object({
      ms: waitMs.describe("Milliseconds to wait"),
    }),
  },
  list_tabs: {
    description: `List all open tabs to find one to switch to via switch_tab.`,
    input: noInput,
  },
  switch_tab: {
    description: `Switch focus to a specific tab by its ID.`,
    input: z.object({
      tabId: tabId.describe("ID of tab to switch to"),
    }),
  },
  close_tab: {
    description: `Close a specific tab by its ID.`,
    input: z.object({
      tabId: tabId.describe("ID of tab to close"),
    }),
  },
  open_new_tab: {
    description: `Open a URL in a new tab.`,
    input: z.object({
      url: toolUrl.describe("URL to open"),
      active: z
        .boolean()
        .optional()
        .default(true)
        .describe("Make tab active immediately (default true)"),
    }),
  },
  go_back: {
    description: `Navigate back in history.`,
    input: noInput,
  },
  go_forward: {
    description: `Navigate forward in history.`,
    input: noInput,
  },
  reload_page: {
    description: `Reload the current page.`,
    input: noInput,
  },
  get_page_info: {
    description: `Get metadata about current page (URL, title, viewport).`,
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
