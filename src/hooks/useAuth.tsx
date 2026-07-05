import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { isDoctorApprovedStatus, resolveDoctorApprovalStatus } from '@/lib/doctorAuth';
import { SUPER_ADMIN_EMAIL, type AppRole } from '@/types/roles';

export type AuthRoleSnapshot = {
  role: AppRole | null;
  doctorStatus: string | null;
  adminApprovalStatus: string | null;
};

type AuthContextType = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  role: AppRole | null;
  isPatient: boolean;
  isDoctor: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  doctorStatus: string | null;
  adminApprovalStatus: string | null;
  refreshRole: (accessToken?: string) => Promise<AuthRoleSnapshot>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<AppRole | null>(null);
  const [doctorStatus, setDoctorStatus] = useState<string | null>(null);
  const [adminApprovalStatus, setAdminApprovalStatus] = useState<string | null>(null);

  const loadRole = useCallback(async (u: User, accessToken?: string): Promise<AuthRoleSnapshot> => {
    if (u.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
      setRole('super_admin');
      setDoctorStatus(null);
      setAdminApprovalStatus('active');
      return { role: 'super_admin', doctorStatus: null, adminApprovalStatus: 'active' };
    }

    let token = accessToken;
    if (!token) {
      const { data: { session: s } } = await supabase.auth.getSession();
      token = s?.access_token;
    }

    const { data, error } = await supabase.from('user_roles').select('role').eq('user_id', u.id).maybeSingle();
    if (error) console.warn('loadRole user_roles:', error.message);

    const r = (data?.role as AppRole) || 'patient';
    const normalized = r === 'user' ? 'patient' : r;
    setRole(normalized);

    if (normalized === 'doctor') {
      const { status } = await resolveDoctorApprovalStatus({ userId: u.id, accessToken: token });
      const resolved = status ?? 'pending';
      setDoctorStatus(resolved);
      setAdminApprovalStatus(null);
      return { role: normalized, doctorStatus: resolved, adminApprovalStatus: null };
    }

    if (normalized === 'admin') {
      setDoctorStatus(null);
      const { data: profile } = await supabase.from('profiles').select('approval_status').eq('user_id', u.id).maybeSingle();
      const adminStatus = profile?.approval_status || 'pending';
      setAdminApprovalStatus(adminStatus);
      return { role: normalized, doctorStatus: null, adminApprovalStatus: adminStatus };
    }

    setDoctorStatus(null);
    setAdminApprovalStatus(null);
    return { role: normalized, doctorStatus: null, adminApprovalStatus: null };
  }, []);

  const refreshRole = useCallback(async (accessToken?: string): Promise<AuthRoleSnapshot> => {
    const { data: { user: u } } = await supabase.auth.getUser();
    if (!u) {
      return { role: null, doctorStatus: null, adminApprovalStatus: null };
    }
    return loadRole(u, accessToken);
  }, [loadRole]);

  // Session bootstrap — never call Supabase DB inside onAuthStateChange (deadlock risk).
  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      if (!mounted) return;
      setSession(s);
      setUser(s?.user ?? null);
      if (!s?.user) setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      if (!mounted) return;
      setSession(s);
      setUser(s?.user ?? null);
      if (!s?.user) {
        setRole(null);
        setDoctorStatus(null);
        setAdminApprovalStatus(null);
        setLoading(false);
      }
      if (event === 'SIGNED_OUT' || event === 'USER_DELETED') {
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load role whenever the signed-in user changes (outside auth lock).
  // Do not depend on session.access_token — token refresh would re-trigger loading spinners.
  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    setLoading(true);

    loadRole(user)
      .catch((err) => console.warn('loadRole failed:', err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, loadRole]);

  const signOut = async () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('mm_notifications_read_')) keysToRemove.push(key);
      }
      keysToRemove.forEach((key) => localStorage.removeItem(key));
    } catch {
      /* ignore */
    }
    await supabase.auth.signOut();
    setRole(null);
    setDoctorStatus(null);
    setAdminApprovalStatus(null);
  };

  const normalizedRole = role === 'user' ? 'patient' : role;

  return (
    <AuthContext.Provider value={{
      user, session, loading, role: normalizedRole,
      isPatient: normalizedRole === 'patient',
      isDoctor: normalizedRole === 'doctor',
      isAdmin: normalizedRole === 'admin' || normalizedRole === 'super_admin',
      isSuperAdmin: normalizedRole === 'super_admin' || user?.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase(),
      doctorStatus,
      adminApprovalStatus,
      refreshRole,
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
