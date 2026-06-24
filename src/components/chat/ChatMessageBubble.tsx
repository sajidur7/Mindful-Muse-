import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type ChatMessageBubbleProps = {
  isMine: boolean;
  children: ReactNode;
  timestamp?: string;
  label?: string;
  /** Skip inner bubble background (e.g. image attachments) */
  unstyledContent?: boolean;
};

export function ChatMessageBubble({
  isMine,
  children,
  timestamp,
  label,
  unstyledContent = false,
}: ChatMessageBubbleProps) {
  return (
    <div className={cn('flex', isMine ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[80%] rounded-2xl text-sm', isMine ? 'rounded-br-md' : 'rounded-bl-md')}>
        {unstyledContent ? (
          children
        ) : (
          <div
            className={cn(
              'px-4 py-2.5 leading-relaxed whitespace-pre-wrap',
              isMine ? 'bg-primary text-primary-foreground' : 'bg-muted',
            )}
          >
            {!isMine && label && <p className="text-[11px] font-medium mb-1 opacity-80">{label}</p>}
            {children}
          </div>
        )}
        {timestamp && (
          <p
            className={cn(
              'text-[10px] mt-1 px-1 text-muted-foreground',
              isMine ? 'text-right' : 'text-left',
            )}
          >
            {timestamp}
          </p>
        )}
      </div>
    </div>
  );
}
