import { useMountEffect } from "@/hooks/use-mount-effect";
import { logger } from "@/lib/logger";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useChats } from "@/hooks/use-chats";
import { useMessages } from "@/hooks/use-messages";
import { useAgentChat } from "@/hooks/use-agent-chat";
import { useChatStore } from "@/store/chat-store";
import { useUIStore, type Theme } from "@/store/ui-store";
import { useAgentStore } from "@/store/agent-store";
import { AppShell } from "@/components/layout/app-shell";
import { WelcomeScreen } from "@/components/chat/welcome-screen";
import { ChatView } from "@/components/chat/chat-view";
import { SignInButton } from "@/components/auth/sign-in-button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { apiClient } from "@/lib/api";
import { describeThrownError } from "@/lib/user-facing-errors";
import { shouldReloadForSessionCookie } from "@/lib/clerk-session-cookie";
import { config } from "@/lib/config";
import type { ImageData } from "@prophet/shared/schemas/agent";

async function requestAutoTitle(chatId: string) {
  try {
    const response = await apiClient.autoTitleChat(chatId);
    return response.data?.title;
  } catch (err) {
    logger.error("App", "Failed to auto-generate title:", err);
    return undefined;
  }
}

type ContextUsage = {
  contextTokens: number;
  contextInputTokens: number;
  contextOutputTokens: number;
  contextReasoningTokens: number;
  contextCachedInputTokens: number;
};

function SessionReloadListeners({
  isSignedIn,
}: {
  isSignedIn: boolean | undefined;
}) {
  useMountEffect(() => {
    const handleSignOutMessage = (message: { type?: string }) => {
      if (message?.type === "SIGN_OUT" && isSignedIn) {
        window.location.reload();
      }
    };
    chrome.runtime.onMessage.addListener(handleSignOutMessage);
    return () => chrome.runtime.onMessage.removeListener(handleSignOutMessage);
  });

  useMountEffect(() => {
    const syncHostname = new URL(config.clerkSyncHost).hostname;
    const handleCookieChange = (change: chrome.cookies.CookieChangeInfo) => {
      if (shouldReloadForSessionCookie({ change, isSignedIn, syncHostname })) {
        logger.log("App", "Clerk session changed, reloading sidepanel");
        window.location.reload();
      }
    };

    chrome.cookies.onChanged.addListener(handleCookieChange);

    return () => {
      chrome.cookies.onChanged.removeListener(handleCookieChange);
    };
  });

  return null;
}

function ContextUsageSync({ usage }: { usage: ContextUsage | null }) {
  useMountEffect(() => {
    const { setContextUsage, resetContextTokens } = useUIStore.getState();
    if (usage) {
      setContextUsage(usage);
    } else {
      resetContextTokens();
    }
  });

  return null;
}

export function App() {
  const { isSignedIn } = useAuth();

  return (
    <>
      <SessionReloadListeners
        key={String(isSignedIn)}
        isSignedIn={isSignedIn}
      />
      <AppContent />
    </>
  );
}

function AppContent() {
  const queryClient = useQueryClient();
  const { isSignedIn, user } = useAuth();
  const {
    chats,
    isLoading: chatsLoading,
    createChatAsync,
    deleteChat,
    deletingChatId,
    loadMore,
    hasMore: chatsHasMore,
    isLoadingMore: isLoadingMoreChats,
  } = useChats();
  const {
    activeChatId,
    setActiveChatId,
    isStreaming,
    messages: messagesByChat,
  } = useChatStore();
  const {
    isLoading: messagesLoading,
    loadOlder,
    hasMore,
    isLoadingOlder,
  } = useMessages(activeChatId);
  const {
    sendMessage,
    abort,
    currentToolCall,
    error,
    setError,
    showError,
    errorInfo,
    retryAfter,
    remaining,
    notice,
    setNotice,
  } = useAgentChat();

  useMountEffect(() => {
    const handleStatusUpdate = (message: { type: string; status: string }) => {
      if (message.type === "AGENT_STATUS_UPDATE") {
        useAgentStore.getState().addAction(message.status);
      }
    };
    chrome.runtime.onMessage.addListener(handleStatusUpdate);
    return () => chrome.runtime.onMessage.removeListener(handleStatusUpdate);
  });

  useMountEffect(() => {
    const handleAbortFromPage = (message: { type?: string }) => {
      if (message?.type === "AGENT_ABORT") {
        abort();
      }
    };
    chrome.runtime.onMessage.addListener(handleAbortFromPage);
    return () => chrome.runtime.onMessage.removeListener(handleAbortFromPage);
  });

  useMountEffect(() => {
    const applyTheme = (theme: Theme) => {
      document.documentElement.classList.remove("light", "dark");
      document.documentElement.classList.add(theme);
    };
    applyTheme(useUIStore.getState().theme);
    return useUIStore.subscribe((state, previous) => {
      if (state.theme !== previous.theme) applyTheme(state.theme);
    });
  });

  const handleNewChat = () => {
    const draftId = `draft-${crypto.randomUUID()}`;
    setActiveChatId(draftId);
  };

  const handleSelectChat = (chatId: string) => {
    if (isStreaming && activeChatId !== chatId) {
      abort();
    }
    setActiveChatId(chatId);
  };

  const handleDeleteChat = (chatId: string) => {
    deleteChat(chatId);
    if (activeChatId === chatId) {
      setActiveChatId(null);
    }
  };

  const handleSendMessage = async ({
    message: content,
    image,
  }: {
    message: string;
    image?: ImageData;
  }): Promise<boolean> => {
    let chatId = activeChatId;
    if (!chatId || chatId.startsWith("draft-")) {
      try {
        const chat = await createChatAsync("New Chat");
        chatId = chat.id;
        setActiveChatId(chatId);
      } catch (err) {
        logger.error("App", "Failed to create chat:", err);
        showError(describeThrownError(err));
        return false;
      }
    }

    const sentChatId = chatId;
    void sendMessage(sentChatId, content, image).then(() =>
      triggerAutoTitle(sentChatId),
    );
    return true;
  };

  const triggerAutoTitle = async (chatId: string) => {
    const storeChats = useChatStore.getState().chats;
    const currentChat = storeChats.find((c) => c?.id === chatId);
    if (!currentChat) return;

    if (currentChat.title.startsWith("New Chat")) {
      const newTitle = await requestAutoTitle(chatId);
      if (newTitle) {
        const { updateChat } = useChatStore.getState();
        updateChat(chatId, { title: newTitle });
        void queryClient.invalidateQueries({ queryKey: ["chats"] });
      }
    }
  };

  if (!isSignedIn) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center gap-6 p-6 bg-[var(--chatbot-bg)]">
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">
            Prophet
          </h1>
          <p className="text-sm text-muted-foreground text-center max-w-xs">
            Your AI-powered browser assistant
          </p>
        </div>

        <div className="w-full max-w-xs space-y-4">
          <SignInButton />
          <p className="text-xs text-muted-foreground text-center">
            Secure authentication powered by Clerk
          </p>
        </div>
      </div>
    );
  }

  if (chatsLoading) {
    return (
      <div className="h-screen w-screen flex flex-col bg-[var(--chatbot-bg)]">
        <div className="h-12 border-b flex items-center justify-between px-3 bg-[var(--chatbot-muted)]">
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-6 w-6 rounded-full" />
        </div>
        <div className="flex-1 flex items-center justify-center">
          <Spinner className="h-8 w-8" />
        </div>
      </div>
    );
  }

  const activeChat = chats.find((c) => c?.id === activeChatId);
  const contextUsage: ContextUsage | null = activeChat
    ? {
        contextTokens: activeChat.contextTokens,
        contextInputTokens: activeChat.contextInputTokens,
        contextOutputTokens: activeChat.contextOutputTokens,
        contextReasoningTokens: activeChat.contextReasoningTokens,
        contextCachedInputTokens: activeChat.contextCachedInputTokens,
      }
    : null;
  const activeMessages = activeChatId
    ? (messagesByChat[activeChatId] ?? [])
    : [];

  return (
    <>
      {activeChatId && (
        <ContextUsageSync
          key={JSON.stringify([activeChatId, contextUsage])}
          usage={contextUsage}
        />
      )}
      <AppShell
        chatTitle={activeChat?.title}
        chats={chats}
        activeChatId={activeChatId}
        deletingChatId={deletingChatId}
        onSelectChat={handleSelectChat}
        onDeleteChat={handleDeleteChat}
        onNewChat={handleNewChat}
        hasMore={chatsHasMore}
        isLoadingMore={isLoadingMoreChats}
        onLoadMore={loadMore}
      >
        {activeChatId ? (
          <ChatView
            messages={activeMessages}
            isLoading={messagesLoading}
            isStreaming={isStreaming}
            currentToolCall={currentToolCall}
            onSend={handleSendMessage}
            onAbort={abort}
            disabled={isStreaming}
            inputPlaceholder={
              user?.creditsRemaining === 0
                ? "Upgrade to continue chatting"
                : "Ask anything..."
            }
            hasMore={hasMore}
            isLoadingOlder={isLoadingOlder}
            onLoadOlder={loadOlder}
            error={error}
            errorInfo={errorInfo}
            retryAfter={retryAfter}
            remaining={remaining}
            notice={notice}
            onDismissError={() => setError(null)}
            onDismissNotice={() => setNotice(null)}
          />
        ) : (
          <WelcomeScreen
            onSend={handleSendMessage}
            disabled={isStreaming}
            error={error}
            errorInfo={errorInfo}
            retryAfter={retryAfter}
            remaining={remaining}
            notice={notice}
            onDismissError={() => setError(null)}
            onDismissNotice={() => setNotice(null)}
          />
        )}
      </AppShell>
    </>
  );
}
