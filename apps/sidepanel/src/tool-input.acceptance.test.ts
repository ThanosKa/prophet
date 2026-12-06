import { describe, it, expect, vi, beforeAll } from "vitest";
import { createFakeChrome } from "./tests/fake-chrome";
import { type ReadFrame } from "@prophet/shared/schemas/turn-frames";
import { runAgentLoop, type TurnSource } from "./lib/agent/agent-loop";

const { executorCalls, ran } = vi.hoisted(() => {
  const executorCalls: Array<{ tool: string; input: unknown }> = [];
  const ran = (tool: string) =>
    vi.fn(async (input?: unknown) => {
      executorCalls.push({ tool, input });
      return { success: true, data: `ran ${tool}`, durationMs: 1 };
    });
  return { executorCalls, ran };
});

vi.mock("@clerk/chrome-extension/background", () => ({
  createClerkClient: vi.fn(),
}));
vi.mock("./lib/logger", () => ({
  logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("./lib/agent/debugger-manager", () => ({
  debuggerManager: { handleTabRemoved: vi.fn() },
}));
vi.mock("./lib/agent/snapshot-manager", () => ({
  snapshotManager: { clearSnapshot: vi.fn() },
}));
vi.mock("./lib/agent/tools/snapshot", () => ({
  takeSnapshot: ran("take_snapshot"),
  searchSnapshot: ran("search_snapshot"),
}));
vi.mock("./lib/agent/tools/element", () => ({
  clickElementByUid: ran("click_element_by_uid"),
  fillElementByUid: ran("fill_element_by_uid"),
  hoverElementByUid: ran("hover_element_by_uid"),
}));
vi.mock("./lib/agent/tools/page", () => ({
  navigate: ran("navigate"),
  scrollPage: ran("scroll_page"),
  getPageContent: ran("get_page_content"),
  goBack: ran("go_back"),
  goForward: ran("go_forward"),
  reloadPage: ran("reload_page"),
  getPageInfo: ran("get_page_info"),
}));
vi.mock("./lib/agent/tools/wait", () => ({
  waitForSelector: ran("wait_for_selector"),
  waitForNavigation: ran("wait_for_navigation"),
  waitForTimeout: ran("wait_for_timeout"),
}));
vi.mock("./lib/agent/tools/tabs", () => ({
  listTabs: ran("list_tabs"),
  switchTab: ran("switch_tab"),
  closeTab: ran("close_tab"),
  openNewTab: ran("open_new_tab"),
}));

const fake = createFakeChrome({ activeTabId: 7 });
vi.stubGlobal("chrome", fake.chrome);
vi.stubEnv("VITE_CLERK_PUBLISHABLE_KEY", "pk_test_fake");

type Field = "string" | "number" | "boolean" | "url" | "direction";

const TOOL_FIELDS: Record<string, Record<string, Field>> = {
  take_snapshot: {},
  click_element_by_uid: { uid: "string", doubleClick: "boolean" },
  fill_element_by_uid: { uid: "string", value: "string" },
  hover_element_by_uid: { uid: "string" },
  navigate: { url: "url" },
  scroll_page: { direction: "direction", pixels: "number" },
  get_page_content: {},
  search_snapshot: { query: "string" },
  wait_for_selector: {
    selector: "string",
    timeout: "number",
    visible: "boolean",
  },
  wait_for_navigation: { timeout: "number" },
  wait_for_timeout: { ms: "number" },
  list_tabs: {},
  switch_tab: { tabId: "number" },
  close_tab: { tabId: "number" },
  open_new_tab: { url: "url", active: "boolean" },
  go_back: {},
  go_forward: {},
  reload_page: {},
  get_page_info: {},
  read_clipboard: { format: "string" },
};

const VALID: Record<string, Record<string, unknown>> = {
  click_element_by_uid: { uid: "Ab12Cd3E" },
  fill_element_by_uid: { uid: "a", value: "v" },
  hover_element_by_uid: { uid: "a" },
  navigate: { url: "https://example.com" },
  scroll_page: { direction: "down" },
  search_snapshot: { query: "q" },
  wait_for_selector: { selector: "#x" },
  wait_for_timeout: { ms: 100 },
  switch_tab: { tabId: 3 },
  close_tab: { tabId: 3 },
  open_new_tab: { url: "https://example.com" },
  read_clipboard: { format: "text" },
};

const VALUES: Record<Field, unknown[]> = {
  number: [
    0,
    -1,
    1,
    1.5,
    -0.5,
    1e20,
    2 ** 53,
    -(2 ** 53),
    "5",
    "",
    null,
    true,
    [],
    {},
  ],
  string: ["", " ", "x", 5, null, true, [], {}, "a".repeat(10000)],
  boolean: [true, false, "true", 0, 1, null],
  url: [
    "https://example.com",
    "example.com",
    "http://",
    "https://",
    "not a url",
    "javascript:alert(1)",
    "localhost:3000",
    "ftp://x.y",
    "",
    5,
    null,
  ],
  direction: ["up", "down", "top", "bottom", "UP", "diagonal", "", 1, null],
};

type Case = { tool: string; label: string; input: Record<string, unknown> };

function cases(): Case[] {
  return Object.entries(TOOL_FIELDS).flatMap(([tool, fields]) => {
    const valid = VALID[tool] ?? {};
    const own: Case[] = [
      { tool, label: "valid minimal", input: valid },
      { tool, label: "empty object", input: {} },
      { tool, label: "extra key", input: { ...valid, extra: 1 } },
    ];
    for (const [field, kind] of Object.entries(fields)) {
      for (const value of VALUES[kind]) {
        const shown = JSON.stringify(value).slice(0, 40);
        own.push({
          tool,
          label: `${field}=${shown}`,
          input: { ...valid, [field]: value },
        });
      }
      const without = Object.fromEntries(
        Object.entries(valid).filter(([key]) => key !== field),
      );
      own.push({ tool, label: `missing ${field}`, input: without });
    }
    return own;
  });
}

const hasFields = (tool: string) =>
  Object.keys(TOOL_FIELDS[tool] ?? {}).length > 0;

function executorInput(tool: string): string {
  const calls = executorCalls.splice(0);
  if (calls.length === 0) return "executor not run";
  return hasFields(tool)
    ? `executor got ${JSON.stringify(calls.map((call) => call.input))}`
    : `executor ran ${calls.length}x`;
}

async function throughLoop({ tool, input }: Case): Promise<string> {
  const bodies: Array<{
    previousTurns?: Array<{ toolResults: unknown[] }>;
  }> = [];
  const turns: ReadFrame[][] = [
    [
      {
        type: "tool_use",
        toolUse: { type: "tool_use", id: "toolu_1", name: tool, input },
      },
      { type: "done", stopReason: "tool_use" },
    ],
    [{ type: "done", stopReason: "end_turn" }],
  ];
  const openTurn: TurnSource = async function* ({ body }) {
    bodies.push(JSON.parse(body));
    yield* turns[bodies.length - 1] ?? [];
  };
  const toolEvents: unknown[] = [];
  await fake.load({
    as: "panel",
    fn: async () => {
      for await (const event of runAgentLoop({
        baseUrl: "http://unused.test",
        chatId: "chat-1",
        userMessage: "Hi",
        openTurn,
      })) {
        if (event.type === "tool_call_complete")
          toolEvents.push({ complete: event.result });
        if (event.type === "tool_call_error")
          toolEvents.push({ error: event.error });
      }
    },
  });
  const toolResult = bodies[1]?.previousTurns?.[0]?.toolResults[0];
  return [
    executorInput(tool),
    `tool_result ${JSON.stringify(toolResult)}`,
    `card ${JSON.stringify(toolEvents)}`,
  ].join(" | ");
}

async function straightToBackground({ tool, input }: Case): Promise<string> {
  const response = await fake.run({
    as: "panel",
    fn: () =>
      chrome.runtime.sendMessage({
        type: "EXECUTE_TOOL",
        toolName: tool,
        toolInput: input,
        requestId: "req-1",
      }),
  });
  const shown = JSON.stringify(response, (key, value: unknown) =>
    key === "durationMs" ? "<ms>" : value,
  );
  return `${executorInput(tool)} | response ${shown}`;
}

beforeAll(async () => {
  await fake.load({ as: "background", fn: () => import("./background") });
});

describe("tool input acceptance", () => {
  it("the model and the tool card get the same answer for every tool input the server can send", async () => {
    const rows: string[] = [];
    for (const c of cases()) {
      rows.push(`${c.tool} | ${c.label} | ${await throughLoop(c)}`);
    }
    await expect(`${rows.join("\n")}\n`).toMatchFileSnapshot(
      "./__golden__/tool-input.loop.txt",
    );
  });

  it("the background answers each EXECUTE_TOOL input the same way", async () => {
    const rows: string[] = [];
    for (const c of cases()) {
      rows.push(`${c.tool} | ${c.label} | ${await straightToBackground(c)}`);
    }
    await expect(`${rows.join("\n")}\n`).toMatchFileSnapshot(
      "./__golden__/tool-input.background.txt",
    );
  });
});
