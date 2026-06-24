import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Copy, Stethoscope } from 'lucide-react';
import { PatientLayout } from '@/layouts/PatientLayout';
import { MMCard, MMCardHeader, MMCardBody } from '@/components/design/MMPageHeader';
import { usePatientProfile } from '@/hooks/useClinical';
import { updatePatientProfile } from '@/lib/patientApi';

export default function PatientProfile() {
  const { patient, assignedDoctor, refresh, loading } = usePatientProfile();
  const [form, setForm] = useState({
    emergency_contact_name: '',
    emergency_contact_phone: '',
    wellness_contact_email: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (patient) {
      setForm({
        emergency_contact_name: patient.emergency_contact_name || '',
        emergency_contact_phone: patient.emergency_contact_phone || '',
        wellness_contact_email: patient.wellness_contact_email || '',
      });
    }
  }, [patient]);

  const save = async () => {
    if (!patient?.id) {
      toast.error('Patient profile is still loading. Please try again.');
      return;
    }
    setSaving(true);
    try {
      await updatePatientProfile(form);
      toast.success('Profile updated');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const copyId = () => {
    if (patient?.patient_id) {
      navigator.clipboard.writeText(patient.patient_id);
      toast.success('Patient ID copied');
    }
  };

  return (
    <PatientLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-lg space-y-6 pb-20 lg:pb-0">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Patient information and assigned care provider.
        </p>

        <MMCard>
          <MMCardHeader title="Patient ID" />
          <MMCardBody>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-[var(--nx-page)] px-4 py-3 rounded-xl font-mono text-[18px] text-[var(--nx-primary)]">
                {loading ? 'Loading…' : patient?.patient_id || '—'}
              </code>
              <button type="button" onClick={copyId} disabled={!patient?.patient_id} className="w-10 h-10 rounded-xl border border-slate-200 flex items-center justify-center hover:bg-[var(--nx-page)] cursor-pointer bg-white disabled:opacity-40">
                <Copy className="h-4 w-4" />
              </button>
            </div>
          </MMCardBody>
        </MMCard>

        <MMCard className="bg-cu-paper/50">
          <MMCardHeader title="Assigned Doctor" action={<Stethoscope className="h-4 w-4 text-cu-ink" />} />
          <MMCardBody>
            {assignedDoctor ? (
              <div className="space-y-1">
                <p className="text-[15px] font-semibold text-[var(--nx-ink)]">{assignedDoctor.name}</p>
                <p className="text-[13px] text-[var(--nx-muted)]">{assignedDoctor.clinic_name}</p>
                <p className="text-[12px] font-mono text-[var(--nx-primary)]">{assignedDoctor.doctor_id} · {assignedDoctor.doctor_code}</p>
                <p className="text-[12px] text-[var(--nx-muted)]">{assignedDoctor.email}</p>
              </div>
            ) : (
              <p className="text-[13px] text-[var(--nx-muted)] leading-relaxed">
                No doctor assigned yet. Enter your doctor&apos;s approved email below and save to link automatically.
              </p>
            )}
          </MMCardBody>
        </MMCard>

        <MMCard>
          <MMCardHeader title="Care & Emergency Contact" />
          <MMCardBody className="space-y-4">
            <div>
              <Label className="text-[13px]">Assigned Doctor Email</Label>
              <Input
                type="email"
                placeholder="dr.sarah@gmail.com"
                value={form.wellness_contact_email}
                onChange={(e) => setForm({ ...form, wellness_contact_email: e.target.value.trim().toLowerCase() })}
                className="rounded-xl mt-1.5 border-[#e0e0e0]"
              />
              <p className="text-[11px] text-[var(--nx-muted)] mt-1.5">
                Must match your doctor&apos;s registered email. Saving links you to their patient list when approved.
              </p>
            </div>
            <div>
              <Label className="text-[13px]">Emergency Contact Name</Label>
              <Input value={form.emergency_contact_name} onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })} className="rounded-xl mt-1.5 border-[#e0e0e0]" />
            </div>
            <div>
              <Label className="text-[13px]">Emergency Contact Phone</Label>
              <Input value={form.emergency_contact_phone} onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })} className="rounded-xl mt-1.5 border-[#e0e0e0]" />
            </div>
            <button type="button" onClick={save} disabled={saving || loading} className="mm-btn-primary disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </MMCardBody>
        </MMCard>
      </motion.div>
    </PatientLayout>
  );
}
