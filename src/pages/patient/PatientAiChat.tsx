import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, Bot, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { WellnessPageFrame } from '@/components/patient/WellnessPageFrame';
import { invokeFunction } from '@/lib/invokeFunction';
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
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const { data, error } = await invokeFunction<{ reply: string }>('wellness-chat', {
        body: { messages: nextMessages.slice(-12) },
      });

      if (error || !data?.reply) {
        throw new Error(error?.message || 'No response from AI');
      }

      setMessages((prev) => [...prev, { role: 'assistant', content: data.reply }]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI chat failed');
      setMessages((prev) => prev.slice(0, -1));
      setInput(text);
    } finally {
      setLoading(false);
    }
  };

  return (
    <WellnessPageFrame
      title="Talk to AI"
      subtitle="Light mental wellness support — private and not stored as a journal entry."
      backTo="/journal/new"
    >
      <div className="rounded-2xl border border-border/50 bg-card shadow-soft flex flex-col min-h-[420px] max-h-[60vh]">
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground rounded-br-md'
                    : 'bg-muted text-foreground rounded-bl-md'
                }`}
              >
                {msg.role === 'assistant' ? (
                  <span className="flex items-start gap-2">
                    <Bot className="h-4 w-4 mt-0.5 shrink-0 opacity-70" />
                    <span>{msg.content}</span>
                  </span>
                ) : (
                  msg.content
                )}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <div className="border-t border-border/50 p-3 flex gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="How are you feeling today?"
            rows={2}
            className="resize-none min-h-[44px] rounded-xl"
            disabled={loading}
          />
          <Button onClick={send} disabled={loading || !input.trim()} className="shrink-0 h-auto px-4 nexus-btn-primary border-0">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      <p className="text-xs text-center text-muted-foreground">
        Prefer to keep a record?{' '}
        <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => navigate('/journal/new')}>
          Write a journal entry instead
        </button>
      </p>
    </WellnessPageFrame>
  );
}
