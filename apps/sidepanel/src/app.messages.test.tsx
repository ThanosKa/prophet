import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createFakeChrome, settle } from "./tests/fake-chrome";

const auth = vi.hoisted(() => ({ isSignedIn: true }));

vi.mock("@/lib/agent/agent-loop", () => ({ runAgentLoop: vi.fn() }));
vi.mock("@/lib/config", () => ({
  config: {
    apiUrl: "http://localhost:3000",
    clerkSyncHost: "http://localhost:3000",
    useDevApi: false,
    useMockApi: false,
  },
}));
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    isSignedIn: auth.isSignedIn,
    user: { creditsRemaining: 100 },
  }),
}));
vi.mock("@/components/auth/sign-in-button", () => ({
  SignInButton: () => null,
}));

const fake = createFakeChrome({ activeTabId: 7 });
vi.stubGlobal("chrome", fake.chrome);
fake.answer({ as: "background", reply: () => undefined });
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
  href: window.location.href,
  origin: window.location.origin,
  pathname: window.location.pathname,
  reload,
});
Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const { App } = await import("./app");
const { useChatStore } = await import("@/store/chat-store");
const { useAgentStore } = await import("@/store/agent-store");

async function sendInAct(send: () => Promise<unknown>) {
  let response: unknown;
  await act(async () => {
    response = await send();
  });
  return response;
}

const fromOptions = (message: unknown) =>
  sendInAct(() =>
    fake.run({ as: "options", fn: () => chrome.runtime.sendMessage(message) }),
  );

const fromTab = (message: unknown) =>
  sendInAct(() =>
    fake.run({
      as: { tabId: 7 },
      fn: () => chrome.runtime.sendMessage(message),
    }),
  );

describe("side panel message listeners", () => {
  let container: HTMLDivElement;
  let root: Root;

  async function renderApp() {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    await act(async () =>
      fake.run({
        as: "panel",
        fn: () =>
          root.render(
            <QueryClientProvider client={queryClient}>
              <App />
            </QueryClientProvider>,
          ),
      }),
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    auth.isSignedIn = true;
    useChatStore.setState({ isStreaming: false });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("reloads on SIGN_OUT while signed in, and answers nothing", async () => {
    await renderApp();

    expect(await fromOptions({ type: "SIGN_OUT" })).toBeUndefined();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload on SIGN_OUT while signed out", async () => {
    auth.isSignedIn = false;
    await renderApp();

    await fromOptions({ type: "SIGN_OUT" });

    expect(reload).not.toHaveBeenCalled();
  });

  it("stops the running agent on AGENT_ABORT from the page, and answers nothing", async () => {
    await renderApp();
    const run = new AbortController();
    await act(async () => {
      useAgentStore.setState({ abortController: run, isActive: true });
      useChatStore.setState({ isStreaming: true });
    });

    expect(await fromTab({ type: "AGENT_ABORT" })).toBeUndefined();
    await act(settle);

    expect(run.signal.aborted).toBe(true);
    expect(useAgentStore.getState().abortController).toBeNull();
    expect(useAgentStore.getState().isActive).toBe(false);
    expect(useChatStore.getState().isStreaming).toBe(false);
  });

  it("ignores other messages", async () => {
    await renderApp();
    const run = new AbortController();
    await act(async () => {
      useAgentStore.setState({ abortController: run, isActive: true });
      useChatStore.setState({ isStreaming: true });
    });

    for (const message of [
      { type: "AGENT_ACTIVE" },
      { type: "OPEN_SIDE_PANEL" },
      { type: "SOMETHING_ELSE" },
    ]) {
      expect(await fromTab(message)).toBeUndefined();
    }

    expect(reload).not.toHaveBeenCalled();
    expect(run.signal.aborted).toBe(false);
    expect(useChatStore.getState().isStreaming).toBe(true);
  });

  it("removes its listeners when it unmounts", async () => {
    await renderApp();
    expect(fake.listenerCount({ as: "panel" })).toBeGreaterThan(0);

    await act(async () => root.unmount());
    root = createRoot(container);

    expect(fake.listenerCount({ as: "panel" })).toBe(0);
  });
});
