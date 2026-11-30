import { Trash2, Plus, Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { observeSentinel } from "@/lib/observe-sentinel";
import { useUIStore } from "@/store/ui-store";
import type { Chat } from "@prophet/shared/types";

type ChatGroup = { label: string; chats: Chat[] };

type ChatHistoryProps = {
  chats: Chat[];
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onNewChat: () => void;
  activeChatId?: string | null;
  deletingChatId?: string;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
};

export function ChatHistory({
  chats,
  onSelectChat,
  onDeleteChat,
  onNewChat,
  activeChatId,
  deletingChatId,
  hasMore,
  isLoadingMore,
  onLoadMore,
}: ChatHistoryProps) {
  const { drawerOpen, setDrawerOpen } = useUIStore();
  const sentinelRef = observeSentinel({
    onIntersect: hasMore && !isLoadingMore ? onLoadMore : undefined,
    rootSelector: "[data-radix-scroll-area-viewport]",
    rerunKey: chats,
  });

  const handleSelect = (id: string) => {
    onSelectChat(id);
    setDrawerOpen(false);
  };

  const handleDelete = ({
    event,
    id,
  }: {
    event: React.MouseEvent;
    id: string;
  }) => {
    event.stopPropagation();
    onDeleteChat(id);
  };

  const handleNew = () => {
    onNewChat();
    setDrawerOpen(false);
  };

  const groupChatsByDate = (chats: Chat[]) => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const groups: [ChatGroup, ChatGroup, ChatGroup, ChatGroup, ChatGroup] = [
      { label: "Today", chats: [] },
      { label: "Yesterday", chats: [] },
      { label: "Previous 7 Days", chats: [] },
      { label: "Previous 30 Days", chats: [] },
      { label: "Older", chats: [] },
    ];

    chats.forEach((chat) => {
      const chatDate = new Date(chat.updatedAt);
      if (chatDate.toDateString() === today.toDateString()) {
        groups[0].chats.push(chat);
      } else if (chatDate.toDateString() === yesterday.toDateString()) {
        groups[1].chats.push(chat);
      } else if (chatDate >= sevenDaysAgo) {
        groups[2].chats.push(chat);
      } else if (chatDate >= thirtyDaysAgo) {
        groups[3].chats.push(chat);
      } else {
        groups[4].chats.push(chat);
      }
    });

    return groups.filter((g) => g.chats.length > 0);
  };

  const realChats = chats.filter((chat) => !chat.id.startsWith("draft-"));
  const groupedChats = groupChatsByDate(realChats);

  return (
    <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
      <SheetContent
        side="left"
        className="w-72 max-w-full p-0 flex flex-col bg-background border-r border-border"
      >
        <SheetHeader className="p-4 pb-2 shrink-0">
          <SheetTitle className="text-lg font-semibold flex items-center gap-2">
            <img src="/logo.svg" alt="Prophet" className="h-6 w-6" />
            Prophet
          </SheetTitle>
        </SheetHeader>

        <div className="px-4 pb-4 shrink-0">
          <Button onClick={handleNew} className="w-full" size="sm">
            <Plus className="h-4 w-4 mr-2" />
            New Chat
          </Button>
        </div>

        <Separator className="shrink-0" />

        <ScrollArea className="flex-1 px-4">
          <div className="pb-4 flex flex-col gap-6 min-w-0">
            {chats.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground text-sm">
                No chat history found.
              </div>
            ) : (
              <>
                {groupedChats.map((group) => (
                  <div
                    key={group.label}
                    className="flex flex-col gap-2 min-w-0"
                  >
                    <h4 className="text-xs font-semibold text-muted-foreground/70 uppercase tracking-wider px-2">
                      {group.label}
                    </h4>
                    <div className="flex flex-col gap-[2px] min-w-0">
                      {group.chats.map((chat) => {
                        const isDeleting = deletingChatId === chat.id;
                        return (
                          <div
                            key={chat.id}
                            onClick={() => handleSelect(chat.id)}
                            className={cn(
                              "flex items-center gap-2 p-2.5 rounded-md text-sm cursor-pointer transition-colors min-w-0 overflow-hidden",
                              "hover:bg-accent hover:text-accent-foreground",
                              activeChatId === chat.id
                                ? "bg-accent font-medium text-accent-foreground"
                                : "text-foreground/80",
                            )}
                          >
                            <span className="truncate flex-1 min-w-0 overflow-hidden">
                              {chat.title}
                            </span>

                            <div
                              role="button"
                              tabIndex={0}
                              onClick={(e) =>
                                handleDelete({ event: e, id: chat.id })
                              }
                              className={cn(
                                "shrink-0 flex-none p-1.5 rounded-md transition-all outline-none",
                                "text-muted-foreground/60",
                                !isDeleting &&
                                  "hover:text-destructive hover:bg-destructive/10",
                                isDeleting && "pointer-events-none",
                              )}
                              title="Delete chat"
                            >
                              {isDeleting ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {isLoadingMore && (
                  <div className="flex items-center justify-center py-2">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                )}
                {!isLoadingMore && !hasMore && chats.length > 0 && (
                  <div className="text-center py-4 text-muted-foreground/50 text-xs">
                    End of conversations
                  </div>
                )}
                <div ref={sentinelRef} className="h-1" />
              </>
            )}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
