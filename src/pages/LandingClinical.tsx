import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity, BarChart3, Shield, Stethoscope, Users, ClipboardCheck,
  AlertTriangle, FileText, ArrowRight, CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const features = [
  { icon: Activity, title: 'Daily Mood Monitoring', desc: 'Patients submit mood, energy, stress, and sleep in under one minute.' },
  { icon: BarChart3, title: 'Clinical Analytics', desc: 'Track emotional trends, anxiety patterns, and assessment history over time.' },
  { icon: AlertTriangle, title: 'Crisis Alert System', desc: 'High-risk journal entries trigger immediate alerts to assigned doctors.' },
  { icon: FileText, title: 'Clinical Assessments', desc: 'PHQ-9, GAD-7, and custom assessments assigned by care providers.' },
  { icon: ClipboardCheck, title: 'AI Journal Analysis', desc: 'Automated sentiment scoring, risk classification, and trend detection.' },
  { icon: Shield, title: 'Secure & Private', desc: 'Row-level security, role-based access, and encrypted data storage.' },
];

const steps = [
  { step: '1', title: 'Patient registers', desc: 'Receives a unique Patient ID to share with their doctor.' },
  { step: '2', title: 'Doctor links patient', desc: 'Search by Patient ID and begin monitoring.' },
  { step: '3', title: 'Daily monitoring', desc: 'Patients check in; AI analyzes journals for risk indicators.' },
  { step: '4', title: 'Clinical action', desc: 'Doctors review trends, assign assessments, and respond to alerts.' },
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
            <span className="font-sans font-semibold">Mindful Muse</span>
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="ghost" asChild className="rounded-xl hidden sm:inline-flex">
              <Link to="/auth?role=doctor">Doctor Portal</Link>
            </Button>
            <Button asChild className="gradient-primary border-0 rounded-xl">
              <Link to="/auth?role=patient">Patient Login</Link>
            </Button>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-primary/10" />
        <div className="max-w-6xl mx-auto px-4 py-20 lg:py-28 relative">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-6">
              <Stethoscope className="h-3.5 w-3.5" /> Mental Health Monitoring Platform
            </div>
            <h1 className="text-4xl lg:text-5xl font-sans font-semibold leading-tight">
              Professional mental health monitoring for patients & clinicians
            </h1>
            <p className="text-lg text-muted-foreground mt-4 leading-relaxed">
              Mindful Muse connects patients and mental health professionals through daily mood tracking,
              AI-powered journal analysis, clinical assessments, and real-time crisis alerts.
            </p>
            <div className="flex flex-wrap gap-3 mt-8">
              <Button asChild size="lg" className="gradient-primary border-0 rounded-xl">
                <Link to="/auth?role=patient">I'm a Patient <ArrowRight className="ml-2 h-4 w-4" /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-xl">
                <Link to="/auth?role=doctor">I'm a Clinician</Link>
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="py-20 bg-muted/30">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-sans font-semibold text-center mb-12">Platform Features</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map(({ icon: Icon, title, desc }, i) => (
              <motion.div key={title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <Card className="rounded-2xl h-full border-0 shadow-sm">
                  <CardContent className="p-6">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <h3 className="font-sans font-semibold mb-2">{title}</h3>
                    <p className="text-sm text-muted-foreground">{desc}</p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-sans font-semibold text-center mb-12">How It Works</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map(({ step, title, desc }) => (
              <div key={step} className="text-center">
                <div className="w-12 h-12 rounded-2xl gradient-primary text-white font-sans font-semibold text-lg flex items-center justify-center mx-auto mb-4">{step}</div>
                <h3 className="font-semibold mb-1">{title}</h3>
                <p className="text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 bg-muted/30">
        <div className="max-w-6xl mx-auto px-4 grid lg:grid-cols-2 gap-12">
          <div>
            <div className="flex items-center gap-2 mb-4"><Users className="h-5 w-5 text-primary" /><h2 className="text-2xl font-sans font-semibold">For Patients</h2></div>
            <ul className="space-y-3">
              {['Daily check-ins in under 1 minute', 'Personal emotional analytics dashboard', 'Secure journal with AI analysis', 'Complete doctor-assigned assessments', 'Engagement and visit insights'].map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <div className="flex items-center gap-2 mb-4"><Stethoscope className="h-5 w-5 text-primary" /><h2 className="text-2xl font-sans font-semibold">For Clinicians</h2></div>
            <ul className="space-y-3">
              {['Monitor all linked patients from one dashboard', 'Receive crisis alerts via email & dashboard', 'Assign PHQ-9, GAD-7, and custom assessments', 'Private clinical notes per patient', 'Full patient timeline and trend analytics'].map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <Shield className="h-12 w-12 text-primary mx-auto mb-4" />
          <h2 className="text-2xl font-sans font-semibold mb-3">Security & Privacy</h2>
          <p className="text-muted-foreground">All data is protected with Supabase Row Level Security, role-based access control, and encrypted storage. Clinical notes are visible only to the authoring doctor.</p>
        </div>
      </section>

      <section className="py-16 border-t">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <h2 className="text-2xl font-sans font-semibold mb-4">Ready to get started?</h2>
          <div className="flex justify-center gap-3 flex-wrap">
            <Button asChild size="lg" className="gradient-primary border-0 rounded-xl"><Link to="/auth?role=patient">Register as Patient</Link></Button>
            <Button asChild size="lg" variant="outline" className="rounded-xl"><Link to="/auth?role=doctor">Register as Clinician</Link></Button>
          </div>
        </div>
      </section>
    </div>
  );
}
