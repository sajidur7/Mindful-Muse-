#!/bin/bash
# Applies clinical platform file updates (use when agent cannot overwrite existing files)
set -e
ROOT="/Users/shimul/Documents/Final/mindful-muse-main"
cd "$ROOT"

echo "Applying clinical revamp patches..."

# useAuth.tsx already written by agent if missing - patch via cat
cat > "$ROOT/src/hooks/useAuth.tsx" << 'EOF'
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

type AppRole = 'user' | 'patient' | 'doctor' | 'admin' | 'super_admin';

type AuthContextType = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  role: AppRole | null;
  isPatient: boolean;
  isDoctor: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<AppRole | null>(null);

  const loadRole = async (userId: string) => {
    const { data } = await supabase.from('user_roles').select('role').eq('user_id', userId).maybeSingle();
    const r = (data?.role as AppRole) || 'patient';
    setRole(r === 'user' ? 'patient' : r);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) loadRole(s.user.id).finally(() => setLoading(false));
      else setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) loadRole(s.user.id);
      else setRole(null);
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => { await supabase.auth.signOut(); setRole(null); };
  const normalizedRole = role === 'user' ? 'patient' : role;

  return (
    <AuthContext.Provider value={{
      user, session, loading, role: normalizedRole,
      isPatient: normalizedRole === 'patient',
      isDoctor: normalizedRole === 'doctor',
      isAdmin: normalizedRole === 'admin' || normalizedRole === 'super_admin',
      isSuperAdmin: normalizedRole === 'super_admin',
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
EOF

cat > "$ROOT/src/components/ProtectedRoute.tsx" << 'EOF'
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Loader2 } from 'lucide-react';

type ProtectedRouteProps = {
  children: React.ReactNode;
  requiredRole?: 'patient' | 'doctor' | 'admin';
};

export function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { user, loading, isPatient, isDoctor, isAdmin } = useAuth();
  const location = useLocation();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!user) {
    const roleParam = requiredRole === 'doctor' ? 'doctor' : 'patient';
    return <Navigate to={`/auth?role=${roleParam}`} state={{ from: location }} replace />;
  }
  if (requiredRole === 'patient' && !isPatient && !isAdmin) {
    if (isDoctor) return <Navigate to="/doctor/dashboard" replace />;
    return <Navigate to="/auth?role=patient" replace />;
  }
  if (requiredRole === 'doctor' && !isDoctor && !isAdmin) {
    if (isPatient) return <Navigate to="/patient/dashboard" replace />;
    return <Navigate to="/auth?role=doctor" replace />;
  }
  if (requiredRole === 'admin' && !isAdmin) return <Navigate to="/patient/dashboard" replace />;
  return <>{children}</>;
}

export function RoleRedirect() {
  const { user, loading, isPatient, isDoctor, isAdmin } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!user) return <Navigate to="/" replace />;
  if (isDoctor || isAdmin) return <Navigate to="/doctor/dashboard" replace />;
  if (isPatient) return <Navigate to="/patient/dashboard" replace />;
  return <Navigate to="/patient/dashboard" replace />;
}
EOF

echo "Clinical revamp core files patched."
echo "Run: supabase db push or apply migration 20260614000000_clinical_platform.sql"
