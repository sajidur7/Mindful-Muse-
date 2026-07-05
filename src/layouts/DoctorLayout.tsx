import { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, FileText, AlertTriangle, Settings,
  Bell, Sparkles,
} from 'lucide-react';
import { MMShell, type MMNavSection } from '@/components/design/MMShell';
import { useDoctorProfile } from '@/hooks/useClinical';
import { getDoctorPageMeta } from '@/lib/doctorPageMeta';
import { prefetchListRoute } from '@/lib/prefetchLists';

const sections: MMNavSection[] = [
  {
    title: 'General',
    items: [
      { to: '/doctor/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/doctor/patients', label: 'Patients', icon: Users },
    ],
  },
  {
    title: 'Clinical',
    items: [
      { to: '/doctor/assessments', label: 'Assessments', icon: FileText },
      { to: '/doctor/recommendations', label: 'AI Recommendations', icon: Sparkles },
      { to: '/doctor/alerts', label: 'Crisis Alerts', icon: AlertTriangle },
      { to: '/doctor/early-warnings', label: 'Early Warnings', icon: Bell },
    ],
  },
  {
    title: 'Settings',
    items: [
      { to: '/doctor/settings', label: 'Settings', icon: Settings },
    ],
  },
];

type DoctorLayoutProps = {
  children: ReactNode;
  /** Overrides route-derived sticky header title */
  title?: string;
  /** When set, shows ← Back in the sticky header */
  backTo?: string;
  /** Optional actions rendered before the notification bell */
  headerActions?: ReactNode;
};

export function DoctorLayout({ children, title, backTo, headerActions }: DoctorLayoutProps) {
  const { doctor } = useDoctorProfile();
  const { pathname } = useLocation();
  const routeMeta = getDoctorPageMeta(pathname);

  const pageTitle = title ?? routeMeta?.title;
  const pageBackTo = backTo !== undefined ? backTo : routeMeta?.backTo;

  return (
    <MMShell
      portalLabel="Clinical Portal"
      portalBadge={doctor?.doctor_id ?? undefined}
      portalSubtext={doctor?.clinic_name ?? undefined}
      sections={sections}
      pageTitle={pageTitle}
      backTo={pageBackTo}
      headerActions={headerActions}
      onNavPrefetch={(to) => prefetchListRoute(to, { doctorId: doctor?.id })}
    >
      {children}
    </MMShell>
  );
}
