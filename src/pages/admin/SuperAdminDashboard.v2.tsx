import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Users, Stethoscope, AlertTriangle, Clock, ArrowRight } from 'lucide-react';
import { SuperAdminLayout, DoctorHierarchyTree } from '@/layouts/SuperAdminLayout';
import { StatCard } from '@/components/clinical/StatCard';
import { supabase } from '@/integrations/supabase/client';

export default function SuperAdminDashboard() {
  const [stats, setStats] = useState({ doctors: 0, pendingDoctors: 0, patients: 0, alerts: 0 });
  const [doctors, setDoctors] = useState<any[]>([]);

  useEffect(() => {
    const load = async () => {
      const [docs, pending, patients, alerts] = await Promise.all([
        supabase.from('doctors').select('id, name, email, doctor_id, doctor_code, clinic_name, specialty, status').eq('status', 'approved'),
        supabase.from('doctors').select('id', { count: 'exact' }).eq('status', 'pending'),
        supabase.from('patients').select('id', { count: 'exact' }),
        supabase.from('crisis_alerts').select('id', { count: 'exact' }).in('status', ['pending', 'sent']),
      ]);

      const approvedDocs = docs.data || [];
      const withPatients = await Promise.all(
        approvedDocs.map(async (doc) => {
          const { data: rels } = await supabase
            .from('doctor_patient_relationships')
            .select('patients(id, patient_id, name, email)')
            .eq('doctor_id', doc.id)
            .eq('status', 'active');
          return {
            ...doc,
            patients: rels?.map((r: any) => r.patients).filter(Boolean) || [],
          };
        })
      );

      setDoctors(withPatients);
      setStats({
        doctors: approvedDocs.length,
        pendingDoctors: pending.count || 0,
        patients: patients.count || 0,
        alerts: alerts.count || 0,
      });
    };
    load();
  }, []);

  return (
    <SuperAdminLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
        <div>
          <p className="text-[12px] font-semibold text-[#7b68ee] uppercase tracking-wide mb-1">Platform Administration</p>
          <h1 className="mm-display text-[34px] tracking-tight">Super Admin Dashboard</h1>
          <p className="text-[14px] text-[#646464] mt-1">
            Full platform visibility — doctors, patients, crisis alerts, and system health.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Approved Doctors" value={stats.doctors} icon={Stethoscope} />
          <StatCard title="Pending Approval" value={stats.pendingDoctors} icon={Clock} variant={stats.pendingDoctors > 0 ? 'warning' : 'default'} />
          <StatCard title="Total Patients" value={stats.patients} icon={Users} />
          <StatCard title="Active Alerts" value={stats.alerts} icon={AlertTriangle} variant={stats.alerts > 0 ? 'danger' : 'default'} />
        </div>

        {stats.pendingDoctors > 0 && (
          <Link
            to="/admin/doctors"
            className="flex items-center justify-between p-5 rounded-[18px] bg-amber-50 border border-amber-200 no-underline text-inherit"
          >
            <div>
              <p className="mm-display text-[15px]">{stats.pendingDoctors} doctor(s) awaiting approval</p>
              <p className="text-[13px] text-[#646464] mt-1">Review registrations and assign Doctor IDs</p>
            </div>
            <ArrowRight className="h-5 w-5 text-[#7b68ee]" />
          </Link>
        )}

        <div>
          <h2 className="mm-display text-[21px] mb-4">Doctor → Patient Hierarchy</h2>
          {doctors.length === 0 ? (
            <p className="text-[14px] text-[#646464]">No approved doctors yet.</p>
          ) : (
            <DoctorHierarchyTree doctors={doctors} />
          )}
        </div>
      </motion.div>
    </SuperAdminLayout>
  );
}
