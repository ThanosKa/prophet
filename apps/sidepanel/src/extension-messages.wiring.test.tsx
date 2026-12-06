import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createFakeChrome, settle } from "./tests/fake-chrome";

const { createClerkClient, navigate } = vi.hoisted(() => ({
  createClerkClient: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@clerk/chrome-extension/background", () => ({ createClerkClient }));
vi.mock("./lib/agent/tools", () => ({ toolExecutors: { navigate } }));
vi.mock("./lib/agent/debugger-manager", () => ({
  debuggerManager: { handleTabRemoved: vi.fn() },
}));
vi.mock("./lib/agent/snapshot-manager", () => ({
  snapshotManager: { clearSnapshot: vi.fn() },
}));
vi.mock("@clerk/chrome-extension", () => ({
  ClerkProvider: ({ children }: { children: unknown }) => children,
  useUser: () => ({
    isLoaded: true,
    isSignedIn: true,
    user: { firstName: "Ada", lastName: "Lovelace", emailAddresses: [] },
  }),
  useAuth: () => ({
    signOut: (afterSignOut: () => void) => {
      afterSignOut();
      return Promise.resolve();
    },
  }),
}));
vi.mock("@/lib/agent/agent-loop", () => ({ runAgentLoop: vi.fn() }));
vi.mock("@/lib/config", () => ({
  config: {
    apiUrl: "http://localhost:3000",
    clerkPublishableKey: "pk_test_fake",
    clerkSyncHost: "http://localhost:3000",
    useDevApi: false,
    useMockApi: false,
  },
}));
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ isSignedIn: true, user: { creditsRemaining: 100 } }),
}));
vi.mock("@/components/auth/sign-in-button", () => ({
  SignInButton: () => null,
}));

const TAB = { tabId: 7 };
const fake = createFakeChrome({ activeTabId: TAB.tabId });
vi.stubGlobal("chrome", fake.chrome);
vi.stubEnv("VITE_CLERK_PUBLISHABLE_KEY", "pk_test_fake");
vi.stubGlobal(
  "fetch",
  vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify({ data: { chats: [], hasMore: false } })),
    ),
  ),
);
const reload = vi.fn();
vi.stubGlobal("location", {
  href: "https://prophetchrome.com/auth-success",
  origin: "https://prophetchrome.com",
  pathname: "/auth-success",
  reload,
});
Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const messages = await import("./lib/extension-messages");
const { useAgentStore } = await import("@/store/agent-store");

const overlayDisplay = () =>
  document
    .getElementById("prophet-agent-overlay")
    ?.shadowRoot?.querySelector<HTMLElement>(".viewport-border")?.style.display;

const button = (selector: string) =>
  document.querySelector<HTMLButtonElement>(selector);

describe("every extension message, from its sender to its receiver", () => {
  beforeAll(async () => {
    createClerkClient.mockResolvedValue({ session: null });
    document.body.innerHTML =
      '<button data-open-prophet="">Open Prophet</button><div id="root"></div><div id="panel"></div>';

    await fake.load({ as: "background", fn: () => import("./background") });
    await fake.load({ as: TAB, fn: () => import("./content") });
    await act(async () => {
      await fake.load({ as: "options", fn: () => import("./options") });
    });
    const { App } = await import("./app");
    const panelRoot = createRoot(button("#panel") ?? document.body);
    await act(async () =>
      fake.run({
        as: "panel",
        fn: () =>
          panelRoot.render(
            <QueryClientProvider client={new QueryClient()}>
              <App />
            </QueryClientProvider>,
          ),
      }),
    );
    await act(settle);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    fake.sent.length = 0;
  });

  const fromPanel = <T,>(send: () => Promise<T>) =>
    fake.run({ as: "panel", fn: send });

  it("EXECUTE_TOOL: the panel runs a tool in the background and gets its result", async () => {
    navigate.mockResolvedValue({ success: true, data: "Navigated" });

    const result = await fromPanel(() =>
      messages.executeToolViaBackground({
        toolName: "navigate",
        toolInput: { url: "https://example.com" },
      }),
    );

    expect(navigate).toHaveBeenCalledWith({ url: "https://example.com" });
    expect(result).toEqual({
      success: true,
      data: "Navigated",
      durationMs: expect.any(Number),
    });
  });

  it("EXECUTE_TOOL: an unknown tool and a throwing tool come back as failed results", async () => {
    navigate.mockRejectedValue(new Error("Debugger detached"));

    expect(
      await fromPanel(() =>
        messages.executeToolViaBackground({
          toolName: "teleport",
          toolInput: {},
        }),
      ),
    ).toEqual({
      success: false,
      error: "Unknown tool: teleport",
      durationMs: 0,
    });
    expect(
      await fromPanel(() =>
        messages.executeToolViaBackground({
          toolName: "navigate",
          toolInput: {},
        }),
      ),
    ).toEqual({
      success: false,
      error: "Debugger detached",
      durationMs: expect.any(Number),
    });
  });

  it("GET_AUTH_TOKEN: the panel gets the background's Clerk token, or none", async () => {
    createClerkClient.mockResolvedValue({
      session: { getToken: () => Promise.resolve("jwt-abc") },
    });
    expect(await fromPanel(messages.requestAuthToken)).toBe("jwt-abc");

    createClerkClient.mockResolvedValue({ session: null });
    expect(await fromPanel(messages.requestAuthToken)).toBeUndefined();
  });

  it("AGENT_ACTIVE and AGENT_INACTIVE: the panel shows and hides the tab overlay", async () => {
    expect(
      await fromPanel(() =>
        messages.sendToTab({ tabId: 7, message: { type: "AGENT_ACTIVE" } }),
      ),
    ).toEqual({ success: true });
    expect(overlayDisplay()).toBe("block");

    expect(
      await fromPanel(() =>
        messages.sendToTab({ tabId: 7, message: { type: "AGENT_INACTIVE" } }),
      ),
    ).toEqual({ success: true });
    expect(overlayDisplay()).toBe("none");
  });

  it("AGENT_ABORT: Stop on the page stops the panel's Run and the background hides the overlay", async () => {
    await fromPanel(() =>
      messages.sendToTab({ tabId: 7, message: { type: "AGENT_ACTIVE" } }),
    );
    const run = new AbortController();
    await act(async () => {
      useAgentStore.setState({ abortController: run, isActive: true });
    });

    const stop = document
      .getElementById("prophet-agent-overlay")
      ?.shadowRoot?.querySelector<HTMLButtonElement>(".pause-button");
    await act(async () => {
      fake.run({ as: TAB, fn: () => stop?.click() });
      await settle();
    });

    expect(run.signal.aborted).toBe(true);
    expect(fake.sent).toContainEqual(
      expect.objectContaining({
        to: { tabId: 7 },
        message: { type: "AGENT_INACTIVE" },
      }),
    );
    expect(overlayDisplay()).toBe("none");
  });

  it("OPEN_SIDE_PANEL: the /auth-success button opens the side panel on its tab", async () => {
    fake.run({ as: TAB, fn: () => button("[data-open-prophet]")?.click() });
    await settle();

    expect(chrome.sidePanel.open).toHaveBeenCalledWith({
      tabId: 7,
      windowId: 1,
    });
  });

  it("SIGN_OUT: signing out on the options page reloads the panel", async () => {
    const signOut = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Sign Out",
    );
    await act(async () => {
      fake.run({ as: "options", fn: () => signOut?.click() });
      await settle();
    });

    expect(reload).toHaveBeenCalledTimes(1);
  });
});
