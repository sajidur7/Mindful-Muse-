import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { SuperAdminLayout } from '@/layouts/SuperAdminLayout';
import { MMCard, MMCardHeader, MMCardBody } from '@/components/design/MMPageHeader';
import { supabase } from '@/integrations/supabase/client';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function AdminClinicManagement() {
  const [clinics, setClinics] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [form, setForm] = useState({ name: '', tier: 'professional' });
  const [assignForm, setAssignForm] = useState({ doctorId: '', clinicId: '' });

  const load = async () => {
    const [{ data: c }, { data: d }] = await Promise.all([
      supabase.from('clinics').select('*').order('name'),
      supabase.from('doctors').select('id, name, doctor_id, clinic_name, clinic_id, specialty, status').order('name'),
    ]);
    setClinics(c ?? []);
    setDoctors(d ?? []);
  };

  useEffect(() => { load(); }, []);

  const createClinic = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('clinics').insert({
      name: form.name,
      subscription_tier: form.tier,
      max_patients: form.tier === 'free' ? 20 : 999,
    });
    if (error) { toast.error(error.message); return; }
    toast.success('Clinic created');
    setForm({ name: '', tier: 'professional' });
    load();
  };

  const assignDoctor = async () => {
    if (!assignForm.doctorId || !assignForm.clinicId) return;
    const clinic = clinics.find((c) => c.id === assignForm.clinicId);
    const { error } = await supabase.from('doctors').update({
      clinic_id: assignForm.clinicId,
      clinic_name: clinic?.name,
    }).eq('id', assignForm.doctorId);
    if (error) { toast.error(error.message); return; }
    toast.success('Doctor assigned to clinic');
    setAssignForm({ doctorId: '', clinicId: '' });
    load();
  };

  return (
    <SuperAdminLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <MMCard>
          <MMCardHeader title="Create Clinic" />
          <MMCardBody>
            <form onSubmit={createClinic} className="grid sm:grid-cols-3 gap-4 items-end">
              <div><Label>Clinic Name</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 rounded-xl" /></div>
              <div>
                <Label>Subscription</Label>
                <select value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })} className="w-full mt-1 rounded-xl border px-3 py-2 text-[14px]">
                  <option value="free">Free (20 patients)</option>
                  <option value="professional">Professional</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </div>
              <button type="submit" className="mm-btn-primary inline-flex items-center gap-2"><Plus className="h-4 w-4" /> Create</button>
            </form>
          </MMCardBody>
        </MMCard>

        <MMCard>
          <MMCardHeader title="Assign Doctor to Clinic" />
          <MMCardBody className="grid sm:grid-cols-2 gap-4">
            <select value={assignForm.doctorId} onChange={(e) => setAssignForm({ ...assignForm, doctorId: e.target.value })} className="rounded-xl border px-3 py-2 text-[14px]">
              <option value="">Select doctor</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name || d.doctor_id} ({d.doctor_id})</option>)}
            </select>
            <select value={assignForm.clinicId} onChange={(e) => setAssignForm({ ...assignForm, clinicId: e.target.value })} className="rounded-xl border px-3 py-2 text-[14px]">
              <option value="">Select clinic</option>
              {clinics.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.subscription_tier})</option>)}
            </select>
            <button type="button" className="mm-btn-primary sm:col-span-2" onClick={assignDoctor}>Assign Doctor</button>
          </MMCardBody>
        </MMCard>

        {clinics.map((clinic) => {
          const clinicDoctors = doctors.filter((d) => d.clinic_id === clinic.id);
          return (
            <MMCard key={clinic.id}>
              <MMCardHeader title={clinic.name} subtitle={`${clinic.subscription_tier} · ${clinicDoctors.length} doctors`} />
              <MMCardBody>
                {clinicDoctors.length === 0 ? (
                  <p className="text-[#646464] text-sm">No doctors assigned yet.</p>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {clinicDoctors.map((d) => (
                      <div key={d.id} className="p-3 rounded-xl border border-[#e0e0e0] flex items-center gap-2">
                        <Users className="h-4 w-4 text-[var(--cu-ink)]" />
                        <div>
                          <p className="font-medium text-[14px]">{d.name || d.doctor_id}</p>
                          <p className="text-[12px] text-[#646464]">{d.specialty || 'General'}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </MMCardBody>
            </MMCard>
          );
        })}
      </motion.div>
    </SuperAdminLayout>
  );
}
