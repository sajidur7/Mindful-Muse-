import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { CheckCircle, Clock, Shield, XCircle, Crown } from 'lucide-react';
import { SuperAdminLayout } from '@/layouts/SuperAdminLayout';
import { MMCard, MMEmptyState } from '@/components/design/MMPageHeader';
import { ClinicalRecordCard } from '@/components/design/ClinicalRecordCard';
import { approvePlatformAdmin, rejectPlatformAdmin, promoteToSuperAdmin } from '@/lib/clinicalAdminActions';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

type AdminRow = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  approval_status: string;
  created_at: string;
  role: 'admin' | 'super_admin';
};

export default function AdminAccountManagement() {
  const { isSuperAdmin } = useAuth();
  const [admins, setAdmins] = useState<AdminRow[]>([]);

  const load = async () => {
    const { data: roles } = await supabase
      .from('user_roles')
      .select('user_id, role')
      .in('role', ['admin', 'super_admin']);

    const ids = roles?.map((r) => r.user_id) ?? [];
    if (!ids.length) {
      setAdmins([]);
      return;
    }

    const roleByUser = new Map(roles?.map((r) => [r.user_id, r.role as 'admin' | 'super_admin']) ?? []);
    const { data: profiles } = await supabase
      .from('profiles')
      .select('user_id, full_name, email, approval_status, created_at')
      .in('user_id', ids)
      .order('created_at', { ascending: false });

    setAdmins(
      (profiles ?? []).map((p) => ({
        ...p,
        role: roleByUser.get(p.user_id) ?? 'admin',
      })),
    );
  };

  useEffect(() => { load(); }, []);

  const approve = async (userId: string) => {
    if (!isSuperAdmin) {
      toast.error('Only Super Admin can approve admins');
      return;
    }
    const result = await approvePlatformAdmin(userId);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success('Admin approved');
    load();
  };

  const reject = async (userId: string) => {
    if (!isSuperAdmin) {
      toast.error('Only Super Admin can reject admins');
      return;
    }
    const result = await rejectPlatformAdmin(userId);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success('Admin registration rejected');
    load();
  };

  const promote = async (userId: string) => {
    if (!isSuperAdmin) {
      toast.error('Only Super Admin can promote admins');
      return;
    }
    const result = await promoteToSuperAdmin(userId);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success('Admin promoted to Super Admin');
    load();
  };

  const pending = admins.filter((a) => a.approval_status === 'pending' && a.role === 'admin');

  return (
    <SuperAdminLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Approve or reject admin registrations. Promote active admins to Super Admin.
        </p>

        <div className="space-y-3">
          {admins.length === 0 ? (
            <MMCard><MMEmptyState message="No admin accounts registered." /></MMCard>
          ) : (
            admins.map((admin) => (
              <ClinicalRecordCard
                key={admin.user_id}
                icon={admin.role === 'super_admin' ? Crown : Shield}
                title={admin.full_name || 'Admin'}
                badge={{
                  label: admin.role === 'super_admin' ? 'super admin' : (admin.approval_status || 'pending'),
                  tone:
                    admin.role === 'super_admin' ? 'success' :
                    admin.approval_status === 'active' ? 'success' :
                    admin.approval_status === 'pending' ? 'warning' : 'danger',
                }}
                lines={[
                  admin.email || 'No email',
                  admin.role === 'super_admin' ? 'Platform Super Admin' : 'Platform Admin',
                ]}
                actions={
                  <>
                    {admin.approval_status === 'pending' && admin.role === 'admin' && isSuperAdmin && (
                      <>
                        <button type="button" onClick={() => approve(admin.user_id)} className="mm-btn-primary inline-flex items-center gap-1.5 text-[13px] py-2 px-4">
                          <CheckCircle className="h-4 w-4" /> Approve
                        </button>
                        <button type="button" onClick={() => reject(admin.user_id)} className="mm-btn-secondary inline-flex items-center gap-1.5 text-[13px] py-2 px-4 text-rose-600 border-rose-200">
                          <XCircle className="h-4 w-4" /> Reject
                        </button>
                      </>
                    )}
                    {admin.approval_status === 'active' && admin.role === 'admin' && isSuperAdmin && (
                      <button type="button" onClick={() => promote(admin.user_id)} className="mm-btn-secondary inline-flex items-center gap-1.5 text-[13px] py-2 px-4">
                        <Crown className="h-4 w-4" /> Promote to Super Admin
                      </button>
                    )}
                    {admin.approval_status === 'pending' && !isSuperAdmin && (
                      <span className="inline-flex items-center gap-1 text-[12px] text-amber-700 px-2">
                        <Clock className="h-4 w-4" /> Awaiting Super Admin
                      </span>
                    )}
                  </>
                }
              />
            ))
          )}
        </div>

        {pending.length > 0 && (
          <p className="text-[13px] text-[var(--nx-muted)]">{pending.length} admin(s) awaiting approval.</p>
        )}
      </motion.div>
    </SuperAdminLayout>
  );
}
