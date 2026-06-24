import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, X, Shuffle, Loader2, AlertTriangle, ImagePlus, Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { PatientLayout } from '@/layouts/PatientLayout';
import { ChatInputBar } from '@/components/chat/ChatInputBar';
import { ChatMessageBubble } from '@/components/chat/ChatMessageBubble';
import { ReportModal } from '@/components/chat/ReportModal';
import { validateMessage, filterProfanity } from '@/lib/profanityFilter';
import {
  joinRandomChatQueue,
  leaveRandomChatQueue,
  fetchActiveRandomMatch,
} from '@/lib/randomChatApi';
import type { RealtimeChannel } from '@supabase/supabase-js';

type Message = { id: string; sender_id: string; content: string; created_at: string };
type MatchStatus = 'idle' | 'searching' | 'matched' | 'ended';

const CHAT_TIMEOUT_MINUTES = 15;
const IMAGE_PREFIX = '__img__:';
const POLL_MS = 3000;

function isImageMessage(content: string) {
  return content.startsWith(IMAGE_PREFIX);
}

function imageUrl(content: string) {
  return content.slice(IMAGE_PREFIX.length);
}

export default function RandomChat() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [status, setStatus] = useState<MatchStatus>('idle');
  const [matchId, setMatchId] = useState<string | null>(null);
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [connectedTime, setConnectedTime] = useState(0);
  const [showReportModal, setShowReportModal] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const searchChannelRef = useRef<RealtimeChannel | null>(null);
  const chatChannelRef = useRef<RealtimeChannel | null>(null);
  const statusRef = useRef<MatchStatus>('idle');

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const stopSearchWatchers = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (searchChannelRef.current) {
      supabase.removeChannel(searchChannelRef.current);
      searchChannelRef.current = null;
    }
  }, []);

  const subscribeToMessages = useCallback((mId: string) => {
    if (chatChannelRef.current) {
      supabase.removeChannel(chatChannelRef.current);
    }

    supabase
      .from('match_messages')
      .select('*')
      .eq('match_id', mId)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (data) setMessages(data as Message[]);
      });

    chatChannelRef.current = supabase
      .channel(`chat-${mId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'match_messages', filter: `match_id=eq.${mId}` },
        (payload: { new: Message }) => {
          setMessages((prev) => (prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]));
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=eq.${mId}` },
        (payload: { new: { status: string } }) => {
          if (payload.new.status === 'ended') {
            setStatus('ended');
            toast.info('Chat ended by the other person.');
          }
        },
      )
      .subscribe();
  }, []);

  const loadMatchDetails = useCallback(
    async (mId: string) => {
      const { data: match } = await supabase.from('matches').select('*').eq('id', mId).single();
      if (match && user) {
        stopSearchWatchers();
        setMatchId(mId);
        setPartnerId(match.user1_id === user.id ? match.user2_id : match.user1_id);
        setStatus('matched');
        subscribeToMessages(mId);
        toast.success("You've been matched! Say hello 👋");
      }
    },
    [user, stopSearchWatchers, subscribeToMessages],
  );

  const pollForActiveMatch = useCallback(() => {
    if (pollRef.current) return;

    pollRef.current = setInterval(async () => {
      if (statusRef.current !== 'searching' || !user) return;
      try {
        const active = await fetchActiveRandomMatch();
        if (active?.id) {
          await loadMatchDetails(active.id);
        }
      } catch {
        const { data: match } = await supabase
          .from('matches')
          .select('id')
          .or(`user1_id.eq.${user.id},user2_id.eq.${user.id}`)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (match?.id) await loadMatchDetails(match.id);
      }
    }, POLL_MS);
  }, [user, loadMatchDetails]);

  const startSearchWatchers = useCallback(() => {
    if (!user) return;

    searchChannelRef.current = supabase
      .channel(`match-search-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'matches' },
        async (payload: { new: { id: string; user1_id: string; user2_id: string } }) => {
          const match = payload.new;
          if (match.user1_id === user.id || match.user2_id === user.id) {
            await loadMatchDetails(match.id);
          }
        },
      )
      .subscribe();

    pollForActiveMatch();
  }, [user, loadMatchDetails, pollForActiveMatch]);

  const joinQueue = useCallback(async (): Promise<{ matched: boolean; matchId?: string }> => {
    try {
      const result = await joinRandomChatQueue();
      if (result.matchId) return { matched: true, matchId: result.matchId };
      return { matched: false };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to search';
      if (message.includes('patient')) {
        toast.error('Random chat is for patient accounts only.');
        throw err;
      }
      const { data: matchResult, error } = await supabase.rpc('find_random_match', { p_user_id: user!.id });
      if (error) {
        toast.error(error.message.includes('patient') ? 'Random chat is for patient accounts only.' : 'Failed to search. Try again.');
        throw error;
      }
      if (matchResult) return { matched: true, matchId: matchResult };
      return { matched: false };
    }
  }, [user]);

  const startSearch = async () => {
    if (!user) return;
    setStatus('searching');

    try {
      const result = await joinQueue();
      if (result.matched && result.matchId) {
        await loadMatchDetails(result.matchId);
        return;
      }
      toast.info('Waiting for another patient to join…');
      startSearchWatchers();
    } catch {
      setStatus('idle');
    }
  };

  const leaveQueue = useCallback(async () => {
    try {
      await leaveRandomChatQueue();
    } catch {
      if (user) await supabase.from('match_queue').delete().eq('user_id', user.id);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setRestoring(false);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const active = await fetchActiveRandomMatch();
        if (!cancelled && active?.id) {
          await loadMatchDetails(active.id);
        }
      } catch {
        const { data: match } = await supabase
          .from('matches')
          .select('id')
          .or(`user1_id.eq.${user.id},user2_id.eq.${user.id}`)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!cancelled && match?.id) await loadMatchDetails(match.id);
      } finally {
        if (!cancelled) setRestoring(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, loadMatchDetails]);

  const endChat = useCallback(async () => {
    if (matchId) {
      await supabase
        .from('matches')
        .update({ status: 'ended', ended_at: new Date().toISOString() })
        .eq('id', matchId);
    }
    stopSearchWatchers();
    if (chatChannelRef.current) {
      supabase.removeChannel(chatChannelRef.current);
      chatChannelRef.current = null;
    }
    setStatus('ended');
  }, [matchId, stopSearchWatchers]);

  useEffect(() => {
    if (status === 'matched') {
      timerRef.current = setInterval(() => {
        setConnectedTime((t) => {
          if (t + 1 >= CHAT_TIMEOUT_MINUTES * 60) {
            endChat();
            toast.info('Chat session ended.');
          }
          return t + 1;
        });
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      setConnectedTime(0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [status, endChat]);

  useEffect(
    () => () => {
      stopSearchWatchers();
      if (timerRef.current) clearInterval(timerRef.current);
      if (chatChannelRef.current) supabase.removeChannel(chatChannelRef.current);
      if (statusRef.current === 'searching') {
        leaveQueue().catch(() => undefined);
      }
    },
    [stopSearchWatchers, leaveQueue],
  );

  const sendMessage = async (content: string) => {
    if (!content.trim() || !matchId || !user || sending) return;
    setSending(true);
    const { error } = await supabase.from('match_messages').insert({ match_id: matchId, sender_id: user.id, content });
    if (error) toast.error('Failed to send message');
    setSending(false);
  };

  const handleSendText = async () => {
    const validation = validateMessage(input);
    if (!validation.isValid) {
      toast.warning(validation.warning);
      return;
    }
    const msg = filterProfanity(input.trim());
    setInput('');
    await sendMessage(msg);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !matchId || !user || uploading) return;
    setUploading(true);
    try {
      const path = `${user.id}/${matchId}/${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage.from('chat-images').upload(path, file);
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('chat-images').getPublicUrl(path);
      await sendMessage(`${IMAGE_PREFIX}${data.publicUrl}`);
    } catch {
      toast.error('Image upload failed');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const cancelSearch = async () => {
    stopSearchWatchers();
    await leaveQueue();
    setStatus('idle');
  };

  const resetChat = () => {
    setStatus('idle');
    setMessages([]);
    setMatchId(null);
    setPartnerId(null);
    setConnectedTime(0);
  };

  if (restoring) {
    return (
      <PatientLayout>
        <div className="max-w-2xl mx-auto w-full flex flex-col items-center justify-center min-h-[calc(100vh-8rem)]">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
        </div>
      </PatientLayout>
    );
  }

  return (
    <PatientLayout>
      <div className="max-w-2xl mx-auto w-full flex flex-col min-h-[calc(100vh-8rem)]">
        <div className="flex items-center justify-between pb-4 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/patient/dashboard')}
              className="p-2 rounded-xl border border-border/60 bg-card hover:bg-accent shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-sans font-semibold truncate">
                {status === 'idle' && 'Random Chat'}
                {status === 'searching' && 'Searching…'}
                {status === 'matched' && 'Anonymous Chat'}
                {status === 'ended' && 'Chat Ended'}
              </h1>
              <p className="text-xs text-muted-foreground">
                {status === 'matched' && <>Connected {formatTime(connectedTime)}</>}
                {status === 'searching' && 'Looking for another patient in the queue…'}
                {status === 'idle' && 'Match with any patient in the system (FIFO, anonymous)'}
              </p>
            </div>
          </div>
          {status === 'matched' && (
            <div className="flex gap-1 shrink-0">
              <Button variant="ghost" size="icon" onClick={() => setShowReportModal(true)}>
                <Flag className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={endChat} className="text-destructive">
                <X className="h-4 w-4 mr-1" />
                End
              </Button>
            </div>
          )}
          {status === 'searching' && (
            <Button variant="ghost" size="sm" onClick={cancelSearch}>
              Cancel
            </Button>
          )}
        </div>

        {status === 'matched' && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-3 flex items-center gap-2 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Stay anonymous — avoid sharing personal contact details.
          </div>
        )}

        <div className="flex-1 flex flex-col rounded-2xl border border-border/50 bg-card overflow-hidden">
          {status === 'idle' && (
            <div className="flex-1 flex flex-col items-center justify-center gap-6 p-8 text-center">
              <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
                <Shuffle className="h-9 w-9 text-primary" />
              </div>
              <div>
                <h2 className="text-xl font-sans font-semibold">Talk to another patient</h2>
                <p className="text-sm text-muted-foreground mt-2 max-w-sm">
                  You&apos;ll be paired with the next patient in line. Names stay hidden.
                </p>
              </div>
              <Button onClick={startSearch} className="h-12 px-8 nexus-btn-primary border-0">
                <Shuffle className="h-4 w-4 mr-2" /> Start Random Chat
              </Button>
            </div>
          )}

          {status === 'searching' && (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Looking for another patient…</p>
              <p className="text-xs text-muted-foreground">You can cancel anytime if no one is available.</p>
            </div>
          )}

          {(status === 'matched' || status === 'ended') && (
            <>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 && status === 'matched' && (
                  <p className="text-center text-sm text-muted-foreground py-8">Say hello to start the conversation.</p>
                )}
                {messages.map((msg) => {
                  const mine = msg.sender_id === user?.id;
                  return (
                    <ChatMessageBubble
                      key={msg.id}
                      isMine={mine}
                      unstyledContent={isImageMessage(msg.content)}
                    >
                      {isImageMessage(msg.content) ? (
                        <img
                          src={imageUrl(msg.content)}
                          alt="Shared"
                          className="max-w-[220px] rounded-xl border border-border/40"
                        />
                      ) : (
                        msg.content
                      )}
                    </ChatMessageBubble>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {status === 'matched' && (
                <ChatInputBar
                  value={input}
                  onChange={setInput}
                  onSend={() => void handleSendText()}
                  sending={sending}
                  leading={
                    <>
                      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={uploading}
                        onClick={() => fileRef.current?.click()}
                      >
                        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                      </Button>
                    </>
                  }
                />
              )}

              {status === 'ended' && (
                <div className="border-t p-3 flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => navigate('/patient/dashboard')}>
                    Back
                  </Button>
                  <Button className="flex-1 nexus-btn-primary border-0" onClick={resetChat}>
                    New Chat
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        {matchId && user && partnerId && (
          <ReportModal
            isOpen={showReportModal}
            onClose={() => setShowReportModal(false)}
            matchId={matchId}
            reporterId={user.id}
            reportedUserId={partnerId}
          />
        )}
      </div>
    </PatientLayout>
  );
}

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
