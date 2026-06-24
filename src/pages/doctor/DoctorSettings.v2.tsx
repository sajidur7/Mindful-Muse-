import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { useDoctorProfile } from '@/hooks/useClinical';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';

export default function DoctorSettings() {
  const { doctor, refresh } = useDoctorProfile();
  const [form, setForm] = useState({
    clinic_name: doctor?.clinic_name || '',
    specialization: doctor?.specialization || doctor?.specialty || '',
    phone: doctor?.phone || '',
    bio: doctor?.bio || '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (doctor) {
      setForm({
        clinic_name: doctor.clinic_name || '',
        specialization: doctor.specialization || doctor.specialty || '',
        phone: doctor.phone || '',
        bio: doctor.bio || '',
      });
    }
  }, [doctor]);

  const save = async () => {
    if (!doctor?.id) return;
    setSaving(true);
    const { error } = await supabase.from('doctors').update(form).eq('id', doctor.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else { toast.success('Settings saved'); refresh(); }
  };

  return (
    <DoctorLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-lg space-y-6">
        <div>
          <h1 className="text-2xl font-display font-bold">Clinic Settings</h1>
          <p className="text-muted-foreground mt-1">Your professional profile and credentials.</p>
        </div>

        {doctor?.doctor_id && (
          <Card className="rounded-2xl border-primary/20 bg-primary/5">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-2">
                <p className="font-semibold">Your Credentials</p>
                <Badge>{doctor.status}</Badge>
              </div>
              <p className="font-mono text-lg text-primary">{doctor.doctor_id}</p>
              <p className="font-mono text-sm text-muted-foreground">Code: {doctor.doctor_code}</p>
              <p className="text-xs text-muted-foreground mt-2">
                Patients link to you using your registered email: <strong>{doctor.email}</strong>
              </p>
            </CardContent>
          </Card>
        )}

        <Card className="rounded-2xl">
          <CardHeader><CardTitle className="font-display text-base">Clinic Profile</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {[
              { key: 'clinic_name', label: 'Clinic Name' },
              { key: 'specialization', label: 'Specialization' },
              { key: 'phone', label: 'Phone' },
            ].map(({ key, label }) => (
              <div key={key}>
                <Label>{label}</Label>
                <Input value={(form as any)[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="rounded-xl mt-1" />
              </div>
            ))}
            <div>
              <Label>Bio</Label>
              <Textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="rounded-xl mt-1" />
            </div>
            <Button onClick={save} disabled={saving} className="gradient-primary border-0 rounded-xl">
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          </CardContent>
        </Card>
      </motion.div>
    </DoctorLayout>
  );
}
