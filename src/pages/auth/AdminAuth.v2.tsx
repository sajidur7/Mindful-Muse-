import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MMAuthShell } from '@/components/design/MMAuthShell';
import { supabase } from '@/integrations/supabase/client';
import { SUPER_ADMIN_EMAIL } from '@/types/roles';
import { toast } from 'sonner';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: '', password: '' });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword(form);
    setLoading(false);
    if (error) { toast.error(error.message); return; }

    const isSuper = data.user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
    const { data: roleData } = await supabase.from('user_roles').select('role').eq('user_id', data.user.id).maybeSingle();
    const role = isSuper ? 'super_admin' : roleData?.role;

    if (role !== 'super_admin' && role !== 'admin') {
      await supabase.auth.signOut();
      toast.error('Access denied. Admin credentials required.');
      return;
    }

    toast.success(isSuper ? 'Welcome, Super Admin' : 'Welcome, Admin');
    navigate('/admin/dashboard');
  };

  return (
    <MMAuthShell title="Admin Login" description="Platform administration and doctor approval portal." portalLabel="Platform Administration" icon={Shield} variant="admin">
      <form onSubmit={handleLogin} className="space-y-5">
        <div>
          <Label className="text-[13px]">Email</Label>
          <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-xl mt-1.5 border-[#e0e0e0]" />
        </div>
        <div>
          <Label className="text-[13px]">Password</Label>
          <div className="relative mt-1.5">
            <Input type={showPassword ? 'text' : 'password'} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="rounded-xl pr-10 border-[#e0e0e0]" />
            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#646464] bg-transparent border-0 cursor-pointer">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <button type="submit" disabled={loading} className="mm-btn-primary w-full disabled:opacity-50">
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
        <p className="text-center text-[11px] text-[#7a7a7a]">Super Admin: {SUPER_ADMIN_EMAIL}</p>
        <p className="text-center text-[13px] text-[#646464]">
          Need admin access? <Link to="/admin/register" className="mm-link">Register as Admin</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}

export function AdminRegisterPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
      toast.error('This email is reserved for Super Admin. Please login instead.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: { data: { full_name: form.fullName, role: 'admin' } },
    });
    setLoading(false);
    if (error) toast.error(error.message);
    else {
      toast.success('Admin account created. You can now sign in.');
      navigate('/admin/login');
    }
  };

  return (
    <MMAuthShell title="Admin Registration" description="Register as a platform administrator." portalLabel="Platform Administration" icon={Shield} variant="admin">
      <form onSubmit={handleSignup} className="space-y-4">
        <div>
          <Label className="text-[13px]">Full Name</Label>
          <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="rounded-xl mt-1.5 border-[#e0e0e0]" />
        </div>
        <div>
          <Label className="text-[13px]">Email</Label>
          <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-xl mt-1.5 border-[#e0e0e0]" />
        </div>
        <div>
          <Label className="text-[13px]">Password</Label>
          <Input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="rounded-xl mt-1.5 border-[#e0e0e0]" />
        </div>
        <button type="submit" disabled={loading} className="mm-btn-primary w-full disabled:opacity-50">
          {loading ? 'Creating...' : 'Create Admin Account'}
        </button>
        <p className="text-center text-[13px] text-[#646464]">
          Already have access? <Link to="/admin/login" className="mm-link">Sign in</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}
