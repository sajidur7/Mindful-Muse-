import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot } from 'lucide-react';
import { PatientLayout } from '@/layouts/PatientLayout';
import { ChatInputBar } from '@/components/chat/ChatInputBar';
import { ChatThread } from '@/components/chat/ChatThread';
import { invokeStreamingFunction } from '@/lib/invokeFunction';
import { toast } from 'sonner';

type ChatMessage = { role: 'user' | 'assistant'; content: string };

export default function PatientAiChat() {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content: "Hi — I'm here to listen. Share what's on your mind. This is supportive chat, not a replacement for professional care.",
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: text }];
    setMessages([...nextMessages, { role: 'assistant', content: '' }]);
    setInput('');
    setLoading(true);

    try {
      let received = false;
      const { error } = await invokeStreamingFunction(
        'wellness-chat',
        { messages: nextMessages.slice(-12) },
        (chunk) => {
          received = true;
          setMessages((prev) => {
            const updated = [...prev];
            const last = updated[updated.length - 1];
            if (last?.role === 'assistant') {
              updated[updated.length - 1] = { ...last, content: last.content + chunk };
            }
            return updated;
          });
        },
      );

      if (error || !received) {
        throw new Error(error?.message || 'No response from AI');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI chat failed');
      setMessages((prev) => {
        const withoutEmptyAssistant = prev.filter(
          (msg, i) => !(i === prev.length - 1 && msg.role === 'assistant' && !msg.content),
        );
        return withoutEmptyAssistant.slice(0, -1);
      });
      setInput(text);
    } finally {
      setLoading(false);
    }
  }, [input, loading, messages]);

  const threadMessages = messages
    .filter((msg) => msg.role === 'user' || msg.content)
    .map((msg, i) => ({
      id: String(i),
      isMine: msg.role === 'user',
      label: msg.role === 'assistant' ? 'Wellness AI' : undefined,
      content:
        msg.role === 'assistant' ? (
          <span className="flex items-start gap-2">
            <Bot className="h-4 w-4 mt-0.5 shrink-0 opacity-70" />
            <span>{msg.content || (loading ? '…' : '')}</span>
          </span>
        ) : (
          msg.content
        ),
    }));

  return (
    <PatientLayout>
      <div className="max-w-2xl mx-auto w-full flex flex-col min-h-[calc(100vh-8rem)]">
        <p className="text-xs text-muted-foreground pb-4">
          Light mental wellness support — private and not stored as a journal entry.
        </p>

        <div className="flex-1 flex flex-col rounded-2xl border border-border/50 bg-card overflow-hidden">
          <ChatThread messages={threadMessages} typing={loading} />

          <ChatInputBar
            value={input}
            onChange={setInput}
            onSend={() => void send()}
            disabled={loading}
            sending={loading}
            placeholder="How are you feeling today?"
          />
        </div>

        <p className="text-xs text-center text-muted-foreground pt-4">
          Prefer to keep a record?{' '}
          <button
            type="button"
            className="text-primary underline-offset-2 hover:underline"
            onClick={() => navigate('/journal/new')}
          >
            Write a journal entry instead
          </button>
        </p>
      </div>
    </PatientLayout>
  );
}
