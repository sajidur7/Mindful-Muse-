import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Stethoscope, Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MMAuthShell } from '@/components/design/MMAuthShell';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export function DoctorLoginPage() {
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

    const { data: doc } = await supabase.from('doctors').select('status').eq('user_id', data.user.id).maybeSingle();
    if (doc?.status === 'suspended') {
      await supabase.auth.signOut();
      toast.error('Your account has been suspended.');
      return;
    }
    if (doc?.status !== 'approved') {
      navigate('/doctor/pending');
      return;
    }
    toast.success('Welcome back, Doctor');
    navigate('/doctor/dashboard');
  };

  return (
    <MMAuthShell title="Doctor Login" description="Access your clinical dashboard and patient monitoring tools." portalLabel="Clinical Portal" icon={Stethoscope}>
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
          New doctor? <Link to="/doctor/register" className="mm-link">Register here</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}

export function DoctorRegisterPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    fullName: '', email: '', password: '', specialization: '',
    clinicName: '', phone: '',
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
          role: 'doctor',
          specialization: form.specialization,
          specialty: form.specialization,
          clinic_name: form.clinicName,
          phone: form.phone,
        },
      },
    });
    setLoading(false);
    if (error) toast.error(error.message);
    else {
      toast.success('Registration submitted! Await Super Admin approval.');
      navigate('/doctor/pending');
    }
  };

  const fields = [
    { key: 'fullName', label: 'Full Name', type: 'text' },
    { key: 'email', label: 'Email Address', type: 'email' },
    { key: 'password', label: 'Password', type: 'password' },
    { key: 'phone', label: 'Phone Number', type: 'tel' },
    { key: 'specialization', label: 'Specialization', type: 'text' },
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
              minLength={type === 'password' ? 8 : undefined}
              value={(form as any)[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              className="rounded-xl mt-1.5 border-[#e0e0e0]"
            />
          </div>
        ))}
        <button type="submit" disabled={loading} className="mm-btn-primary w-full disabled:opacity-50 mt-2">
          {loading ? 'Submitting...' : 'Submit Registration'}
        </button>
        <p className="text-center text-[13px] text-[#646464]">
          Already registered? <Link to="/doctor/login" className="mm-link">Sign in</Link>
        </p>
      </form>
    </MMAuthShell>
  );
}

export function DoctorPendingPage() {
  return (
    <MMAuthShell title="Awaiting Approval" description="Your registration is pending Super Admin review." portalLabel="Clinical Portal" icon={Stethoscope}>
      <div className="text-center space-y-5 py-2">
        <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mx-auto">
          <Stethoscope className="h-8 w-8 text-amber-600" />
        </div>
        <p className="text-[14px] text-[#646464] leading-relaxed">
          Once approved, you'll receive your <strong>Doctor ID</strong> (e.g. MM-D001) and <strong>Doctor Code</strong> (e.g. DOC-48391).
        </p>
        <Link to="/" className="mm-btn-secondary inline-flex">Back to Home</Link>
      </div>
    </MMAuthShell>
  );
}
