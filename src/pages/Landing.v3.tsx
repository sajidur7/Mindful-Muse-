import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity, BarChart3, Shield, Stethoscope, Users, ClipboardCheck,
  AlertTriangle, FileText, ArrowRight, CheckCircle2, Lock, UserCog,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const features = [
  { icon: Activity, title: 'Daily Mood Monitoring', desc: 'Patients submit mood, energy, stress, and sleep in under one minute.' },
  { icon: BarChart3, title: 'Clinical Analytics', desc: 'Doctors track emotional trends and assessment history between sessions.' },
  { icon: AlertTriangle, title: 'Crisis Alert System', desc: 'High-risk journals trigger immediate alerts to the assigned doctor.' },
  { icon: FileText, title: 'Clinical Assessments', desc: 'PHQ-9, GAD-7, and custom forms assigned by care providers.' },
  { icon: ClipboardCheck, title: 'AI Journal Analysis', desc: 'Sentiment scoring, risk classification, and trend detection.' },
  { icon: Shield, title: 'Secure & Private', desc: 'Row-level security, role-based access, encrypted storage.' },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl gradient-primary flex items-center justify-center">
              <Stethoscope className="h-5 w-5 text-white" />
            </div>
            <span className="font-display font-bold">Mindful Muse</span>
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="ghost" asChild size="sm" className="rounded-xl hidden md:inline-flex">
              <Link to="/admin/login">Admin</Link>
            </Button>
            <Button variant="outline" asChild size="sm" className="rounded-xl">
              <Link to="/doctor/login">Doctor</Link>
            </Button>
            <Button asChild size="sm" className="gradient-primary border-0 rounded-xl">
              <Link to="/patient/login">Patient</Link>
            </Button>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-primary/10" />
        <div className="max-w-6xl mx-auto px-4 py-20 lg:py-28 relative">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-6">
              <Stethoscope className="h-3.5 w-3.5" /> Mental Health Monitoring Platform
            </div>
            <h1 className="text-4xl lg:text-5xl font-display font-bold leading-tight">
              Continuous patient well-being monitoring for mental health professionals
            </h1>
            <p className="text-lg text-muted-foreground mt-4 leading-relaxed">
              Mindful Muse helps psychiatrists, therapists, and counselors monitor patient emotional health
              between therapy sessions through AI-powered mood tracking, assessments, and crisis alert monitoring.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Three role CTAs */}
      <section className="py-12 border-y bg-muted/20">
        <div className="max-w-6xl mx-auto px-4 grid md:grid-cols-3 gap-6">
          <Card className="rounded-2xl border-primary/20">
            <CardContent className="p-6 flex flex-col h-full">
              <Users className="h-8 w-8 text-primary mb-4" />
              <h2 className="font-display font-bold text-xl mb-2">For Patients</h2>
              <p className="text-sm text-muted-foreground flex-1 mb-6">
                Track your emotional well-being and share progress with your mental health professional.
              </p>
              <div className="flex flex-col gap-2">
                <Button asChild className="gradient-primary border-0 rounded-xl">
                  <Link to="/patient/login">Patient Login <ArrowRight className="ml-2 h-4 w-4" /></Link>
                </Button>
                <Button asChild variant="outline" className="rounded-xl">
                  <Link to="/patient/register">Create Patient Account</Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-primary/20">
            <CardContent className="p-6 flex flex-col h-full">
              <Stethoscope className="h-8 w-8 text-primary mb-4" />
              <h2 className="font-display font-bold text-xl mb-2">For Doctors</h2>
              <p className="text-sm text-muted-foreground flex-1 mb-6">
                Monitor patient emotional health, assessments, and crisis alerts through one centralized dashboard.
              </p>
              <div className="flex flex-col gap-2">
                <Button asChild className="gradient-primary border-0 rounded-xl">
                  <Link to="/doctor/login">Doctor Login <ArrowRight className="ml-2 h-4 w-4" /></Link>
                </Button>
                <Button asChild variant="outline" className="rounded-xl">
                  <Link to="/doctor/register">Register as Doctor</Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-primary/20">
            <CardContent className="p-6 flex flex-col h-full">
              <UserCog className="h-8 w-8 text-primary mb-4" />
              <h2 className="font-display font-bold text-xl mb-2">For Administrators</h2>
              <p className="text-sm text-muted-foreground flex-1 mb-6">
                Manage doctors, approve registrations, monitor platform statistics and system health.
              </p>
              <div className="flex flex-col gap-2">
                <Button asChild className="gradient-primary border-0 rounded-xl">
                  <Link to="/admin/login">Admin Login <ArrowRight className="ml-2 h-4 w-4" /></Link>
                </Button>
                <Button asChild variant="outline" className="rounded-xl">
                  <Link to="/admin/register">Register as Admin</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="py-20 bg-muted/30">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-display font-bold text-center mb-12">How It Works</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { step: '1', title: 'Patient registers', desc: 'Enters doctor email — auto-linked to their care provider.' },
              { step: '2', title: 'Doctor approved', desc: 'Super Admin approves doctor — receives Doctor ID & Code.' },
              { step: '3', title: 'Daily monitoring', desc: 'Patients check in; AI analyzes journals for risk.' },
              { step: '4', title: 'Clinical action', desc: 'Doctors receive alerts, assign assessments, add notes.' },
            ].map(({ step, title, desc }) => (
              <div key={step} className="text-center">
                <div className="w-12 h-12 rounded-2xl gradient-primary text-white font-display font-bold flex items-center justify-center mx-auto mb-4">{step}</div>
                <h3 className="font-semibold mb-1">{title}</h3>
                <p className="text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-display font-bold text-center mb-12">Platform Features</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map(({ icon: Icon, title, desc }) => (
              <Card key={title} className="rounded-2xl border-0 shadow-sm">
                <CardContent className="p-6">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="font-display font-semibold mb-2">{title}</h3>
                  <p className="text-sm text-muted-foreground">{desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 bg-muted/30">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <Lock className="h-12 w-12 text-primary mx-auto mb-4" />
          <h2 className="text-2xl font-display font-bold mb-3">Security & Privacy</h2>
          <p className="text-muted-foreground">
            Doctors only see patients linked to their account. Clinical notes are private.
            Crisis alerts route exclusively to assigned doctors. Super Admin oversees platform integrity.
          </p>
        </div>
      </section>

      <footer className="py-8 border-t text-center text-xs text-muted-foreground">
        Mindful Muse · Mental Health Monitoring Platform · For clinical use under professional supervision
      </footer>
    </div>
  );
}
