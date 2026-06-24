import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Stethoscope, Eye, EyeOff, CheckCircle } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MMAuthShell } from '@/components/design/MMAuthShell';
import { supabase } from '@/integrations/supabase/client';
import { validatePassword, MIN_PASSWORD_LENGTH } from '@/lib/passwordValidation';
import { registerUser } from '@/lib/registerUser';
import { isDoctorApprovedStatus, resolveDoctorApprovalStatus } from '@/lib/doctorAuth';
import { useAuth } from '@/hooks/useAuth';
import { DOCTOR_SPECIALIZATIONS } from '@/lib/clinicalConstants';
import { toast } from 'sonner';

export function DoctorLoginPage() {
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
      const { data, error } = await supabase.auth.signInWithPassword({
        email: form.email.trim(),
        password: form.password,
      });
      if (error) {
        toast.error(error.message);
        return;
      }

      const accessToken = data.session?.access_token;
      const { status } = await resolveDoctorApprovalStatus({
        userId: data.user.id,
        accessToken,
      });
      await refreshRole(accessToken);

      if (status === 'suspended') {
        await supabase.auth.signOut();
        toast.error('Your account has been suspended.');
        return;
      }
      if (!isDoctorApprovedStatus(status)) {
        toast.info('Your account is still awaiting Super Admin approval.');
        navigate('/doctor/pending');
        return;
      }

      toast.success('Welcome back, Doctor');
      navigate('/doctor/dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <MMAuthShell title="Doctor Login" description="Access your clinical dashboard and patient monitoring tools." portalLabel="Clinical Portal" icon={Stethoscope}>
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
          New doctor? <Link to="/doctor/register" className="mm-link">Register here</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}

export function DoctorRegisterPage() {
  const navigate = useNavigate();
  const { refreshRole } = useAuth();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    fullName: '', email: '', password: '',
    specializations: [] as string[],
    clinicName: '', phone: '',
  });

  const toggleSpec = (spec: string) => {
    setForm((prev) => {
      const has = prev.specializations.includes(spec);
      if (has) return { ...prev, specializations: prev.specializations.filter((s) => s !== spec) };
      if (prev.specializations.length >= 5) {
        toast.error('Maximum 5 specializations');
        return prev;
      }
      return { ...prev, specializations: [...prev.specializations, spec] };
    });
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const passwordError = validatePassword(form.password);
    if (passwordError) {
      toast.error(passwordError);
      return;
    }
    if (form.specializations.length === 0) {
      toast.error('Select at least one specialization');
      return;
    }
    setLoading(true);
    try {
      await registerUser({
        email: form.email.trim(),
        password: form.password,
        role: 'doctor',
        metadata: {
          full_name: form.fullName,
          role: 'doctor',
          specialization: form.specializations[0],
          specializations: JSON.stringify(form.specializations),
          clinic_name: form.clinicName,
          phone: form.phone,
        },
      });
      const { data: sessionData } = await supabase.auth.getSession();
      await refreshRole(sessionData.session?.access_token);
      toast.success('Registration submitted! Await Super Admin approval.');
      navigate('/doctor/pending');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const fields = [
    { key: 'fullName', label: 'Full Name', type: 'text' },
    { key: 'email', label: 'Email Address', type: 'email' },
    { key: 'password', label: 'Password', type: 'password' },
    { key: 'phone', label: 'Phone Number', type: 'tel' },
    { key: 'clinicName', label: 'Clinic Name', type: 'text' },
  ] as const;

  return (
    <MMAuthShell title="Doctor Registration" description="Your account requires Super Admin approval before access." portalLabel="Clinical Portal" icon={Stethoscope}>
      <form onSubmit={handleSignup} className="space-y-4">
        {fields.map(({ key, label, type }) => (
          <div key={key}>
            <Label className="text-[13px]">{label}</Label>
            <Input
              type={type}
              required={key !== 'phone'}
              minLength={MIN_PASSWORD_LENGTH}
              value={(form as any)[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              className="rounded-input mt-1.5 border-cu-cloud bg-cu-white"
            />
          </div>
        ))}
        <div>
          <Label className="text-[13px]">Specializations (select up to 5)</Label>
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-3 rounded-card border border-cu-cloud bg-cu-white">
            {DOCTOR_SPECIALIZATIONS.map((spec) => (
              <label key={spec} className="flex items-center gap-2 text-[13px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.specializations.includes(spec)}
                  onChange={() => toggleSpec(spec)}
                  className="rounded border-cu-cloud text-cu-brand"
                />
                {spec}
              </label>
            ))}
          </div>
        </div>
        <button type="submit" disabled={loading} className="mm-btn-primary w-full disabled:opacity-50 mt-2">
          {loading ? 'Submitting...' : 'Submit Registration'}
        </button>
        <p className="text-center text-[13px] text-cu-slate">
          Already registered? <Link to="/doctor/login" className="mm-link">Sign in</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}

export function DoctorPendingPage() {
  const navigate = useNavigate();
  const { user, refreshRole, session } = useAuth();
  const [doctorId, setDoctorId] = useState<string | null>(null);
  const [doctorCode, setDoctorCode] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    const syncApproval = async () => {
      try {
        const { status, doctor } = await resolveDoctorApprovalStatus({
          userId: user.id,
          accessToken: session?.access_token,
        });
        if (cancelled) return;

        if (isDoctorApprovedStatus(status)) {
          setApproved(true);
          setDoctorId(doctor?.doctor_id ?? null);
          setDoctorCode(doctor?.doctor_code ?? null);
          await refreshRole(session?.access_token);
          navigate('/doctor/dashboard', { replace: true });
        }
      } catch {
        // keep polling
      }
    };

    void syncApproval();
    const interval = setInterval(() => {
      void syncApproval();
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [user, session?.access_token, refreshRole, navigate]);

  if (approved) {
    return (
      <MMAuthShell title="You're Approved!" description="Your clinical portal is ready." portalLabel="Clinical Portal" icon={Stethoscope}>
        <div className="text-center space-y-5 py-2">
          <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mx-auto">
            <CheckCircle className="h-8 w-8 text-emerald-600" />
          </div>
          {doctorId && (
            <p className="text-[14px] text-cu-slate">
              Doctor ID: <strong>{doctorId}</strong>
              {doctorCode ? <> · Code: <strong>{doctorCode}</strong></> : null}
            </p>
          )}
          <button type="button" onClick={() => navigate('/doctor/dashboard')} className="mm-btn-primary w-full">
            Open Doctor Dashboard
          </button>
          <Link to="/doctor/login" className="mm-link text-[13px]">Sign in on another device</Link>
        </div>
      </MMAuthShell>
    );
  }

  return (
    <MMAuthShell title="Awaiting Approval" description="Your registration is pending Super Admin review." portalLabel="Clinical Portal" icon={Stethoscope}>
      <div className="text-center space-y-5 py-2">
        <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mx-auto">
          <Stethoscope className="h-8 w-8 text-amber-600" />
        </div>
        <p className="text-[14px] text-cu-slate leading-relaxed">
          Once approved, you&apos;ll receive your <strong>Doctor ID</strong> and <strong>Doctor Code</strong>, then access the full clinical dashboard.
        </p>
        <Link to="/doctor/login" className="mm-btn-primary inline-flex w-full justify-center">Sign In to Check Status</Link>
        <Link to="/" className="mm-btn-secondary inline-flex w-full justify-center">Back to Home</Link>
      </div>
    </MMAuthShell>
  );
}
