import { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, Stethoscope, Activity, ChevronDown, ChevronRight, Shield,
} from 'lucide-react';
import { MMShell, type MMNavSection } from '@/components/design/MMShell';
import { useAuth } from '@/hooks/useAuth';
import { getAdminPageMeta } from '@/lib/adminPageMeta';
import { prefetchListRoute } from '@/lib/prefetchLists';
import { cn } from '@/lib/utils';

const sections: MMNavSection[] = [
  {
    title: 'General',
    items: [
      { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Management',
    items: [
      { to: '/admin/doctors', label: 'Doctors', icon: Stethoscope },
      { to: '/admin/admins', label: 'Admins', icon: Shield },
      { to: '/admin/patients', label: 'All Patients', icon: Users },
    ],
  },
  {
    title: 'System',
    items: [
      { to: '/admin/health', label: 'System Health', icon: Activity },
    ],
  },
];

type SuperAdminLayoutProps = {
  children: ReactNode;
  /** Overrides route-derived sticky header title */
  title?: string;
  /** When set, shows ← Back in the sticky header */
  backTo?: string;
  /** Optional actions rendered before the notification bell */
  headerActions?: ReactNode;
};

export function SuperAdminLayout({ children, title, backTo, headerActions }: SuperAdminLayoutProps) {
  const { isSuperAdmin } = useAuth();
  const { pathname } = useLocation();
  const routeMeta = getAdminPageMeta(pathname);

  const pageTitle = title ?? routeMeta?.title;
  const pageBackTo = backTo !== undefined ? backTo : routeMeta?.backTo;

  return (
    <MMShell
      portalLabel="Platform Admin"
      portalBadge={isSuperAdmin ? 'Super Admin' : 'Admin'}
      sections={sections}
      pageTitle={pageTitle}
      backTo={pageBackTo}
      headerActions={headerActions}
      onNavPrefetch={prefetchListRoute}
    >
      {children}
    </MMShell>
  );
}

export function DoctorHierarchyTree({ doctors }: { doctors: any[] }) {
  return (
    <div className="space-y-3">
      {doctors.map((doc) => (
        <div key={doc.id} className="rounded-card border border-cu-cloud bg-cu-white overflow-hidden">
          <div className="bg-cu-paper px-4 sm:px-5 py-4 flex flex-wrap items-center gap-3">
            <ChevronDown className="h-4 w-4 text-cu-ink shrink-0" />
            <div className="flex-1 min-w-0 basis-[200px]">
              <p className="nexus-display text-[14px] text-cu-ink">{doc.name || doc.clinic_name}</p>
              <p className="text-[11px] text-cu-slate font-mono truncate">
                {doc.doctor_id || 'Pending'} · {doc.email}
              </p>
            </div>
            <span
              className={cn(
                'text-[10px] px-2.5 py-1 rounded-full capitalize font-medium',
                doc.status === 'approved' && 'bg-emerald-50 text-emerald-600',
                doc.status === 'pending' && 'bg-amber-50 text-amber-600',
                doc.status === 'suspended' && 'bg-rose-50 text-rose-600',
              )}
            >
              {doc.status}
            </span>
          </div>
          <div className="px-5 py-3 space-y-1">
            {(doc.patients || []).length === 0 ? (
              <p className="text-[12px] text-cu-slate py-2 pl-6">No linked patients</p>
            ) : (
              doc.patients.map((p: any) => (
                <div key={p.id} className="flex items-center gap-2 py-1.5 pl-6 text-[13px]">
                  <ChevronRight className="h-3 w-3 text-cu-slate" />
                  <span className="text-cu-ink">{p.name || 'Patient'}</span>
                  <span className="text-[11px] font-mono text-cu-ink">{p.patient_id}</span>
                  {p.email && <span className="text-[11px] text-cu-slate">{p.email}</span>}
                </div>
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
