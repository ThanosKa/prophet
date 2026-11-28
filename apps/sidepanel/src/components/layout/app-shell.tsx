import type { ReactNode } from "react";
import { Header } from "./header";
import type { Chat } from "@prophet/shared/types";
import { ChatHistory } from "./chat-history";

type AppShellProps = {
  children: ReactNode;
  chatTitle?: string;
  chats: Chat[];
  activeChatId?: string | null;
  deletingChatId?: string;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onNewChat: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
};

export function AppShell({
  children,
  chatTitle,
  chats,
  activeChatId,
  deletingChatId,
  onSelectChat,
  onDeleteChat,
  onNewChat,
  hasMore,
  isLoadingMore,
  onLoadMore,
}: AppShellProps) {
  return (
    <div className="flex flex-col h-screen w-screen bg-[var(--chatbot-bg)]">
      <Header title={chatTitle} className="bg-[var(--chatbot-muted)]/95" />

      <ChatHistory
        chats={chats}
        activeChatId={activeChatId}
        deletingChatId={deletingChatId}
        onSelectChat={onSelectChat}
        onDeleteChat={onDeleteChat}
        onNewChat={onNewChat}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        onLoadMore={onLoadMore}
      />

      <main className="flex-1 flex flex-col overflow-hidden">{children}</main>
    </div>
  );
}
