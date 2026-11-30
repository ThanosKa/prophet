import { useState, useRef, useEffect } from "react";
import { useChatStore } from "@/store/chat-store";
import { useUIStore } from "@/store/ui-store";
import { useAgentStore } from "@/store/agent-store";
import { useReviewPromptStore } from "@/store/review-prompt-store";
import { runAgentLoop } from "@/lib/agent/agent-loop";
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";
import { isRecord } from "@/lib/utils";
import { chatAdapter } from "@/lib/agent/chat-adapter";
import { createMockAdapters } from "@/lib/agent/mock-agent";
import {
  USER_FACING_TEXT,
  describeThrownError,
  parseErrorDetails,
  type ErrorInfo,
} from "@/lib/user-facing-errors";
import type { ImageData } from "@prophet/shared/schemas/agent";
import type { Message } from "@prophet/shared/types";
import type { AgentStatus } from "@prophet/shared/types/agent";
import type { ToolCallView } from "@/components/chat/tool-call-collapsible";

export type AgentMessage = {
  streamingContent?: string;
} & Message;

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
  const {
    addMessage: addLegacyMessage,
    updateMessage: updateLegacyMessage,
    setStreaming,
  } = useChatStore();
  const { selectedModel, setContextUsage, enableThinking } = useUIStore();
  const {
    createAbortController,
    abort: abortAgentStore,
    setActive,
    clearActions,
  } = useAgentStore();
  const [error, setError] = useState<string | null>(null);
  const [errorInfo, setErrorInfo] = useState<ErrorInfo | null>(null);
  const [retryAfter, setRetryAfter] = useState<number | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [status, setStatus] = useState<AgentStatus>("idle");
  const [currentToolCall, setCurrentToolCall] = useState<ToolCallView | null>(
    null,
  );
  const activeRunRef = useRef<AbortController | null>(null);
  const overlayTabIdRef = useRef<number | null>(null);
  const overlayListenersRef = useRef<{
    onUpdated: (tabId: number, changeInfo: chrome.tabs.OnUpdatedInfo) => void;
    onActivated: (activeInfo: chrome.tabs.OnActivatedInfo) => void;
  } | null>(null);

  const clearBanner = () => {
    setError(null);
    setErrorInfo(null);
    setRetryAfter(null);
    setRemaining(null);
    setNotice(null);
  };

  const showError = (message: string) => {
    clearBanner();
    setError(message);
  };

  useEffect(
    () =>
      useChatStore.subscribe((state, prev) => {
        if (state.activeChatId !== prev.activeChatId) clearBanner();
      }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- React Compiler keeps clearBanner stable; the store subscription is renewed only when it changes
    [clearBanner],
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
    chrome.tabs.sendMessage(tabId, { type: "AGENT_ACTIVE" }).catch(() => {
      setTimeout(() => {
        chrome.tabs
          .sendMessage(tabId, { type: "AGENT_ACTIVE" })
          .catch(() => {});
      }, 250);
    });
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
        clearBanner();
        setStatus("submitted");
        setStreaming(true);
        setCurrentToolCall(null);
        clearActions();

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
                chrome.tabs
                  .sendMessage(prevTabId, { type: "AGENT_INACTIVE" })
                  .catch(() => {});
              }

              sendAgentActiveToTab(activeInfo.tabId);
            };

            chrome.tabs.onUpdated.addListener(onUpdated);
            chrome.tabs.onActivated.addListener(onActivated);
            overlayListenersRef.current = { onUpdated, onActivated };
          });

        const userMessageId = crypto.randomUUID();
        const userMessage = chatAdapter.addUserMessage(
          userMessageId,
          image ? `${content}\n[Image attached]` : content,
        );

        addLegacyMessage(chatId, {
          id: userMessage.id,
          chatId,
          role: "user",
          content: chatAdapter.getTextContent(userMessage),
          createdAt: userMessage.createdAt,
        });

        const assistantMessageId = crypto.randomUUID();
        const assistantMessage =
          chatAdapter.startAssistantMessage(assistantMessageId);

        addLegacyMessage(chatId, {
          id: assistantMessage.id,
          chatId,
          role: "assistant",
          content: "",
          createdAt: assistantMessage.createdAt,
        });

        const eventStream = runAgentLoop({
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
        });

        let finishedCleanly = false;
        let sawError = false;
        let truncated = false;
        let stoppedEarly = false;

        await forEachEvent({
          stream: eventStream,
          signal,
          onEvent: (event) => {
            if (event.type === "output_truncated") {
              truncated = true;
              setNotice(
                event.reducedForBalance
                  ? USER_FACING_TEXT.truncatedLowBalance
                  : USER_FACING_TEXT.truncated,
              );
              return;
            }

            if (event.type === "run_notice") {
              stoppedEarly = true;
              setNotice(event.message);
              return;
            }

            if (
              event.type === "tool_call_start" &&
              event.toolCallId &&
              event.toolName
            ) {
              setCurrentToolCall({
                id: event.toolCallId,
                name: event.toolName,
                input: isRecord(event.params) ? event.params : {},
              });
            } else if (
              event.type === "tool_call_complete" ||
              event.type === "tool_call_error"
            ) {
              setCurrentToolCall(null);
            }

            const changedMessages = chatAdapter.processEvent(event);

            const adapterStatus = chatAdapter.getStatus();
            if (adapterStatus !== status) {
              setStatus(adapterStatus);
            }

            for (const uiMessage of changedMessages) {
              const toolCalls = chatAdapter.extractToolCalls(uiMessage);
              updateLegacyMessage(chatId, uiMessage.id, {
                content: chatAdapter.getTextContent(uiMessage),
                thinkingContent: uiMessage.thinkingContent,
                toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
                parts: uiMessage.parts,
                inputTokens: uiMessage.inputTokens,
                outputTokens: uiMessage.outputTokens,
              });
            }

            if (event.type === "metrics_update" && event.metrics) {
              setContextUsage({
                contextTokens:
                  event.metrics.inputTokens + event.metrics.outputTokens,
                contextInputTokens: event.metrics.inputTokens,
                contextOutputTokens: event.metrics.outputTokens,
                contextReasoningTokens: 0,
                contextCachedInputTokens:
                  event.metrics.cacheReadInputTokens ?? 0,
              });
            }

            if (event.type === "done" || event.type === "execution_complete")
              finishedCleanly = true;

            if (event.type === "error") {
              sawError = true;
              const details = parseErrorDetails(event.details);
              setStatus("error");
              setError(event.error || USER_FACING_TEXT.generic);
              setErrorInfo({
                code: event.code,
                pricingUrl: details?.pricingUrl,
                suggestedModel: details?.suggestedModel,
                suggestDisableThinking: details?.suggestDisableThinking,
                canUpgrade: details?.canUpgrade,
              });
              if (details?.retryAfter !== undefined) {
                setRetryAfter(details.retryAfter);
              }
              if (details?.remaining !== undefined) {
                setRemaining(details.remaining);
              }
            }
          },
        });

        if (
          finishedCleanly &&
          !sawError &&
          !truncated &&
          !stoppedEarly &&
          !signal.aborted
        ) {
          void useReviewPromptStore.getState().recordSuccessfulRun();
        }
      },
      onError: (err) => {
        if (!signal.aborted) {
          logger.error("useAgentChat", "Agent run failed:", err);
          setStatus("error");
          setError(describeThrownError(err));
        }
      },
      onSettled: () => {
        if (activeRunRef.current === run) {
          activeRunRef.current = null;
          setStreaming(false);
          if (status !== "error") setStatus("idle");
          setCurrentToolCall(null);

          setActive(false);
          const lastOverlayTabId = overlayTabIdRef.current;
          cleanupOverlayListeners();
          if (lastOverlayTabId) {
            chrome.tabs
              .sendMessage(lastOverlayTabId, { type: "AGENT_INACTIVE" })
              .catch(() => {});
          } else {
            void chrome.tabs
              .query({ active: true, currentWindow: true })
              .then(([tab]) => {
                if (tab?.id) {
                  chrome.tabs
                    .sendMessage(tab.id, { type: "AGENT_INACTIVE" })
                    .catch(() => {});
                }
              });
          }
        }
      },
    });
  };

  const abort = () => {
    setStreaming(false);
    activeRunRef.current?.abort();
    abortAgentStore();
    chatAdapter.clear();
    setCurrentToolCall(null);
  };

  return {
    sendMessage,
    abort,
    error,
    setError,
    showError,
    errorInfo,
    notice,
    setNotice,
    retryAfter,
    remaining,
    currentToolCall,
  };
}
