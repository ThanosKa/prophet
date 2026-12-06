import { vi, type Mock } from "vitest";

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
) => unknown;

export type FakeContext =
  | "background"
  | "panel"
  | "options"
  | { tabId: number };

export type SentMessage = {
  from: FakeContext;
  to: "runtime" | { tabId: number };
  message: unknown;
};

const WINDOW_ID = 1;

const spy = <T extends (...args: never[]) => unknown>(impl: T): Mock<T> =>
  vi.fn(impl);

const listenerSpy = () => spy((_listener: unknown) => {});

const isTab = (context: FakeContext): context is { tabId: number } =>
  typeof context === "object";

const sameContext = ({ a, b }: { a: FakeContext; b: FakeContext }) =>
  isTab(a) && isTab(b) ? a.tabId === b.tabId : a === b;

const overWire = (value: unknown): unknown =>
  value === undefined ? undefined : JSON.parse(JSON.stringify(value));

export function createFakeChrome({
  activeTabId = 7,
}: { activeTabId?: number | null } = {}) {
  let current: FakeContext = "panel";
  const registered: Array<{ context: FakeContext; listener: Listener }> = [];
  const sent: SentMessage[] = [];

  const senderFor = (from: FakeContext): chrome.runtime.MessageSender =>
    isTab(from)
      ? {
          id: "fake-extension",
          tab: { id: from.tabId, windowId: WINDOW_ID } as chrome.tabs.Tab,
          frameId: 0,
        }
      : { id: "fake-extension" };

  const deliver = ({ from, to, message }: SentMessage): Promise<unknown> => {
    sent.push({ from, to, message });
    const targets = registered.filter(({ context }) =>
      to === "runtime"
        ? !isTab(context) && !sameContext({ a: context, b: from })
        : isTab(context) && context.tabId === to.tabId,
    );
    if (targets.length === 0) {
      return Promise.reject(
        new Error(
          "Could not establish connection. Receiving end does not exist.",
        ),
      );
    }
    return new Promise((resolve) => {
      let answered = false;
      let keepOpen = false;
      const sendResponse = (response?: unknown) => {
        if (answered) return;
        answered = true;
        resolve(overWire(response));
      };
      for (const { context, listener } of targets) {
        const previous = current;
        current = context;
        try {
          if (
            listener(overWire(message), senderFor(from), sendResponse) === true
          )
            keepOpen = true;
        } finally {
          current = previous;
        }
      }
      if (!keepOpen && !answered) resolve(undefined);
    });
  };

  const runtime = {
    id: "fake-extension",
    lastError: undefined as chrome.runtime.LastError | undefined,
    onMessage: {
      addListener: (listener: Listener) => {
        registered.push({ context: current, listener });
      },
      removeListener: (listener: Listener) => {
        const index = registered.findIndex((r) => r.listener === listener);
        if (index !== -1) registered.splice(index, 1);
      },
    },
    onConnect: { addListener: listenerSpy() },
    sendMessage(message: unknown, callback?: (response: unknown) => void) {
      const delivery = deliver({ from: current, to: "runtime", message });
      if (!callback) return delivery;
      delivery.then(callback, (error: Error) => {
        runtime.lastError = { message: error.message };
        callback(undefined);
        runtime.lastError = undefined;
      });
      return undefined;
    },
  };

  const tabs = {
    query: spy(async () =>
      activeTabId === null ? [] : [{ id: activeTabId, windowId: WINDOW_ID }],
    ),
    sendMessage: (tabId: number, message: unknown) =>
      deliver({ from: current, to: { tabId }, message }),
    remove: spy(async () => {}),
    onRemoved: { addListener: listenerSpy() },
    onUpdated: { addListener: listenerSpy(), removeListener: listenerSpy() },
    onActivated: { addListener: listenerSpy(), removeListener: listenerSpy() },
  };

  const chromeFake = {
    runtime,
    tabs,
    sidePanel: {
      setPanelBehavior: spy(async () => {}),
      open: spy(async () => {}),
    },
    cookies: {
      onChanged: { addListener: listenerSpy(), removeListener: listenerSpy() },
    },
    storage: {
      local: {
        get: spy(async () => ({})),
        set: spy(async () => {}),
        onChanged: {
          addListener: listenerSpy(),
          removeListener: listenerSpy(),
        },
      },
    },
  };

  return {
    chrome: chromeFake,
    sent,
    run<T>({ as, fn }: { as: FakeContext; fn: () => T }): T {
      const previous = current;
      current = as;
      try {
        return fn();
      } finally {
        current = previous;
      }
    },
    async load<T>({ as, fn }: { as: FakeContext; fn: () => Promise<T> }) {
      const previous = current;
      current = as;
      try {
        return await fn();
      } finally {
        current = previous;
      }
    },
    listen({ as }: { as: FakeContext }) {
      const received: unknown[] = [];
      registered.push({
        context: as,
        listener: (message) => {
          received.push(message);
          return undefined;
        },
      });
      return received;
    },
    answer({
      as,
      reply,
    }: {
      as: FakeContext;
      reply: (message: unknown) => unknown;
    }) {
      registered.push({
        context: as,
        listener: (message, _sender, sendResponse) => {
          const response = reply(message);
          if (response !== undefined) sendResponse(response);
          return undefined;
        },
      });
    },
    listenerCount: ({ as }: { as: FakeContext }) =>
      registered.filter(({ context }) => sameContext({ a: context, b: as }))
        .length,
  };
}

export type FakeChrome = ReturnType<typeof createFakeChrome>;

export const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
