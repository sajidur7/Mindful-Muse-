import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { ChatInputBar } from '@/components/chat/ChatInputBar';
import { ChatThread } from '@/components/chat/ChatThread';
import {
  fetchDoctorPatientClinicalData,
  fetchDoctorPatientMessages,
  sendDoctorPatientMessageApi,
  type DoctorPatientMessage,
} from '@/lib/doctorApi';

export default function DoctorPatientMessages() {
  const { patientId } = useParams<{ patientId: string }>();
  const [messages, setMessages] = useState<DoctorPatientMessage[]>([]);
  const [patientName, setPatientName] = useState('Patient');
  const [patientCode, setPatientCode] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');

  const load = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    try {
      const [msgData, clinicalData] = await Promise.all([
        fetchDoctorPatientMessages(patientId),
        fetchDoctorPatientClinicalData(patientId).catch(() => null),
      ]);
      setMessages(msgData.messages ?? []);
      if (clinicalData?.patient) {
        setPatientName(clinicalData.patient.name || 'Patient');
        setPatientCode(clinicalData.patient.patient_id ?? undefined);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load messages');
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSend = async () => {
    const body = draft.trim();
    if (!body || sending || !patientId) return;

    setSending(true);
    try {
      const { message } = await sendDoctorPatientMessageApi(patientId, body);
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
    isMine: msg.sender_role === 'doctor',
    content: msg.body,
    timestamp: format(new Date(msg.created_at), 'PPp'),
    label: msg.sender_role === 'patient' ? patientName : undefined,
  }));

  const firstName = patientName.split(' ')[0] || 'this patient';

  return (
    <DoctorLayout title={patientName} backTo="/doctor/patients">
      <div className="max-w-2xl mx-auto w-full flex flex-col min-h-[calc(100vh-8rem)]">
        <p className="text-xs text-muted-foreground pb-4">
          Two-way conversation with {patientName}.
          {patientCode && (
            <span className="ml-1 font-mono text-cu-brand">{patientCode}</span>
          )}
          {' '}Messages are private between you and this patient.
        </p>

        <div className="flex-1 flex flex-col rounded-2xl border border-border/50 bg-card overflow-hidden">
          <ChatThread
            messages={threadMessages}
            loading={loading}
            emptyMessage={`No messages yet. Send the first message to ${firstName}.`}
          />

          <ChatInputBar
            value={draft}
            onChange={setDraft}
            onSend={() => void handleSend()}
            disabled={loading}
            sending={sending}
            placeholder="Type your message…"
          />
        </div>
      </div>
    </DoctorLayout>
  );
}
