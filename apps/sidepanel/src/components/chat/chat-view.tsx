import { useRef, useState, type RefObject } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import {
  EnhancedMessageList,
  type EnhancedMessageListHandle,
} from "./enhanced-message-list";
import { EnhancedChatInput, type OnSend } from "./enhanced-chat-input";
import { ChatBanner, type ChatBannerProps } from "./chat-banner";
import { ReviewPrompt } from "./review-prompt";
import type { ToolCallView } from "./tool-call-collapsible";
import { Suggestions, Suggestion } from "@/components/ai-elements/suggestion";
import type { Message } from "@prophet/shared/types";

type AgentMessage = {
  toolCalls?: ToolCallView[];
} & Message;

type ChatViewProps = {
  messages: AgentMessage[];
  isLoading?: boolean;
  isStreaming?: boolean;
  currentToolCall?: ToolCallView | null;
  onSend: OnSend;
  onAbort?: () => void;
  disabled?: boolean;
  inputPlaceholder?: string;
  suggestions?: string[];
  hasMore?: boolean;
  isLoadingOlder?: boolean;
  onLoadOlder?: () => void;
} & ChatBannerProps;

function ScrollToBottomOnMount({
  listRef,
}: {
  listRef: RefObject<EnhancedMessageListHandle | null>;
}) {
  useMountEffect(() => {
    listRef.current?.scrollToBottom();
  });
  return null;
}

export function ChatView({
  messages,
  isLoading,
  isStreaming,
  currentToolCall,
  onSend,
  onAbort,
  disabled,
  inputPlaceholder,
  suggestions,
  hasMore,
  isLoadingOlder,
  onLoadOlder,
  error,
  errorInfo,
  retryAfter,
  remaining,
  notice,
  onDismissError,
  onDismissNotice,
}: ChatViewProps) {
  const messageListRef = useRef<EnhancedMessageListHandle>(null);
  const showSuggestions =
    suggestions && suggestions.length > 0 && messages.length === 0;
  const [growth, setGrowth] = useState({
    length: messages.length,
    count: 0,
  });

  if (growth.length !== messages.length) {
    setGrowth({
      length: messages.length,
      count: messages.length > growth.length ? growth.count + 1 : growth.count,
    });
  }

  const handleSuggestionClick = (suggestion: string) => {
    void onSend({ message: suggestion });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <EnhancedMessageList
        ref={messageListRef}
        messages={messages}
        isLoading={isLoading}
        isStreaming={isStreaming}
        currentToolCall={currentToolCall}
        hasMore={hasMore}
        isLoadingOlder={isLoadingOlder}
        onLoadOlder={onLoadOlder}
      />
      {showSuggestions && (
        <div className="px-4 pb-2">
          <Suggestions>
            {suggestions.map((suggestion) => (
              <Suggestion
                key={suggestion}
                suggestion={suggestion}
                onClick={handleSuggestionClick}
              />
            ))}
          </Suggestions>
        </div>
      )}
      {growth.count > 0 && (
        <ScrollToBottomOnMount key={growth.count} listRef={messageListRef} />
      )}
      <ChatBanner
        error={error}
        errorInfo={errorInfo}
        retryAfter={retryAfter}
        remaining={remaining}
        notice={notice}
        onDismissError={onDismissError}
        onDismissNotice={onDismissNotice}
      />
      <ReviewPrompt isRunning={Boolean(isStreaming)} />
      <EnhancedChatInput
        onSend={onSend}
        disabled={disabled}
        isRunning={Boolean(isStreaming)}
        onAbort={onAbort}
        placeholder={inputPlaceholder}
      />
    </div>
  );
}
