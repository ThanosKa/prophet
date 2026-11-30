import { useInfiniteQuery, type InfiniteData } from "@tanstack/react-query";
import { useChatStore } from "@/store/chat-store";
import { apiClient } from "@/lib/api";

type MessagesPage = NonNullable<
  Awaited<ReturnType<typeof apiClient.getMessages>>["data"]
>;

function seedMessages({
  chatId,
  page,
}: {
  chatId: string;
  page: MessagesPage;
}) {
  const { messages, setMessages } = useChatStore.getState();
  const existing = messages[chatId];
  if (existing && existing.length > 0) return;

  const byId = new Map<string, MessagesPage["messages"][number]>();
  for (const msg of page.messages) byId.set(msg.id, msg);

  const allMessages = Array.from(byId.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  if (allMessages.length > 0) setMessages(chatId, allMessages);
}

export function useMessages(chatId: string | null) {
  const { prependMessages } = useChatStore();

  const { fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, error } =
    useInfiniteQuery<
      MessagesPage,
      Error,
      InfiniteData<MessagesPage, string | undefined>,
      (string | null)[],
      string | undefined
    >({
      queryKey: ["messages", chatId],
      queryFn: async ({ pageParam }) => {
        if (!chatId) return { messages: [], nextCursor: null, hasMore: false };
        const response = await apiClient.getMessages(chatId, 50, pageParam);
        if (response.data) {
          if (pageParam === undefined)
            seedMessages({ chatId, page: response.data });
          return response.data;
        }
        return { messages: [], nextCursor: null, hasMore: false };
      },
      initialPageParam: undefined,
      getNextPageParam: (lastPage) => lastPage.nextCursor?.beforeCreatedAt,
      enabled: !!chatId && !chatId.startsWith("draft-"),
      staleTime: 1000 * 60 * 5,
    });

  const loadOlder = () => {
    if (hasNextPage && !isFetchingNextPage) {
      void fetchNextPage().then((result) => {
        if (result.data && chatId) {
          const lastPage = result.data.pages[result.data.pages.length - 1];
          if (lastPage) {
            prependMessages(chatId, lastPage.messages);
          }
        }
      });
    }
  };

  return {
    isLoading,
    error,
    loadOlder,
    hasMore: hasNextPage ?? false,
    isLoadingOlder: isFetchingNextPage,
  };
}
