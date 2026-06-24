import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Stethoscope, Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MMAuthShell } from '@/components/design/MMAuthShell';
import { supabase } from '@/integrations/supabase/client';
import { validatePassword, MIN_PASSWORD_LENGTH } from '@/lib/passwordValidation';
import { registerUser, validateDoctorEmail } from '@/lib/registerUser';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export function PatientLoginPage() {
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
      const { error } = await supabase.auth.signInWithPassword(form);
      if (error) {
        toast.error(error.message);
        return;
      }
      await refreshRole();
      toast.success('Welcome back');
      navigate('/patient/dashboard');
    } finally {
      setLoading(false);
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
        <p className="text-center text-[13px] text-cu-slate">
          No account? <Link to="/patient/register" className="mm-link">Register as Patient</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}

export function PatientRegisterPage() {
  const navigate = useNavigate();
  const { refreshRole } = useAuth();
  const [loading, setLoading] = useState(false);
  const [doctorValidation, setDoctorValidation] = useState<{
    status?: 'approved' | 'pending' | 'not_found';
    message?: string;
    checking?: boolean;
  }>({});
  const [form, setForm] = useState({
    fullName: '', email: '', password: '', assignedDoctorEmail: '',
  });

  const handleDoctorEmailBlur = async () => {
    const email = form.assignedDoctorEmail.trim();
    if (!email) {
      setDoctorValidation({});
      return;
    }
    setDoctorValidation({ checking: true });
    try {
      const result = await validateDoctorEmail(email);
      if (result.valid || result.status === 'approved') {
        setDoctorValidation({ status: 'approved', message: 'Doctor verified — you can register with this email.' });
      } else if (result.status === 'pending') {
        setDoctorValidation({ status: 'pending', message: 'Doctor found but not yet approved. Wait for Super Admin approval first.' });
      } else {
        setDoctorValidation({ status: 'not_found', message: 'No doctor found with this email. Check the address or ask your doctor to register.' });
      }
    } catch {
      setDoctorValidation({ status: 'not_found', message: 'Could not validate doctor email.' });
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const passwordError = validatePassword(form.password);
    if (passwordError) {
      toast.error(passwordError);
      return;
    }
    if (doctorValidation.status === 'pending') {
      toast.error('Your doctor is not approved yet. Please wait for Super Admin approval.');
      return;
    }
    if (doctorValidation.status === 'not_found') {
      toast.error('Invalid doctor email. Enter your doctor\'s registered email.');
      return;
    }
    const doctorEmail = form.assignedDoctorEmail.trim();
    if (doctorEmail) {
      const validation = doctorValidation.status === 'approved'
        ? { valid: true, status: 'approved' as const }
        : await validateDoctorEmail(doctorEmail);
      if (!validation.valid && validation.status !== 'approved') {
        if (validation.status === 'pending') {
          toast.error('Your doctor is not approved yet. Please wait for Super Admin approval.');
        } else {
          toast.error('Invalid doctor email. Enter your doctor\'s registered email.');
        }
        return;
      }
    }
    setLoading(true);
    try {
      const result = await registerUser({
        email: form.email,
        password: form.password,
        role: 'patient',
        metadata: {
          full_name: form.fullName,
          role: 'patient',
          wellness_contact_email: form.assignedDoctorEmail.trim().toLowerCase(),
        },
      });
      const idMsg = result.patientId ? ` Your Patient ID: ${result.patientId}.` : '';
      toast.success(`Account created! Welcome.${idMsg}`);
      await refreshRole();
      navigate('/patient/dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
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
        <div>
          <Label className="text-[13px]">Assigned Doctor Email</Label>
          <Input
            type="email"
            required
            placeholder="dr.sarah@gmail.com"
            value={form.assignedDoctorEmail}
            onChange={(e) => {
              setForm({ ...form, assignedDoctorEmail: e.target.value });
              setDoctorValidation({});
            }}
            onBlur={() => void handleDoctorEmailBlur()}
            className="rounded-input mt-1.5 border-cu-cloud bg-cu-white"
          />
          {doctorValidation.checking && (
            <p className="text-[11px] text-cu-slate mt-1.5">Validating doctor email…</p>
          )}
          {doctorValidation.message && !doctorValidation.checking && (
            <p className={cn(
              'text-[11px] mt-1.5',
              doctorValidation.status === 'approved' ? 'text-emerald-600' : 'text-amber-700',
            )}>
              {doctorValidation.message}
            </p>
          )}
          <p className="text-[11px] text-cu-slate mt-1.5">
            Enter your doctor's registered email. You'll be automatically linked to their care panel.
          </p>
        </div>
        <button type="submit" disabled={loading} className="mm-btn-primary w-full disabled:opacity-50">
          {loading ? 'Creating account...' : 'Create Patient Account'}
        </button>
        <p className="text-center text-[13px] text-cu-slate">
          Already registered? <Link to="/patient/login" className="mm-link">Sign in</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}
