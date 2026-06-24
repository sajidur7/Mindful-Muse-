export type AdminPageMeta = {
  title: string;
  backTo?: string;
};

const EXACT_ROUTES: Record<string, AdminPageMeta> = {
  '/admin/dashboard': { title: 'Dashboard' },
  '/admin/doctors': { title: 'Doctors' },
  '/admin/admins': { title: 'Admins' },
  '/admin/patients': { title: 'All Patients' },
  '/admin/health': { title: 'System Health' },
  '/admin/clinics': { title: 'Multi-Doctor Clinics' },
};

export function getAdminPageMeta(pathname: string): AdminPageMeta | undefined {
  if (EXACT_ROUTES[pathname]) return EXACT_ROUTES[pathname];

  return undefined;
}
