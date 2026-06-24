import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MMAuthShell } from '@/components/design/MMAuthShell';
import { supabase } from '@/integrations/supabase/client';
import { SUPER_ADMIN_EMAIL } from '@/types/roles';
import { validatePassword, MIN_PASSWORD_LENGTH } from '@/lib/passwordValidation';
import { registerUser } from '@/lib/registerUser';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { refreshRole } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: '', password: '' });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const passwordError = validatePassword(form.password);
    if (passwordError) {
      toast.error(passwordError);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword(form);
      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes('invalid login credentials')) {
          toast.error(
            'Login failed. Run scripts/ONE_STEP_SUPER_ADMIN.sql in Supabase SQL Editor, then npm run verify:admin. Use password 12345678 (8 chars).',
            { duration: 10000 },
          );
        } else {
          toast.error(error.message);
        }
        return;
      }

      await refreshRole();

      const isSuper = data.user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
      const { data: roleData } = await supabase.from('user_roles').select('role').eq('user_id', data.user.id).maybeSingle();
      const role = isSuper ? 'super_admin' : roleData?.role;

      if (role !== 'super_admin' && role !== 'admin') {
        await supabase.auth.signOut();
        toast.error('Access denied. Admin credentials required.');
        return;
      }

      if (role === 'admin' && !isSuper) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('approval_status')
          .eq('user_id', data.user.id)
          .maybeSingle();
        if (profile?.approval_status === 'suspended') {
          await supabase.auth.signOut();
          toast.error('Your admin account has been suspended.');
          return;
        }
        if (profile?.approval_status !== 'active') {
          toast.info('Your admin account is pending Super Admin approval.');
          navigate('/admin/pending');
          return;
        }
      }

      toast.success(isSuper ? 'Welcome, Super Admin' : 'Welcome, Admin');
      navigate('/admin/dashboard');
    } finally {
      setLoading(false);
    }
  };

  return (
    <MMAuthShell title="Admin Login" description="Platform administration and doctor approval portal." portalLabel="Platform Administration" icon={Shield} variant="admin">
      <form onSubmit={handleLogin} className="space-y-5">
        <div>
          <Label className="text-[13px]">Email</Label>
          <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-input mt-1.5 border-cu-cloud bg-cu-white" />
        </div>
        <div>
          <Label className="text-[13px]">Password</Label>
          <div className="relative mt-1.5">
            <Input type={showPassword ? 'text' : 'password'} required minLength={MIN_PASSWORD_LENGTH} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="rounded-input pr-10 border-cu-cloud bg-cu-white" />
            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-cu-slate bg-transparent border-0 cursor-pointer">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <button type="submit" disabled={loading} className="mm-btn-primary w-full disabled:opacity-50">
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
        <p className="text-center text-[11px] text-[#7a7a7a]">
          Super Admin: {SUPER_ADMIN_EMAIL} · Password min {MIN_PASSWORD_LENGTH} chars (default: 12345678)
        </p>
        <p className="text-center text-[13px] text-cu-slate">
          Need admin access? <Link to="/admin/register" className="mm-link">Register as Admin</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}

export function AdminRegisterPage() {
  const navigate = useNavigate();
  const { refreshRole } = useAuth();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
      toast.error('This email is reserved for Super Admin. Please login instead.');
      return;
    }
    const passwordError = validatePassword(form.password);
    if (passwordError) {
      toast.error(passwordError);
      return;
    }
    setLoading(true);
    try {
      await registerUser({
        email: form.email,
        password: form.password,
        role: 'admin',
        metadata: { full_name: form.fullName, role: 'admin' },
      });
      await refreshRole();
      toast.success('Registration submitted! Await Super Admin approval.');
      navigate('/admin/pending');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <MMAuthShell title="Admin Registration" description="Register as a platform administrator." portalLabel="Platform Administration" icon={Shield} variant="admin">
      <form onSubmit={handleSignup} className="space-y-4">
        <div>
          <Label className="text-[13px]">Full Name</Label>
          <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="rounded-input mt-1.5 border-cu-cloud bg-cu-white" />
        </div>
        <div>
          <Label className="text-[13px]">Email</Label>
          <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-input mt-1.5 border-cu-cloud bg-cu-white" />
        </div>
        <div>
          <Label className="text-[13px]">Password</Label>
          <Input type="password" required minLength={MIN_PASSWORD_LENGTH} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="rounded-input mt-1.5 border-cu-cloud bg-cu-white" />
        </div>
        <button type="submit" disabled={loading} className="mm-btn-primary w-full disabled:opacity-50">
          {loading ? 'Creating...' : 'Create Admin Account'}
        </button>
        <p className="text-center text-[13px] text-cu-slate">
          Already have access? <Link to="/admin/login" className="mm-link">Sign in</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}

export function AdminPendingPage() {
  return (
    <MMAuthShell title="Awaiting Approval" description="Your admin registration is pending Super Admin review." portalLabel="Platform Administration" icon={Shield} variant="admin">
      <div className="text-center space-y-5 py-2">
        <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mx-auto">
          <Shield className="h-8 w-8 text-amber-600" />
        </div>
        <p className="text-[14px] text-cu-slate leading-relaxed">
          A Super Admin must approve your account before you can access the admin portal.
        </p>
        <Link to="/" className="mm-btn-secondary inline-flex">Back to Home</Link>
      </div>
    </MMAuthShell>
  );
}
