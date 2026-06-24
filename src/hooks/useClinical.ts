import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { fetchPatientMe } from '@/lib/patientApi';
import { fetchDoctorMe, fetchDoctorPatientTimeline } from '@/lib/doctorApi';
import { moodLabel } from '@/lib/moodLabels';
import { useAuth } from '@/hooks/useAuth';
import type { TimelineEvent } from '@/types/clinical';

export function usePatientProfile() {
  const { user } = useAuth();
  const [patient, setPatient] = useState<any>(null);
  const [assignedDoctor, setAssignedDoctor] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user?.id) {
      setPatient(null);
      setAssignedDoctor(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const me = await fetchPatientMe();
      setPatient(me.patient);
      setAssignedDoctor(me.assigned_doctor);
    } catch {
      const { data } = await supabase
        .from('patients')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();
      setPatient(data);
      setAssignedDoctor(null);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { refresh(); }, [refresh]);

  return { patient, assignedDoctor, loading, refresh };
}

export function useDoctorProfile() {
  const { user } = useAuth();
  const [doctor, setDoctor] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) {
      setDoctor(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const me = await fetchDoctorMe();
      setDoctor(me.doctor);
    } catch {
      const { data } = await supabase
        .from('doctors')
        .select('id, user_id, name, email, clinic_name, specialization, specializations, phone, bio, doctor_id, doctor_code, status, clinic_id, clinic:clinic_id(id, name, subscription_tier)')
        .eq('user_id', user.id)
        .maybeSingle();
      setDoctor(data);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  return { doctor, loading, refresh };
}

export function usePatientTimeline(patientId?: string, options?: { asDoctor?: boolean }) {
  const { role } = useAuth();
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const useDoctorApi = options?.asDoctor ?? role === 'doctor';

  useEffect(() => {
    if (!patientId) {
      setEvents([]);
      setLoading(false);
      return;
    }

    const load = async () => {
      setLoading(true);

      if (useDoctorApi) {
        try {
          const data = await fetchDoctorPatientTimeline(patientId);
          setEvents((data.events ?? []) as TimelineEvent[]);
        } catch {
          setEvents([]);
        } finally {
          setLoading(false);
        }
        return;
      }

      const items: TimelineEvent[] = [];

      const [moods, journals, assessments, messages, alerts, warnings, audits] = await Promise.all([
        supabase.from('mood_entries').select('*').eq('patient_id', patientId).order('entry_date', { ascending: false }).limit(30),
        supabase.from('journal_entries').select('id, title, created_at, category').eq('patient_id', patientId).order('created_at', { ascending: false }).limit(30),
        supabase.from('assessments').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }).limit(20),
        supabase.from('doctor_patient_messages').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }).limit(20),
        supabase.from('crisis_alerts').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }).limit(20),
        supabase.from('early_warnings').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }).limit(15),
        supabase.from('clinical_audit_logs').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }).limit(15),
      ]);

      moods.data?.forEach((m) => items.push({
        id: m.id,
        type: 'mood',
        title: `Daily Check-In — Mood ${moodLabel(m.mood)}`,
        description: m.notes || undefined,
        created_at: m.created_at,
        metadata: m,
      }));

      journals.data?.forEach((j) => items.push({
        id: j.id,
        type: 'journal',
        title: j.title || 'Journal Entry',
        created_at: j.created_at,
        metadata: j,
      }));

      assessments.data?.forEach((a) => items.push({
        id: a.id,
        type: 'assessment',
        title: a.title,
        description: `Status: ${a.status}${a.score != null ? ` · Score: ${a.score}` : ''}`,
        created_at: a.created_at,
        metadata: a,
      }));

      messages.data?.forEach((m) => items.push({
        id: m.id,
        type: 'message',
        title: m.sender_role === 'doctor' ? 'Message to patient' : 'Patient reply',
        description: m.body?.slice(0, 120),
        created_at: m.created_at,
      }));

      alerts.data?.forEach((a) => items.push({
        id: a.id,
        type: 'alert',
        title: `Crisis Alert — ${a.risk_level}`,
        description: a.summary || undefined,
        risk_level: a.risk_level,
        created_at: a.created_at,
      }));

      warnings.data?.forEach((w) => items.push({
        id: w.id,
        type: 'warning',
        title: w.title,
        description: w.description || undefined,
        risk_level: w.severity === 'high' ? 'high' : w.severity === 'medium' ? 'medium' : 'low',
        created_at: w.created_at,
      }));

      audits.data?.forEach((a) => items.push({
        id: a.id,
        type: 'audit',
        title: `Audit: ${a.action_type.replace(/_/g, ' ')}`,
        description: a.entity_type ? `${a.entity_type}` : undefined,
        created_at: a.created_at,
      }));

      items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setEvents(items);
      setLoading(false);
    };

    load();
  }, [patientId, useDoctorApi]);

  return { events, loading };
}

export async function linkPatientById(patientCode: string, _doctorId: string) {
  try {
    const { linkPatientByCodeApi } = await import('@/lib/doctorApi');
    const result = await linkPatientByCodeApi(patientCode);
    return { success: true, patientId: result.patientId };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Link failed' };
  }
}
