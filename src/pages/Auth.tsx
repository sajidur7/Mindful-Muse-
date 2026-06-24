import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Stethoscope, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export default function Auth() {
  const [searchParams] = useSearchParams();
  const defaultRole = searchParams.get('role') === 'doctor' ? 'doctor' : 'patient';
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [role, setRole] = useState<'patient' | 'doctor'>(defaultRole);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    email: '',
    password: '',
    fullName: '',
    clinicName: '',
    specialty: '',
  });
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: form.email,
      password: form.password,
    });
    setLoading(false);
    if (error) toast.error(error.message);
    else {
      toast.success('Welcome back');
      navigate(role === 'doctor' ? '/doctor/dashboard' : '/patient/dashboard');
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        data: {
          full_name: form.fullName,
          role,
          clinic_name: form.clinicName,
          specialty: form.specialty,
        },
      },
    });
    setLoading(false);
    if (error) toast.error(error.message);
    else {
      toast.success('Account created! You can now sign in.');
      setMode('login');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-primary/5 via-background to-primary/10">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center">
              <Stethoscope className="h-5 w-5 text-white" />
            </div>
            <span className="font-sans font-semibold text-lg">Mindful Muse</span>
          </Link>
          <p className="text-sm text-muted-foreground mt-2">Mental Health Monitoring Platform</p>
        </div>

        <Card className="rounded-2xl shadow-lg">
          <CardHeader>
            <div className="flex gap-2 mb-2">
              <Button
                type="button"
                size="sm"
                variant={role === 'patient' ? 'default' : 'outline'}
                className="rounded-xl flex-1"
                onClick={() => setRole('patient')}
              >
                Patient
              </Button>
              <Button
                type="button"
                size="sm"
                variant={role === 'doctor' ? 'default' : 'outline'}
                className="rounded-xl flex-1"
                onClick={() => setRole('doctor')}
              >
                Clinician
              </Button>
            </div>
            <CardTitle className="font-sans font-semibold">
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </CardTitle>
            <CardDescription>
              {role === 'doctor'
                ? 'Access your clinical dashboard and patient monitoring tools.'
                : 'Track your emotional health and connect with your care provider.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={mode} onValueChange={(v) => setMode(v as 'login' | 'signup')}>
              <TabsList className="grid w-full grid-cols-2 rounded-xl mb-4">
                <TabsTrigger value="login" className="rounded-lg">Login</TabsTrigger>
                <TabsTrigger value="signup" className="rounded-lg">Register</TabsTrigger>
              </TabsList>

              <TabsContent value="login">
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <Label>Email</Label>
                    <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-xl mt-1" />
                  </div>
                  <div>
                    <Label>Password</Label>
                    <div className="relative mt-1">
                      <Input type={showPassword ? 'text' : 'password'} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="rounded-xl pr-10" />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" disabled={loading} className="w-full gradient-primary border-0 rounded-xl">
                    {loading ? 'Signing in...' : 'Sign In'}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup">
                <form onSubmit={handleSignup} className="space-y-4">
                  <div>
                    <Label>Full Name</Label>
                    <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="rounded-xl mt-1" />
                  </div>
                  {role === 'doctor' && (
                    <>
                      <div>
                        <Label>Clinic Name</Label>
                        <Input value={form.clinicName} onChange={(e) => setForm({ ...form, clinicName: e.target.value })} className="rounded-xl mt-1" placeholder="Private Practice" />
                      </div>
                      <div>
                        <Label>Specialty</Label>
                        <Input value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} className="rounded-xl mt-1" placeholder="Psychiatrist, Therapist..." />
                      </div>
                    </>
                  )}
                  <div>
                    <Label>Email</Label>
                    <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-xl mt-1" />
                  </div>
                  <div>
                    <Label>Password</Label>
                    <Input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="rounded-xl mt-1" />
                  </div>
                  <Button type="submit" disabled={loading} className="w-full gradient-primary border-0 rounded-xl">
                    {loading ? 'Creating account...' : 'Create Account'}
                  </Button>
                  {role === 'patient' && (
                    <p className="text-xs text-muted-foreground text-center">
                      You'll receive a unique Patient ID after registration to share with your doctor.
                    </p>
                  )}
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
