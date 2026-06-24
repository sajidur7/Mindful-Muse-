export type DoctorPageMeta = {
  title: string;
  backTo?: string;
};

const EXACT_ROUTES: Record<string, DoctorPageMeta> = {
  '/doctor/dashboard': { title: 'Dashboard' },
  '/doctor/patients': { title: 'Patients' },
  '/doctor/assessments': { title: 'Assessments' },
  '/doctor/recommendations': { title: 'AI Recommendations' },
  '/doctor/alerts': { title: 'Crisis Alerts' },
  '/doctor/early-warnings': { title: 'Early Warnings' },
  '/doctor/settings': { title: 'Settings' },
  '/doctor/reports': { title: 'Reports & Analytics' },
};

export function getDoctorPageMeta(pathname: string): DoctorPageMeta | undefined {
  if (EXACT_ROUTES[pathname]) return EXACT_ROUTES[pathname];

  if (/^\/doctor\/assessments\/[^/]+$/.test(pathname)) {
    return { title: 'Assessment Review', backTo: '/doctor/assessments' };
  }

  if (/^\/doctor\/patients\/[^/]+\/messages$/.test(pathname)) {
    return { title: 'Messages', backTo: '/doctor/patients' };
  }

  if (/^\/doctor\/patients\/[^/]+$/.test(pathname)) {
    return { title: 'Patient Details', backTo: '/doctor/patients' };
  }

  return undefined;
}
