import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Loader2 } from 'lucide-react';

type Props = {
  children: React.ReactNode;
  requiredRole?: 'patient' | 'doctor' | 'admin' | 'super_admin';
  requireApprovedDoctor?: boolean;
};

export function ProtectedRoute({ children, requiredRole, requireApprovedDoctor = true }: Props) {
  const { user, loading, isPatient, isDoctor, isAdmin, isSuperAdmin, doctorStatus } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    const loginPaths: Record<string, string> = {
      patient: '/patient/login',
      doctor: '/doctor/login',
      admin: '/admin/login',
      super_admin: '/admin/login',
    };
    const path = requiredRole ? loginPaths[requiredRole] : '/patient/login';
    return <Navigate to={path} state={{ from: location }} replace />;
  }

  if (requiredRole === 'super_admin' && !isSuperAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  if (requiredRole === 'admin' && !isAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  if (requiredRole === 'doctor') {
    if (!isDoctor && !isSuperAdmin) return <Navigate to="/doctor/login" replace />;
    if (requireApprovedDoctor && isDoctor && doctorStatus !== 'approved' && !isSuperAdmin) {
      return <Navigate to="/doctor/pending" replace />;
    }
  }

  if (requiredRole === 'patient' && !isPatient && !isSuperAdmin) {
    if (isDoctor) return <Navigate to="/doctor/dashboard" replace />;
    if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
    return <Navigate to="/patient/login" replace />;
  }

  return <>{children}</>;
}

export function RoleRedirect() {
  const { user, loading, isPatient, isDoctor, isAdmin, isSuperAdmin, doctorStatus } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!user) return <Navigate to="/" replace />;
  if (isSuperAdmin) return <Navigate to="/admin/dashboard" replace />;
  if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
  if (isDoctor) {
    if (doctorStatus !== 'approved') return <Navigate to="/doctor/pending" replace />;
    return <Navigate to="/doctor/dashboard" replace />;
  }
  if (isPatient) return <Navigate to="/patient/dashboard" replace />;
  return <Navigate to="/patient/dashboard" replace />;
}
