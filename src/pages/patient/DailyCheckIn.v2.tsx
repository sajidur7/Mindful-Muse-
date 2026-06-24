import { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PatientLayout } from '@/layouts/PatientLayout';
import { usePatientProfile } from '@/hooks/useClinical';
import { CHECKIN_FIELDS, MOOD_LABELS } from '@/lib/clinicalConstants';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { CheckCircle2 } from 'lucide-react';

type CheckInValues = Record<string, number>;

export default function DailyCheckIn() {
  const { patient, refresh } = usePatientProfile();
  const navigate = useNavigate();
  const [values, setValues] = useState<CheckInValues>({
    mood: 3, stress_level: 3, anxiety_level: 3, energy_level: 3, sleep_quality: 3,
  });
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const setValue = (key: string, val: number) => {
    setValues((prev) => ({ ...prev, [key]: val }));
  };

  const submit = async () => {
    if (!patient?.id) {
      toast.error('Patient profile not found');
      return;
    }
    setSubmitting(true);
    const today = new Date().toISOString().split('T')[0];

    const payload: Record<string, unknown> = {
      patient_id: patient.id,
      mood: values.mood,
      energy_level: values.energy_level,
      stress_level: values.stress_level,
      sleep_quality: values.sleep_quality,
      notes: notes.trim() || null,
      entry_date: today,
    };

    if (values.anxiety_level) {
      payload.anxiety_level = values.anxiety_level;
    }

    const { error } = await supabase.from('mood_entries').upsert(payload, { onConflict: 'patient_id,entry_date' });

    setSubmitting(false);
    if (error) {
      if (error.message?.includes('anxiety_level')) {
        delete payload.anxiety_level;
        const { error: retryError } = await supabase.from('mood_entries').upsert(payload, { onConflict: 'patient_id,entry_date' });
        if (retryError) {
          toast.error('Failed to save check-in');
          return;
        }
      } else {
        toast.error('Failed to save check-in');
        return;
      }
    }
    setDone(true);
    toast.success('Daily check-in saved');
    refresh();
    setTimeout(() => navigate('/patient/dashboard'), 1500);
  };

  if (done) {
    return (
      <PatientLayout>
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <CheckCircle2 className="h-16 w-16 text-green-500 mb-4" />
          <h2 className="mm-display text-[28px]">Check-In Complete</h2>
          <p className="text-[14px] text-[#646464] mt-2">Your data has been recorded for today.</p>
        </div>
      </PatientLayout>
    );
  }

  return (
    <PatientLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-xl mx-auto space-y-6 pb-20 lg:pb-0">
        <div>
          <p className="text-[12px] font-semibold text-[#7b68ee] uppercase tracking-wide mb-1">Daily Check-In</p>
          <h1 className="mm-display text-[28px]">How are you feeling today?</h1>
          <p className="text-[14px] text-[#646464] mt-1">Takes less than one minute.</p>
        </div>

        {CHECKIN_FIELDS.map(({ key, label, icon }) => (
          <Card key={key} className="rounded-[18px] border-[#e0e0e0] shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-[15px] font-medium flex items-center gap-2">
                <span>{icon}</span> {label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setValue(key, n)}
                    className={cn(
                      'flex-1 py-3 rounded-xl text-[14px] font-medium border transition-all cursor-pointer',
                      values[key] === n
                        ? 'border-[#7b68ee] bg-[#7b68ee]/10 text-[#7b68ee]'
                        : 'border-[#e0e0e0] hover:bg-[#f5f5f7]'
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#646464] mt-2 text-center">
                {MOOD_LABELS[(values[key] || 3) - 1]}
              </p>
            </CardContent>
          </Card>
        ))}

        <Card className="rounded-[18px] border-[#e0e0e0] shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-[15px] font-medium">Daily Notes (optional)</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anything you'd like to note about today..."
              className="rounded-xl min-h-[80px] border-[#e0e0e0]"
            />
          </CardContent>
        </Card>

        <button type="button" onClick={submit} disabled={submitting} className="mm-btn-primary w-full disabled:opacity-50">
          {submitting ? 'Saving...' : 'Submit Check-In'}
        </button>
      </motion.div>
    </PatientLayout>
  );
}
