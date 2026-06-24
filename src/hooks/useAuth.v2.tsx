import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { SUPER_ADMIN_EMAIL, type AppRole } from '@/types/roles';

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
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<AppRole | null>(null);
  const [doctorStatus, setDoctorStatus] = useState<string | null>(null);

  const loadRole = async (u: User) => {
    if (u.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
      setRole('super_admin');
      setDoctorStatus(null);
      return;
    }
    const { data } = await supabase.from('user_roles').select('role').eq('user_id', u.id).maybeSingle();
    const r = (data?.role as AppRole) || 'patient';
    setRole(r === 'user' ? 'patient' : r);
    if (r === 'doctor') {
      const { data: doc } = await supabase.from('doctors').select('status').eq('user_id', u.id).maybeSingle();
      setDoctorStatus(doc?.status || 'pending');
    } else {
      setDoctorStatus(null);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) loadRole(s.user).finally(() => setLoading(false));
      else setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) loadRole(s.user);
      else { setRole(null); setDoctorStatus(null); }
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setRole(null);
    setDoctorStatus(null);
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
