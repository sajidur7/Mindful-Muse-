import { lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AuthProvider } from '@/hooks/useAuth';
import { ProtectedRoute, RoleRedirect } from '@/components/ProtectedRoute';
import { withSuspense } from '@/components/RouteFallback';
import { queryClient } from '@/lib/queryClient';

import Landing from '@/pages/Landing';
import NotFound from '@/pages/NotFound';

import { PatientLoginPage, PatientRegisterPage } from '@/pages/auth/PatientAuth';
import { DoctorLoginPage, DoctorRegisterPage, DoctorPendingPage } from '@/pages/auth/DoctorAuth';
import { AdminLoginPage, AdminRegisterPage, AdminPendingPage } from '@/pages/auth/AdminAuth';

const NewJournal = lazy(() => import('@/pages/NewJournal'));
const JournalDetail = lazy(() => import('@/pages/JournalDetail'));
const SavedQuotes = lazy(() => import('@/pages/SavedQuotes'));
const PatientAiChat = lazy(() => import('@/pages/patient/PatientAiChat'));
const History = lazy(() => import('@/pages/History'));

const PatientDashboard = lazy(() => import('@/pages/patient/PatientDashboard'));
const DailyCheckIn = lazy(() => import('@/pages/patient/DailyCheckIn'));
const PatientAnalytics = lazy(() => import('@/pages/patient/PatientAnalytics'));
const PatientAssessments = lazy(() => import('@/pages/patient/PatientAssessments'));
const AssessmentTake = lazy(() => import('@/pages/patient/AssessmentTake'));
const PatientReports = lazy(() => import('@/pages/patient/PatientReports'));
const PatientProfile = lazy(() => import('@/pages/patient/PatientProfile'));
const PatientDoctorMessages = lazy(() => import('@/pages/patient/PatientDoctorMessages'));

const DoctorDashboard = lazy(() => import('@/pages/doctor/DoctorDashboard'));
const PatientManagement = lazy(() => import('@/pages/doctor/PatientManagement'));
const PatientDetails = lazy(() => import('@/pages/doctor/PatientDetails'));
const DoctorPatientMessages = lazy(() => import('@/pages/doctor/DoctorPatientMessages'));
const DoctorAssessments = lazy(() => import('@/pages/doctor/DoctorAssessments'));
const DoctorAssessmentReview = lazy(() => import('@/pages/doctor/DoctorAssessmentReview'));
const CrisisAlerts = lazy(() => import('@/pages/doctor/CrisisAlerts'));
const DoctorSettings = lazy(() => import('@/pages/doctor/DoctorSettings'));
const DoctorEarlyWarnings = lazy(() => import('@/pages/doctor/DoctorEarlyWarnings'));
const DoctorRecommendations = lazy(() => import('@/pages/doctor/DoctorRecommendations'));

const SuperAdminDashboard = lazy(() => import('@/pages/admin/SuperAdminDashboard'));
const DoctorManagement = lazy(() => import('@/pages/admin/DoctorManagement'));
const AdminClinicManagement = lazy(() => import('@/pages/admin/AdminClinicManagement'));
const AdminAllPatients = lazy(() => import('@/pages/admin/AdminAllPatients'));
const AdminSystemHealth = lazy(() => import('@/pages/admin/AdminSystemHealth'));
const AdminAccountManagement = lazy(() => import('@/pages/admin/AdminAccountManagement'));

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
      <TooltipProvider>
        <AuthProvider>
          <Sonner />
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Landing />} />

              {/* Patient auth */}
              <Route path="/login" element={<Navigate to="/patient/login" replace />} />
              <Route path="/patient/login" element={<PatientLoginPage />} />
              <Route path="/patient/register" element={<PatientRegisterPage />} />

              {/* Doctor auth */}
              <Route path="/doctor/login" element={<DoctorLoginPage />} />
              <Route path="/doctor/register" element={<DoctorRegisterPage />} />
              <Route path="/doctor/pending" element={<DoctorPendingPage />} />

              {/* Admin auth */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin/register" element={<AdminRegisterPage />} />
              <Route path="/admin/pending" element={<AdminPendingPage />} />

              <Route path="/home" element={<ProtectedRoute><RoleRedirect /></ProtectedRoute>} />

              {/* Patient portal */}
              <Route path="/patient/dashboard" element={<ProtectedRoute requiredRole="patient">{withSuspense(<PatientDashboard />)}</ProtectedRoute>} />
              <Route path="/patient/check-in" element={<ProtectedRoute requiredRole="patient">{withSuspense(<DailyCheckIn />)}</ProtectedRoute>} />
              <Route path="/patient/analytics" element={<ProtectedRoute requiredRole="patient">{withSuspense(<PatientAnalytics />)}</ProtectedRoute>} />
              <Route path="/patient/assessments" element={<ProtectedRoute requiredRole="patient">{withSuspense(<PatientAssessments />)}</ProtectedRoute>} />
              <Route path="/patient/assessments/:assessmentId" element={<ProtectedRoute requiredRole="patient">{withSuspense(<AssessmentTake />)}</ProtectedRoute>} />
              <Route path="/patient/reports" element={<ProtectedRoute requiredRole="patient">{withSuspense(<PatientReports />)}</ProtectedRoute>} />
              <Route path="/patient/profile" element={<ProtectedRoute requiredRole="patient">{withSuspense(<PatientProfile />)}</ProtectedRoute>} />
              <Route path="/patient/messages" element={<ProtectedRoute requiredRole="patient">{withSuspense(<PatientDoctorMessages />)}</ProtectedRoute>} />
              <Route path="/journal" element={<Navigate to="/journal/new" replace />} />
              <Route path="/journal/new" element={<ProtectedRoute requiredRole="patient">{withSuspense(<NewJournal />)}</ProtectedRoute>} />
              <Route path="/journal/:id" element={<ProtectedRoute requiredRole="patient">{withSuspense(<JournalDetail />)}</ProtectedRoute>} />
              <Route path="/history" element={<ProtectedRoute requiredRole="patient">{withSuspense(<History />)}</ProtectedRoute>} />
              <Route path="/patient/quotes" element={<ProtectedRoute requiredRole="patient">{withSuspense(<SavedQuotes />)}</ProtectedRoute>} />
              <Route path="/patient/ai-chat" element={<ProtectedRoute requiredRole="patient">{withSuspense(<PatientAiChat />)}</ProtectedRoute>} />

              {/* Doctor portal */}
              <Route path="/doctor/dashboard" element={<ProtectedRoute requiredRole="doctor">{withSuspense(<DoctorDashboard />)}</ProtectedRoute>} />
              <Route path="/doctor/patients" element={<ProtectedRoute requiredRole="doctor">{withSuspense(<PatientManagement />)}</ProtectedRoute>} />
              <Route path="/doctor/patients/:patientId/messages" element={<ProtectedRoute requiredRole="doctor">{withSuspense(<DoctorPatientMessages />)}</ProtectedRoute>} />
              <Route path="/doctor/patients/:patientId" element={<ProtectedRoute requiredRole="doctor">{withSuspense(<PatientDetails />)}</ProtectedRoute>} />
              <Route path="/doctor/assessments" element={<ProtectedRoute requiredRole="doctor">{withSuspense(<DoctorAssessments />)}</ProtectedRoute>} />
              <Route path="/doctor/assessments/:assessmentId" element={<ProtectedRoute requiredRole="doctor">{withSuspense(<DoctorAssessmentReview />)}</ProtectedRoute>} />
              <Route path="/doctor/alerts" element={<ProtectedRoute requiredRole="doctor">{withSuspense(<CrisisAlerts />)}</ProtectedRoute>} />
              <Route path="/doctor/settings" element={<ProtectedRoute requiredRole="doctor">{withSuspense(<DoctorSettings />)}</ProtectedRoute>} />
              <Route path="/doctor/early-warnings" element={<ProtectedRoute requiredRole="doctor">{withSuspense(<DoctorEarlyWarnings />)}</ProtectedRoute>} />
              <Route path="/doctor/recommendations" element={<ProtectedRoute requiredRole="doctor">{withSuspense(<DoctorRecommendations />)}</ProtectedRoute>} />

              {/* Super Admin / Admin portal */}
              <Route path="/admin/dashboard" element={<ProtectedRoute requiredRole="admin">{withSuspense(<SuperAdminDashboard />)}</ProtectedRoute>} />
              <Route path="/admin/doctors" element={<ProtectedRoute requiredRole="admin">{withSuspense(<DoctorManagement />)}</ProtectedRoute>} />
              <Route path="/admin/clinics" element={<ProtectedRoute requiredRole="admin">{withSuspense(<AdminClinicManagement />)}</ProtectedRoute>} />
              <Route path="/admin/admins" element={<ProtectedRoute requiredRole="admin">{withSuspense(<AdminAccountManagement />)}</ProtectedRoute>} />
              <Route path="/admin/patients" element={<ProtectedRoute requiredRole="admin">{withSuspense(<AdminAllPatients />)}</ProtectedRoute>} />
              <Route path="/admin/health" element={<ProtectedRoute requiredRole="admin">{withSuspense(<AdminSystemHealth />)}</ProtectedRoute>} />

              {/* Legacy redirects */}
              <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="/auth" element={<Navigate to="/patient/login" replace />} />
              <Route path="/dashboard" element={<Navigate to="/home" replace />} />
              <Route path="/quotes" element={<Navigate to="/patient/quotes" replace />} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
