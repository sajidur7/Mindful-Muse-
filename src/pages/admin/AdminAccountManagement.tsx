import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { CheckCircle, Shield, XCircle, Crown } from 'lucide-react';
import { SuperAdminLayout } from '@/layouts/SuperAdminLayout';
import { MMCard, MMEmptyState } from '@/components/design/MMPageHeader';
import { ClinicalRecordCard } from '@/components/design/ClinicalRecordCard';
import { approvePlatformAdmin, rejectPlatformAdmin, promoteToSuperAdmin } from '@/lib/clinicalAdminActions';
import { useAdminAccountsQuery } from '@/hooks/usePlatformQueries';
import { useAuth } from '@/hooks/useAuth';
import { matchesListSearch } from '@/lib/listSearch';

export default function AdminAccountManagement() {
  const { isAdmin, isSuperAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const { data: admins = [], isLoading, error } = useAdminAccountsQuery();

  useEffect(() => {
    if (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load admins');
    }
  }, [error]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'accounts'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard-stats'] });
  };

  const approve = async (userId: string) => {
    const result = await approvePlatformAdmin(userId);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success('Admin approved');
    invalidate();
  };

  const reject = async (userId: string) => {
    const result = await rejectPlatformAdmin(userId);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success('Admin registration rejected');
    invalidate();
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
    invalidate();
  };

  const pending = admins.filter((a) => a.approval_status === 'pending' && a.role === 'admin');

  const filteredAdmins = useMemo(
    () =>
      admins.filter((admin) =>
        matchesListSearch(search, [admin.full_name, admin.email, admin.role]),
      ),
    [admins, search],
  );

  const hasSearch = search.trim().length > 0;
  const loading = isLoading && !admins.length;

  return (
    <SuperAdminLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Approve or reject admin registrations. Promote active admins to Super Admin.
        </p>

        <input
          type="search"
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md px-4 py-2.5 rounded-xl border border-slate-200 text-[14px] outline-none focus:border-[var(--nx-primary)] focus:ring-2 focus:ring-[rgba(83,71,206,0.15)]"
        />

        <div className="space-y-3">
          {loading ? (
            <MMCard><MMEmptyState message="Loading admins…" /></MMCard>
          ) : admins.length === 0 ? (
            <MMCard><MMEmptyState message="No admin accounts registered." /></MMCard>
          ) : filteredAdmins.length === 0 ? (
            <MMCard>
              <MMEmptyState
                message="No admins match your search."
                hint={hasSearch ? 'Try a different name or email.' : undefined}
              />
            </MMCard>
          ) : (
            filteredAdmins.map((admin) => (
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
                    {admin.approval_status === 'pending' && admin.role === 'admin' && isAdmin && (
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
                    {admin.role === 'super_admin' && !isSuperAdmin && (
                      <span className="text-[12px] text-[var(--nx-muted)] px-2">Super Admin account</span>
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
