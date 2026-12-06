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
import { showTabOverlay, type TabOverlay } from "@/lib/tab-overlay";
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
  const overlayRef = useRef<TabOverlay | null>(null);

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

        overlayRef.current?.release();
        overlayRef.current = showTabOverlay();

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
        overlayRef.current?.end();
        overlayRef.current = null;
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
