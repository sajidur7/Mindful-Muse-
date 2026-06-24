import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PatientLayout } from '@/layouts/PatientLayout';
import { usePatientProfile } from '@/hooks/useClinical';
import { supabase } from '@/integrations/supabase/client';
import { Copy, Stethoscope } from 'lucide-react';

export default function PatientProfile() {
  const { patient, refresh } = usePatientProfile();
  const [assignedDoctor, setAssignedDoctor] = useState<any>(null);
  const [form, setForm] = useState({
    emergency_contact_name: patient?.emergency_contact_name || '',
    emergency_contact_phone: patient?.emergency_contact_phone || '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (patient?.assigned_doctor_id) {
      supabase.from('doctors')
        .select('name, doctor_id, doctor_code, clinic_name, email, specialization')
        .eq('id', patient.assigned_doctor_id)
        .maybeSingle()
        .then(({ data }) => setAssignedDoctor(data));
    }
  }, [patient?.assigned_doctor_id]);

  const save = async () => {
    if (!patient?.id) return;
    setSaving(true);
    const { error } = await supabase.from('patients').update(form).eq('id', patient.id);
    setSaving(false);
    if (error) toast.error('Failed to update profile');
    else { toast.success('Profile updated'); refresh(); }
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
        <div>
          <h1 className="text-2xl font-display font-bold">Profile</h1>
          <p className="text-muted-foreground mt-1">Your patient information and care provider.</p>
        </div>

        <Card className="rounded-2xl">
          <CardHeader><CardTitle className="text-base">Patient ID</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-muted px-4 py-3 rounded-xl font-mono text-lg">{patient?.patient_id || '—'}</code>
              <Button variant="outline" size="icon" onClick={copyId} className="rounded-xl"><Copy className="h-4 w-4" /></Button>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-primary/20">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-primary" /> Assigned Doctor
            </CardTitle>
          </CardHeader>
          <CardContent>
            {assignedDoctor ? (
              <div className="space-y-1">
                <p className="font-semibold">{assignedDoctor.name}</p>
                <p className="text-sm text-muted-foreground">{assignedDoctor.clinic_name}</p>
                <p className="text-xs font-mono text-primary">{assignedDoctor.doctor_id} · {assignedDoctor.doctor_code}</p>
                <p className="text-xs text-muted-foreground">{assignedDoctor.email}</p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No doctor assigned yet. Your doctor email at registration links you automatically when the doctor is approved.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader><CardTitle className="text-base">Emergency Contact</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Contact Name</Label>
              <Input value={form.emergency_contact_name} onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })} className="rounded-xl mt-1" />
            </div>
            <div>
              <Label>Contact Phone</Label>
              <Input value={form.emergency_contact_phone} onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })} className="rounded-xl mt-1" />
            </div>
            <Button onClick={save} disabled={saving} className="gradient-primary border-0 rounded-xl">
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </CardContent>
        </Card>
      </motion.div>
    </PatientLayout>
  );
}
