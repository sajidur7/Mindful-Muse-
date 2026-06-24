import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { MMCard, MMCardHeader, MMCardBody } from '@/components/design/MMPageHeader';
import { useDoctorProfile } from '@/hooks/useClinical';
import { DOCTOR_SPECIALIZATIONS } from '@/lib/clinicalConstants';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

function parseSpecializations(doctor: Record<string, unknown> | null): string[] {
  if (!doctor) return [];
  const raw = doctor.specializations;
  if (Array.isArray(raw)) return raw.filter((s): s is string => typeof s === 'string');
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((s): s is string => typeof s === 'string');
    } catch {
      return raw ? [raw] : [];
    }
  }
  const legacy = doctor.specialization || doctor.specialty;
  return typeof legacy === 'string' && legacy ? [legacy] : [];
}

export default function DoctorSettings() {
  const { doctor, refresh } = useDoctorProfile();
  const [form, setForm] = useState({
    clinic_name: doctor?.clinic_name || '',
    specializations: [] as string[],
    phone: doctor?.phone || '',
    bio: doctor?.bio || '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (doctor) {
      setForm({
        clinic_name: doctor.clinic_name || '',
        specializations: parseSpecializations(doctor),
        phone: doctor.phone || '',
        bio: doctor.bio || '',
      });
    }
  }, [doctor]);

  const toggleSpec = (spec: string) => {
    setForm((prev) => {
      const has = prev.specializations.includes(spec);
      if (has) return { ...prev, specializations: prev.specializations.filter((s) => s !== spec) };
      if (prev.specializations.length >= 5) {
        toast.error('Maximum 5 specializations');
        return prev;
      }
      return { ...prev, specializations: [...prev.specializations, spec] };
    });
  };

  const save = async () => {
    if (!doctor?.id) return;
    setSaving(true);
    const { error } = await supabase.from('doctors').update({
      clinic_name: form.clinic_name,
      specializations: form.specializations,
      specialization: form.specializations[0] ?? null,
      phone: form.phone,
      bio: form.bio,
    }).eq('id', doctor.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else { toast.success('Settings saved'); refresh(); }
  };

  const displaySpecs = parseSpecializations(doctor);

  return (
    <DoctorLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-lg space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Your professional credentials and clinic information.
        </p>

        {doctor?.doctor_id && (
          <MMCard className="border-[var(--cu-ink)]/20 bg-[var(--cu-ink)]/5">
            <MMCardBody>
              <div className="flex items-center justify-between mb-3">
                <p className="mm-display text-[15px]">Your Credentials</p>
                <span className={cn(
                  'text-[10px] px-2.5 py-1 rounded-full capitalize font-medium',
                  doctor.status === 'approved' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                )}>
                  {doctor.status}
                </span>
              </div>
              <p className="font-mono text-[22px] text-[var(--cu-ink)]">{doctor.doctor_id}</p>
              <p className="font-mono text-[13px] text-[var(--cu-slate)] mt-1">Code: {doctor.doctor_code}</p>
              {displaySpecs.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {displaySpecs.map((spec) => (
                    <span key={spec} className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-[var(--cu-cloud)] text-[var(--cu-ink)]">
                      {spec}
                    </span>
                  ))}
                </div>
              )}
              <p className="text-[12px] text-[var(--cu-slate)] mt-3 leading-relaxed">
                Patients register using your email: <strong className="text-[var(--cu-ink)]">{doctor.email}</strong>
              </p>
            </MMCardBody>
          </MMCard>
        )}

        <MMCard>
          <MMCardHeader title="Edit Profile" />
          <MMCardBody className="space-y-4">
            {[
              { key: 'clinic_name', label: 'Clinic Name' },
              { key: 'phone', label: 'Phone' },
            ].map(({ key, label }) => (
              <div key={key}>
                <Label className="text-[13px]">{label}</Label>
                <Input value={(form as any)[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="rounded-xl mt-1.5 border-[var(--cu-cloud)]" />
              </div>
            ))}
            <div>
              <Label className="text-[13px]">Specializations (select up to 5)</Label>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-3 rounded-card border border-[var(--cu-cloud)] bg-white">
                {DOCTOR_SPECIALIZATIONS.map((spec) => (
                  <label key={spec} className="flex items-center gap-2 text-[13px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.specializations.includes(spec)}
                      onChange={() => toggleSpec(spec)}
                      className="rounded border-[var(--cu-cloud)] text-[var(--cu-ink)]"
                    />
                    {spec}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-[13px]">Bio</Label>
              <Textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="rounded-xl mt-1.5 border-[var(--cu-cloud)]" />
            </div>
            <button type="button" onClick={save} disabled={saving} className="mm-btn-primary disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </MMCardBody>
        </MMCard>
      </motion.div>
    </DoctorLayout>
  );
}
