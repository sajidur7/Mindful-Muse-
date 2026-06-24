import { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import {
  LayoutDashboard, BookOpen, BarChart3, FileText, User, Quote,
  MessageSquare,
} from 'lucide-react';
import { NexusShell, type NexusNavSection } from '@/components/design/NexusShell';
import { usePatientProfile } from '@/hooks/useClinical';
import { getPatientPageMeta } from '@/lib/patientPageMeta';

const sections: NexusNavSection[] = [
  {
    title: 'General',
    items: [
      { to: '/patient/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/journal/new', label: 'Journal', icon: BookOpen },
      { to: '/history', label: 'History', icon: FileText },
      { to: '/patient/quotes', label: 'Saved Quotes', icon: Quote },
      { to: '/patient/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/patient/assessments', label: 'Assessments', icon: FileText },
      { to: '/patient/messages', label: 'Doctor Messages', icon: MessageSquare },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/patient/profile', label: 'Profile', icon: User },
    ],
  },
];

type PatientLayoutProps = {
  children: ReactNode;
  /** Overrides route-derived sticky header title */
  title?: string;
  /** When set, shows ← Back in the sticky header */
  backTo?: string;
  /** Optional actions rendered before the notification bell */
  headerActions?: ReactNode;
};

export function PatientLayout({ children, title, backTo, headerActions }: PatientLayoutProps) {
  const { patient } = usePatientProfile();
  const { pathname } = useLocation();
  const routeMeta = getPatientPageMeta(pathname);

  const pageTitle = title ?? routeMeta?.title;
  const pageBackTo = backTo !== undefined ? backTo : routeMeta?.backTo;

  return (
    <NexusShell
      portalLabel="Patient Portal"
      portalBadge={patient?.patient_id ?? undefined}
      sections={sections}
      pageTitle={pageTitle}
      backTo={pageBackTo}
      headerActions={headerActions}
    >
      {children}
    </NexusShell>
  );
}
