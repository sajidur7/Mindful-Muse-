import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { isDoctorApprovedStatus, resolveDoctorApprovalStatus } from '@/lib/doctorAuth';
import { Loader2 } from 'lucide-react';

type Props = {
  children: React.ReactNode;
  requiredRole?: 'patient' | 'doctor' | 'admin' | 'super_admin';
  requireApprovedDoctor?: boolean;
};

export function ProtectedRoute({ children, requiredRole, requireApprovedDoctor = true }: Props) {
  const {
    user,
    loading,
    session,
    isPatient,
    isDoctor,
    isAdmin,
    isSuperAdmin,
    doctorStatus,
    adminApprovalStatus,
    refreshRole,
  } = useAuth();
  const location = useLocation();
  const [doctorGateLoading, setDoctorGateLoading] = useState(false);
  const [liveDoctorStatus, setLiveDoctorStatus] = useState<string | null>(null);

  const effectiveDoctorStatus = liveDoctorStatus ?? doctorStatus;

  useEffect(() => {
    if (loading || !user || requiredRole !== 'doctor' || isSuperAdmin) return;
    if (!requireApprovedDoctor || isDoctorApprovedStatus(doctorStatus)) return;

    let cancelled = false;
    setDoctorGateLoading(true);

    resolveDoctorApprovalStatus({ userId: user.id, accessToken: session?.access_token })
      .then(async ({ status }) => {
        if (cancelled) return;
        setLiveDoctorStatus(status);
        if (isDoctorApprovedStatus(status)) {
          await refreshRole(session?.access_token);
        }
      })
      .finally(() => {
        if (!cancelled) setDoctorGateLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    loading,
    user?.id,
    requiredRole,
    requireApprovedDoctor,
    isSuperAdmin,
    doctorStatus,
    session?.access_token,
    refreshRole,
  ]);

  if (loading || (requiredRole === 'doctor' && doctorGateLoading && !isDoctorApprovedStatus(effectiveDoctorStatus))) {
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

  if (requiredRole === 'admin' && isAdmin && !isSuperAdmin && adminApprovalStatus === 'pending') {
    return <Navigate to="/admin/pending" replace />;
  }

  if (requiredRole === 'admin' && isAdmin && !isSuperAdmin && adminApprovalStatus === 'suspended') {
    return <Navigate to="/admin/login" replace />;
  }

  if (requiredRole === 'doctor') {
    if (!isDoctor && !isSuperAdmin) return <Navigate to="/doctor/login" replace />;
    if (requireApprovedDoctor && isDoctor && !isDoctorApprovedStatus(effectiveDoctorStatus) && !isSuperAdmin) {
      return <Navigate to="/doctor/pending" replace />;
    }
  }

  if (requiredRole === 'patient' && !isPatient && !isSuperAdmin && !isAdmin) {
    if (isDoctor) return <Navigate to="/doctor/dashboard" replace />;
    return <Navigate to="/patient/login" replace />;
  }

  return <>{children}</>;
}

export function RoleRedirect() {
  const { user, loading, isPatient, isDoctor, isAdmin, isSuperAdmin, doctorStatus, adminApprovalStatus } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Navigate to="/" replace />;
  if (isSuperAdmin) return <Navigate to="/admin/dashboard" replace />;
  if (isAdmin) {
    if (adminApprovalStatus === 'active') return <Navigate to="/admin/dashboard" replace />;
    return <Navigate to="/admin/pending" replace />;
  }
  if (isDoctor) {
    if (isDoctorApprovedStatus(doctorStatus)) return <Navigate to="/doctor/dashboard" replace />;
    return <Navigate to="/doctor/pending" replace />;
  }
  if (isPatient) return <Navigate to="/patient/dashboard" replace />;
  return <Navigate to="/patient/dashboard" replace />;
}
