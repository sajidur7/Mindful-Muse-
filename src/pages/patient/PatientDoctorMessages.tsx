import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { PatientLayout } from '@/layouts/PatientLayout';
import { ChatInputBar } from '@/components/chat/ChatInputBar';
import { ChatThread } from '@/components/chat/ChatThread';
import {
  fetchPatientDoctorMessages,
  sendPatientDoctorMessage,
  type PatientDoctorMessage,
} from '@/lib/patientApi';

function doctorDisplayName(name?: string | null, clinic?: string | null): string {
  return name || clinic || 'Your care team';
}

export default function PatientDoctorMessages() {
  const [messages, setMessages] = useState<PatientDoctorMessage[]>([]);
  const [doctorName, setDoctorName] = useState<string>('Your doctor');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [migrationHint, setMigrationHint] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setMigrationHint(null);
    try {
      const data = await fetchPatientDoctorMessages();
      setMessages(data.messages ?? []);
      if (data.doctor) {
        setDoctorName(doctorDisplayName(data.doctor.name, data.doctor.clinic_name));
      }
      if (data.warning) {
        setMigrationHint(data.warning);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load messages');
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSend = async () => {
    const body = draft.trim();
    if (!body || sending) return;

    setSending(true);
    try {
      const { message } = await sendPatientDoctorMessage(body);
      setMessages((prev) => [...prev, message]);
      setDraft('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const threadMessages = messages.map((msg) => ({
    id: msg.id,
    isMine: msg.sender_role === 'patient',
    content: msg.body,
    timestamp: format(new Date(msg.created_at), 'PPp'),
    label: msg.sender_role === 'doctor' ? doctorName : undefined,
  }));

  return (
    <PatientLayout>
      <div className="max-w-2xl mx-auto w-full flex flex-col min-h-[calc(100vh-8rem)]">
        <p className="text-xs text-muted-foreground pb-4">
          Two-way conversation with {doctorName}. Messages are private between you and your assigned doctor.
        </p>

        {migrationHint && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-3 flex items-center gap-2 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">Doctor messages unavailable</p>
              <p className="mt-0.5 leading-relaxed">{migrationHint}</p>
            </div>
          </div>
        )}

        <div className="flex-1 flex flex-col rounded-2xl border border-border/50 bg-card overflow-hidden">
          <ChatThread
            messages={threadMessages}
            loading={loading}
            emptyMessage="When your doctor sends a message, it will appear here. You can reply anytime."
          />

          {!migrationHint && (
            <ChatInputBar
              value={draft}
              onChange={setDraft}
              onSend={() => void handleSend()}
              disabled={loading}
              sending={sending}
              placeholder="Reply to your doctor…"
            />
          )}
        </div>
      </div>
    </PatientLayout>
  );
}
