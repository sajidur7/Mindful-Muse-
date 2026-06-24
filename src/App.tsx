import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AuthProvider } from '@/hooks/useAuth';
import { ProtectedRoute, RoleRedirect } from '@/components/ProtectedRoute';

import Landing from '@/pages/Landing';
import NotFound from '@/pages/NotFound';
import NewJournal from '@/pages/NewJournal';
import JournalDetail from '@/pages/JournalDetail';
import RandomChat from '@/pages/RandomChat';
import SavedQuotes from '@/pages/SavedQuotes';
import PatientAiChat from '@/pages/patient/PatientAiChat';
import History from '@/pages/History';

import { PatientLoginPage, PatientRegisterPage } from '@/pages/auth/PatientAuth';
import { DoctorLoginPage, DoctorRegisterPage, DoctorPendingPage } from '@/pages/auth/DoctorAuth';
import { AdminLoginPage, AdminRegisterPage, AdminPendingPage } from '@/pages/auth/AdminAuth';

import PatientDashboard from '@/pages/patient/PatientDashboard';
import DailyCheckIn from '@/pages/patient/DailyCheckIn';
import PatientAnalytics from '@/pages/patient/PatientAnalytics';
import PatientAssessments from '@/pages/patient/PatientAssessments';
import AssessmentTake from '@/pages/patient/AssessmentTake';
import PatientReports from '@/pages/patient/PatientReports';
import PatientProfile from '@/pages/patient/PatientProfile';
import PatientDoctorMessages from '@/pages/patient/PatientDoctorMessages';

import DoctorDashboard from '@/pages/doctor/DoctorDashboard';
import PatientManagement from '@/pages/doctor/PatientManagement';
import PatientDetails from '@/pages/doctor/PatientDetails';
import DoctorPatientMessages from '@/pages/doctor/DoctorPatientMessages';
import DoctorAssessments from '@/pages/doctor/DoctorAssessments';
import DoctorAssessmentReview from '@/pages/doctor/DoctorAssessmentReview';
import CrisisAlerts from '@/pages/doctor/CrisisAlerts';
import DoctorSettings from '@/pages/doctor/DoctorSettings';
import DoctorEarlyWarnings from '@/pages/doctor/DoctorEarlyWarnings';
import DoctorRecommendations from '@/pages/doctor/DoctorRecommendations';

import SuperAdminDashboard from '@/pages/admin/SuperAdminDashboard';
import DoctorManagement from '@/pages/admin/DoctorManagement';
import AdminClinicManagement from '@/pages/admin/AdminClinicManagement';
import AdminAllPatients from '@/pages/admin/AdminAllPatients';
import AdminSystemHealth from '@/pages/admin/AdminSystemHealth';
import AdminAccountManagement from '@/pages/admin/AdminAccountManagement';

const queryClient = new QueryClient();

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
              <Route path="/patient/dashboard" element={<ProtectedRoute requiredRole="patient"><PatientDashboard /></ProtectedRoute>} />
              <Route path="/patient/check-in" element={<ProtectedRoute requiredRole="patient"><DailyCheckIn /></ProtectedRoute>} />
              <Route path="/patient/analytics" element={<ProtectedRoute requiredRole="patient"><PatientAnalytics /></ProtectedRoute>} />
              <Route path="/patient/assessments" element={<ProtectedRoute requiredRole="patient"><PatientAssessments /></ProtectedRoute>} />
              <Route path="/patient/assessments/:assessmentId" element={<ProtectedRoute requiredRole="patient"><AssessmentTake /></ProtectedRoute>} />
              <Route path="/patient/reports" element={<ProtectedRoute requiredRole="patient"><PatientReports /></ProtectedRoute>} />
              <Route path="/patient/profile" element={<ProtectedRoute requiredRole="patient"><PatientProfile /></ProtectedRoute>} />
              <Route path="/patient/messages" element={<ProtectedRoute requiredRole="patient"><PatientDoctorMessages /></ProtectedRoute>} />
              <Route path="/journal" element={<Navigate to="/journal/new" replace />} />
              <Route path="/journal/new" element={<ProtectedRoute requiredRole="patient"><NewJournal /></ProtectedRoute>} />
              <Route path="/journal/:id" element={<ProtectedRoute requiredRole="patient"><JournalDetail /></ProtectedRoute>} />
              <Route path="/history" element={<ProtectedRoute requiredRole="patient"><History /></ProtectedRoute>} />
              <Route path="/random-chat" element={<ProtectedRoute requiredRole="patient"><RandomChat /></ProtectedRoute>} />
              <Route path="/patient/quotes" element={<ProtectedRoute requiredRole="patient"><SavedQuotes /></ProtectedRoute>} />
              <Route path="/patient/ai-chat" element={<ProtectedRoute requiredRole="patient"><PatientAiChat /></ProtectedRoute>} />

              {/* Doctor portal */}
              <Route path="/doctor/dashboard" element={<ProtectedRoute requiredRole="doctor"><DoctorDashboard /></ProtectedRoute>} />
              <Route path="/doctor/patients" element={<ProtectedRoute requiredRole="doctor"><PatientManagement /></ProtectedRoute>} />
              <Route path="/doctor/patients/:patientId/messages" element={<ProtectedRoute requiredRole="doctor"><DoctorPatientMessages /></ProtectedRoute>} />
              <Route path="/doctor/patients/:patientId" element={<ProtectedRoute requiredRole="doctor"><PatientDetails /></ProtectedRoute>} />
              <Route path="/doctor/assessments" element={<ProtectedRoute requiredRole="doctor"><DoctorAssessments /></ProtectedRoute>} />
              <Route path="/doctor/assessments/:assessmentId" element={<ProtectedRoute requiredRole="doctor"><DoctorAssessmentReview /></ProtectedRoute>} />
              <Route path="/doctor/alerts" element={<ProtectedRoute requiredRole="doctor"><CrisisAlerts /></ProtectedRoute>} />
              <Route path="/doctor/settings" element={<ProtectedRoute requiredRole="doctor"><DoctorSettings /></ProtectedRoute>} />
              <Route path="/doctor/early-warnings" element={<ProtectedRoute requiredRole="doctor"><DoctorEarlyWarnings /></ProtectedRoute>} />
              <Route path="/doctor/recommendations" element={<ProtectedRoute requiredRole="doctor"><DoctorRecommendations /></ProtectedRoute>} />

              {/* Super Admin / Admin portal */}
              <Route path="/admin/dashboard" element={<ProtectedRoute requiredRole="admin"><SuperAdminDashboard /></ProtectedRoute>} />
              <Route path="/admin/doctors" element={<ProtectedRoute requiredRole="admin"><DoctorManagement /></ProtectedRoute>} />
              <Route path="/admin/clinics" element={<ProtectedRoute requiredRole="admin"><AdminClinicManagement /></ProtectedRoute>} />
              <Route path="/admin/admins" element={<ProtectedRoute requiredRole="admin"><AdminAccountManagement /></ProtectedRoute>} />
              <Route path="/admin/patients" element={<ProtectedRoute requiredRole="admin"><AdminAllPatients /></ProtectedRoute>} />
              <Route path="/admin/health" element={<ProtectedRoute requiredRole="admin"><AdminSystemHealth /></ProtectedRoute>} />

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
