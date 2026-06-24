import { ReactNode, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { ChatMessageBubble } from '@/components/chat/ChatMessageBubble';

export type ChatThreadItem = {
  id: string;
  isMine: boolean;
  content: ReactNode;
  timestamp?: string;
  label?: string;
};

type ChatThreadProps = {
  messages: ChatThreadItem[];
  loading?: boolean;
  emptyMessage?: string;
  className?: string;
};

export function ChatThread({
  messages,
  loading = false,
  emptyMessage = 'Say hello to start the conversation.',
  className,
}: ChatThreadProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div className={cn('flex-1 overflow-y-auto p-4 space-y-3', className)}>
      {loading ? (
        <p className="text-center text-sm text-muted-foreground py-8">Loading messages…</p>
      ) : messages.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground py-8">{emptyMessage}</p>
      ) : (
        messages.map((msg) => (
          <ChatMessageBubble
            key={msg.id}
            isMine={msg.isMine}
            timestamp={msg.timestamp}
            label={msg.label}
          >
            {msg.content}
          </ChatMessageBubble>
        ))
      )}
      <div ref={messagesEndRef} />
    </div>
  );
}
