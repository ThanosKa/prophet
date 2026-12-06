import { useState, useRef } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { useChatStore } from "@/store/chat-store";
import { useUIStore } from "@/store/ui-store";
import { useAgentStore } from "@/store/agent-store";
import { useReviewPromptStore } from "@/store/review-prompt-store";
import { runAgentLoop } from "@/lib/agent/agent-loop";
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";
import { createMockAdapters } from "@/lib/agent/mock-agent";
import {
  reduceRunView,
  startRunView,
  type RunView,
} from "@/lib/agent/run-view";
import { sendToTab } from "@/lib/extension-messages";
import { describeThrownError, type ErrorInfo } from "@/lib/user-facing-errors";
import type { ImageData } from "@prophet/shared/schemas/agent";
import type { ToolCallView } from "@/components/chat/tool-call-collapsible";

type Banner = {
  error: string | null;
  errorInfo: ErrorInfo | null;
  retryAfter: number | null;
  remaining: number | null;
  notice: string | null;
};

const NO_BANNER: Banner = {
  error: null,
  errorInfo: null,
  retryAfter: null,
  remaining: null,
  notice: null,
};

async function runGuarded({
  run,
  onError,
  onSettled,
}: {
  run: () => Promise<void>;
  onError: (error: unknown) => void;
  onSettled: () => void;
}) {
  try {
    await run();
  } catch (error) {
    onError(error);
  } finally {
    onSettled();
  }
}

async function forEachEvent<T>({
  stream,
  signal,
  onEvent,
}: {
  stream: AsyncIterable<T>;
  signal: AbortSignal;
  onEvent: (event: T) => void;
}) {
  for await (const event of stream) {
    if (signal.aborted) break;
    onEvent(event);
  }
}

export function useAgentChat() {
  const { addMessage, updateMessage, setStreaming } = useChatStore();
  const { selectedModel, setContextUsage, enableThinking } = useUIStore();
  const {
    createAbortController,
    abort: abortAgentStore,
    setActive,
  } = useAgentStore();
  const [banner, setBanner] = useState<Banner>(NO_BANNER);
  const [currentToolCall, setCurrentToolCall] = useState<ToolCallView | null>(
    null,
  );
  const activeRunRef = useRef<AbortController | null>(null);
  const overlayTabIdRef = useRef<number | null>(null);
  const overlayListenersRef = useRef<{
    onUpdated: (tabId: number, changeInfo: chrome.tabs.OnUpdatedInfo) => void;
    onActivated: (activeInfo: chrome.tabs.OnActivatedInfo) => void;
  } | null>(null);

  const setError = (error: string | null) =>
    setBanner((b) => ({ ...b, error }));
  const setNotice = (notice: string | null) =>
    setBanner((b) => ({ ...b, notice }));
  const showError = (error: string) => setBanner({ ...NO_BANNER, error });

  useMountEffect(() =>
    useChatStore.subscribe((state, prev) => {
      if (state.activeChatId !== prev.activeChatId) setBanner(NO_BANNER);
    }),
  );

  const cleanupOverlayListeners = () => {
    const listeners = overlayListenersRef.current;
    if (listeners) {
      chrome.tabs.onUpdated.removeListener(listeners.onUpdated);
      chrome.tabs.onActivated.removeListener(listeners.onActivated);
      overlayListenersRef.current = null;
    }
    overlayTabIdRef.current = null;
  };

  const sendAgentActiveToTab = (tabId: number) => {
    sendToTab({ tabId, message: { type: "AGENT_ACTIVE" } }).catch(() => {
      setTimeout(() => {
        sendToTab({ tabId, message: { type: "AGENT_ACTIVE" } }).catch(() => {});
      }, 250);
    });
  };

  const showRunView = ({
    chatId,
    prev,
    next,
  }: {
    chatId: string;
    prev: RunView;
    next: RunView;
  }) => {
    if (next.assistant !== prev.assistant) {
      updateMessage(chatId, next.assistant.id, next.assistant);
    }
    if (next.currentToolCall !== prev.currentToolCall) {
      setCurrentToolCall(next.currentToolCall);
    }
    if (next.contextUsage && next.contextUsage !== prev.contextUsage) {
      setContextUsage(next.contextUsage);
    }
    if (next.notice !== prev.notice) setNotice(next.notice);
    const { error } = next;
    if (error && error !== prev.error) setBanner((b) => ({ ...b, ...error }));
  };

  const sendMessage = async (
    chatId: string,
    content: string,
    image?: ImageData,
  ) => {
    activeRunRef.current?.abort();

    setActive(true);
    const run = createAbortController();
    activeRunRef.current = run;
    const { signal } = run;

    await runGuarded({
      run: async () => {
        setBanner(NO_BANNER);
        setStreaming(true);
        setCurrentToolCall(null);

        cleanupOverlayListeners();

        void chrome.tabs
          .query({ active: true, currentWindow: true })
          .then(([tab]) => {
            if (!tab?.id) return;

            overlayTabIdRef.current = tab.id;
            sendAgentActiveToTab(tab.id);

            const onUpdated = (
              updatedTabId: number,
              changeInfo: chrome.tabs.OnUpdatedInfo,
            ) => {
              if (updatedTabId !== overlayTabIdRef.current) return;
              if (changeInfo.status === "complete") {
                sendAgentActiveToTab(updatedTabId);
              }
            };

            const onActivated = (activeInfo: chrome.tabs.OnActivatedInfo) => {
              const prevTabId = overlayTabIdRef.current;
              overlayTabIdRef.current = activeInfo.tabId;

              if (prevTabId && prevTabId !== activeInfo.tabId) {
                sendToTab({
                  tabId: prevTabId,
                  message: { type: "AGENT_INACTIVE" },
                }).catch(() => {});
              }

              sendAgentActiveToTab(activeInfo.tabId);
            };

            chrome.tabs.onUpdated.addListener(onUpdated);
            chrome.tabs.onActivated.addListener(onActivated);
            overlayListenersRef.current = { onUpdated, onActivated };
          });

        let view = startRunView({
          chatId,
          userMessageId: crypto.randomUUID(),
          assistantMessageId: crypto.randomUUID(),
          content,
          hasImage: Boolean(image),
          createdAt: new Date(),
        });
        addMessage(chatId, view.user);
        addMessage(chatId, view.assistant);

        await forEachEvent({
          stream: runAgentLoop({
            baseUrl: config.useDevApi
              ? `${config.apiUrl}/api/agent/chat/dev`
              : `${config.apiUrl}/api/agent/chat`,
            chatId,
            userMessage: content,
            model: selectedModel,
            image,
            signal,
            enableThinking,
            ...(config.useMockApi &&
              createMockAdapters({ userMessage: content, enableThinking })),
          }),
          signal,
          onEvent: (event) => {
            const next = reduceRunView(view, event);
            showRunView({ chatId, prev: view, next });
            view = next;
          },
        });

        if (view.outcome === "succeeded" && !signal.aborted) {
          void useReviewPromptStore.getState().recordSuccessfulRun();
        }
      },
      onError: (err) => {
        if (!signal.aborted) {
          logger.error("useAgentChat", "Agent run failed:", err);
          setError(describeThrownError(err));
        }
      },
      onSettled: () => {
        if (activeRunRef.current !== run) return;
        activeRunRef.current = null;
        setStreaming(false);
        setCurrentToolCall(null);
        setActive(false);
        const lastOverlayTabId = overlayTabIdRef.current;
        cleanupOverlayListeners();
        if (lastOverlayTabId) {
          sendToTab({
            tabId: lastOverlayTabId,
            message: { type: "AGENT_INACTIVE" },
          }).catch(() => {});
        } else {
          void chrome.tabs
            .query({ active: true, currentWindow: true })
            .then(([tab]) => {
              if (tab?.id) {
                sendToTab({
                  tabId: tab.id,
                  message: { type: "AGENT_INACTIVE" },
                }).catch(() => {});
              }
            });
        }
      },
    });
  };

  const abort = () => {
    setStreaming(false);
    activeRunRef.current?.abort();
    abortAgentStore();
    setCurrentToolCall(null);
  };

  return {
    sendMessage,
    abort,
    ...banner,
    setError,
    showError,
    setNotice,
    currentToolCall,
  };
}
