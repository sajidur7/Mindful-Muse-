// Clinical platform router extension — import into App.tsx
export const clinicalRoutes = [
  { path: '/patient/dashboard', component: 'PatientDashboard' },
  { path: '/patient/check-in', component: 'DailyCheckIn' },
  { path: '/patient/analytics', component: 'PatientAnalytics' },
  { path: '/patient/assessments', component: 'PatientAssessments' },
  { path: '/patient/reports', component: 'PatientReports' },
  { path: '/patient/profile', component: 'PatientProfile' },
  { path: '/doctor/dashboard', component: 'DoctorDashboard' },
  { path: '/doctor/patients', component: 'PatientManagement' },
  { path: '/doctor/patients/:patientId/messages', component: 'DoctorPatientMessages' },
  { path: '/doctor/patients/:patientId', component: 'PatientDetails' },
  { path: '/doctor/assessments', component: 'DoctorAssessments' },
  { path: '/doctor/alerts', component: 'CrisisAlerts' },
  { path: '/doctor/settings', component: 'DoctorSettings' },
];
