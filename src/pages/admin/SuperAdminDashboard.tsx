import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Users, Stethoscope, Shield, Clock, ArrowRight } from 'lucide-react';
import { SuperAdminLayout, DoctorHierarchyTree } from '@/layouts/SuperAdminLayout';
import { StatCard } from '@/components/clinical/StatCard';
import { fetchAdminDoctors } from '@/lib/adminDoctorsApi';
import { supabase } from '@/integrations/supabase/client';

export default function SuperAdminDashboard() {
  const [stats, setStats] = useState({ doctors: 0, pendingDoctors: 0, pendingAdmins: 0, patients: 0 });
  const [doctors, setDoctors] = useState<any[]>([]);

  useEffect(() => {
    const load = async () => {
      const [approvedDocs, pendingDocs, patients] = await Promise.all([
        fetchAdminDoctors('approved', { includePatients: true }),
        fetchAdminDoctors('pending'),
        supabase.from('patients').select('id', { count: 'exact' }),
      ]);

      const { data: adminRoles } = await supabase.from('user_roles').select('user_id').eq('role', 'admin');
      const adminIds = adminRoles?.map((r) => r.user_id) ?? [];
      let pendingAdmins = 0;
      if (adminIds.length) {
        const { count } = await supabase
          .from('profiles')
          .select('user_id', { count: 'exact', head: true })
          .in('user_id', adminIds)
          .eq('approval_status', 'pending');
        pendingAdmins = count ?? 0;
      }

      setDoctors(approvedDocs);
      setStats({
        doctors: approvedDocs.length,
        pendingDoctors: pendingDocs.length,
        pendingAdmins,
        patients: patients.count || 0,
      });
    };
    load();
  }, []);

  return (
    <SuperAdminLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
        <p className="text-[14px] text-[var(--nx-muted)]">
          Platform administration — approve doctors and admins, and review doctor–patient assignments.
        </p>

        <div className="grid nexus-stat-grid gap-4">
          <StatCard title="Approved Doctors" value={stats.doctors} icon={Stethoscope} />
          <StatCard title="Pending Doctors" value={stats.pendingDoctors} icon={Clock} variant={stats.pendingDoctors > 0 ? 'warning' : 'default'} />
          <StatCard title="Pending Admins" value={stats.pendingAdmins} icon={Shield} variant={stats.pendingAdmins > 0 ? 'warning' : 'default'} />
          <StatCard title="Total Patients" value={stats.patients} icon={Users} />
        </div>

        {stats.pendingDoctors > 0 && (
          <Link
            to="/admin/doctors"
            className="flex items-center justify-between p-5 rounded-[18px] bg-amber-50 border border-amber-200 no-underline text-inherit"
          >
            <div>
              <p className="mm-display text-[15px]">{stats.pendingDoctors} doctor(s) awaiting approval</p>
              <p className="text-[13px] text-[var(--cu-slate)] mt-1">Review registrations and assign Doctor IDs</p>
            </div>
            <ArrowRight className="h-5 w-5 text-[var(--cu-ink)]" />
          </Link>
        )}

        {stats.pendingAdmins > 0 && (
          <Link
            to="/admin/admins"
            className="flex items-center justify-between p-5 rounded-[18px] bg-amber-50 border border-amber-200 no-underline text-inherit"
          >
            <div>
              <p className="mm-display text-[15px]">{stats.pendingAdmins} admin(s) awaiting approval</p>
              <p className="text-[13px] text-[var(--cu-slate)] mt-1">Review admin registration requests</p>
            </div>
            <ArrowRight className="h-5 w-5 text-[var(--cu-ink)]" />
          </Link>
        )}

        <div>
          <h2 className="mm-display text-[21px] mb-4">Doctor → Patient Hierarchy</h2>
          {doctors.length === 0 ? (
            <p className="text-[14px] text-[var(--cu-slate)]">No approved doctors yet.</p>
          ) : (
            <DoctorHierarchyTree doctors={doctors} />
          )}
        </div>
      </motion.div>
    </SuperAdminLayout>
  );
}
