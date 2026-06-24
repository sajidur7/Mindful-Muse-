export type PatientPageMeta = {
  title: string;
  backTo?: string;
};

const EXACT_ROUTES: Record<string, PatientPageMeta> = {
  '/patient/dashboard': { title: 'Dashboard' },
  '/patient/check-in': { title: 'Daily Check-In', backTo: '/patient/dashboard' },
  '/journal/new': { title: 'New Entry', backTo: '/patient/dashboard' },
  '/history': { title: 'Journal History' },
  '/patient/quotes': { title: 'Saved Quotes' },
  '/patient/analytics': { title: 'Analytics' },
  '/patient/assessments': { title: 'Assessments' },
  '/patient/messages': { title: 'Doctor Messages' },
  '/patient/profile': { title: 'Profile' },
  '/patient/reports': { title: 'Reports' },
  '/patient/ai-chat': { title: 'Talk to AI', backTo: '/journal/new' },
};

export function getPatientPageMeta(pathname: string): PatientPageMeta | undefined {
  if (EXACT_ROUTES[pathname]) return EXACT_ROUTES[pathname];

  if (/^\/journal\/[^/]+$/.test(pathname)) {
    return { title: 'Journal Entry', backTo: '/history' };
  }

  if (/^\/patient\/assessments\/[^/]+$/.test(pathname)) {
    return { title: 'Assessment', backTo: '/patient/assessments' };
  }

  return undefined;
}
