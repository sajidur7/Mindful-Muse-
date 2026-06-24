import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Stethoscope, Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MMAuthShell } from '@/components/design/MMAuthShell';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export function PatientLoginPage() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: '', password: '' });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword(form);
    setLoading(false);
    if (error) toast.error(error.message);
    else {
      toast.success('Welcome back');
      navigate('/patient/dashboard');
    }
  };

  return (
    <MMAuthShell
      title="Patient Login"
      description="Access your mood tracking, journals, and assessments."
      portalLabel="Patient Portal"
      icon={Stethoscope}
    >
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
        <p className="text-center text-[13px] text-[#646464]">
          No account? <Link to="/patient/register" className="mm-link">Register as Patient</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}

export function PatientRegisterPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    fullName: '', email: '', password: '', assignedDoctorEmail: '',
  });

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        data: {
          full_name: form.fullName,
          role: 'patient',
          wellness_contact_email: form.assignedDoctorEmail.trim().toLowerCase(),
        },
      },
    });
    setLoading(false);
    if (error) toast.error(error.message);
    else {
      toast.success('Account created! Check your email or sign in.');
      navigate('/patient/login');
    }
  };

  return (
    <MMAuthShell
      title="Patient Registration"
      description="You'll receive a Patient ID (e.g. MM-P0001) after signup."
      portalLabel="Patient Portal"
      icon={Stethoscope}
    >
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
        <div>
          <Label className="text-[13px]">Assigned Doctor Email</Label>
          <Input
            type="email"
            required
            placeholder="dr.sarah@gmail.com"
            value={form.assignedDoctorEmail}
            onChange={(e) => setForm({ ...form, assignedDoctorEmail: e.target.value })}
            className="rounded-xl mt-1.5 border-[#e0e0e0]"
          />
          <p className="text-[11px] text-[#646464] mt-1.5">
            Enter your doctor's registered email. You'll be automatically linked to their care panel.
          </p>
        </div>
        <button type="submit" disabled={loading} className="mm-btn-primary w-full disabled:opacity-50">
          {loading ? 'Creating account...' : 'Create Patient Account'}
        </button>
        <p className="text-center text-[13px] text-[#646464]">
          Already registered? <Link to="/patient/login" className="mm-link">Sign in</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}
