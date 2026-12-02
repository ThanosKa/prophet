import { useMountEffect } from "@/hooks/use-mount-effect";
import {
  useMutation,
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { useChatStore } from "@/store/chat-store";
import { apiClient } from "@/lib/api";
import { USER_FACING_TEXT, UserFacingError } from "@/lib/user-facing-errors";

type ChatsPage = NonNullable<
  Awaited<ReturnType<typeof apiClient.getChats>>["data"]
>;

export function useChats() {
  const queryClient = useQueryClient();
  const { setChats, addChat, removeChat } = useChatStore();

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    error,
  } = useInfiniteQuery<
    ChatsPage,
    Error,
    InfiniteData<ChatsPage, string | undefined>,
    string[],
    string | undefined
  >({
    queryKey: ["chats"],
    queryFn: async ({ pageParam }) => {
      const response = await apiClient.getChats(15, pageParam);
      if (response.data) {
        return response.data;
      }
      return { chats: [], hasMore: false };
    },
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor?.beforeUpdatedAt,
    staleTime: 1000 * 60 * 5,
  });

  const chats = data?.pages.flatMap((page) => page.chats) ?? [];

  useMountEffect(() => {
    let syncedPages: InfiniteData<ChatsPage, string | undefined> | undefined;
    const syncChats = () => {
      const pages = queryClient.getQueryData<
        InfiniteData<ChatsPage, string | undefined>
      >(["chats"]);
      if (pages === syncedPages) return;
      syncedPages = pages;
      const loaded = pages?.pages.flatMap((page) => page.chats) ?? [];
      if (loaded.length > 0) setChats(loaded);
    };

    syncChats();
    return queryClient.getQueryCache().subscribe((event) => {
      const queryKey: unknown = event.query.queryKey;
      if (Array.isArray(queryKey) && queryKey[0] === "chats") syncChats();
    });
  });

  const createMutation = useMutation({
    mutationFn: (title: string) => apiClient.createChat(title),
    onSuccess: (response) => {
      if (response.data) {
        addChat(response.data);
        void queryClient.invalidateQueries({ queryKey: ["chats"] });
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (chatId: string) => apiClient.deleteChat(chatId),
    onMutate: async (chatId: string) => {
      await queryClient.cancelQueries({ queryKey: ["chats"] });
      removeChat(chatId);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["chats"] });
    },
  });

  const createChatAsync = async (title: string) => {
    const response = await createMutation.mutateAsync(title);
    if (!response.data)
      throw new UserFacingError(response.error || USER_FACING_TEXT.generic);
    return response.data;
  };

  const loadMore = () => {
    if (hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  };

  return {
    chats,
    isLoading,
    error,
    createChat: createMutation.mutate,
    createChatAsync,
    isCreating: createMutation.isPending,
    deleteChat: deleteMutation.mutate,
    isDeleting: deleteMutation.isPending,
    deletingChatId: deleteMutation.variables,
    loadMore,
    hasMore: hasNextPage ?? false,
    isLoadingMore: isFetchingNextPage,
  };
}
