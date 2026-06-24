import { ReactNode } from 'react';
import { Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type ChatInputBarProps = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  sending?: boolean;
  placeholder?: string;
  leading?: ReactNode;
  className?: string;
};

export function ChatInputBar({
  value,
  onChange,
  onSend,
  disabled = false,
  sending = false,
  placeholder = 'Type a message…',
  leading,
  className,
}: ChatInputBarProps) {
  return (
    <div className={cn('border-t border-border/50 p-3 flex items-center gap-2', className)}>
      {leading}
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSend();
          }
        }}
        placeholder={placeholder}
        className="flex-1"
        disabled={disabled || sending}
      />
      <Button
        size="icon"
        onClick={onSend}
        disabled={!value.trim() || disabled || sending}
        className="nexus-btn-primary border-0"
      >
        {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </Button>
    </div>
  );
}
