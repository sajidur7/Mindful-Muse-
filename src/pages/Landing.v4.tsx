import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity, BarChart3, Shield, Stethoscope, Users, Brain,
  FileText, AlertTriangle, ClipboardCheck, Building2, Lock, LineChart,
} from 'lucide-react';
import { MMGlobalNav, MMSubNav, MMLandingFooter, MMUtilityCard } from '@/components/design/MMLandingChrome';

const steps = [
  { n: '1', title: 'Patient registers under a doctor', desc: 'Enter assigned doctor email — automatic relationship created.' },
  { n: '2', title: 'Daily mood & journals', desc: 'Structured check-ins and emotional journaling in under a minute.' },
  { n: '3', title: 'AI analyzes trends', desc: 'Sentiment, risk scores, and emotional decline detection.' },
  { n: '4', title: 'Doctor monitors progress', desc: 'Clinical dashboard with timelines, notes, and assessments.' },
  { n: '5', title: 'Crisis alerts when needed', desc: 'High-risk entries notify the assigned doctor immediately.' },
];

export default function Landing() {
  return (
    <div className="mm-body min-h-screen bg-white">
      <MMGlobalNav />
      <MMSubNav />

      {/* Hero */}
      <section className="mm-tile-light mm-section text-center">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          className="mm-section-inner"
        >
          <p className="text-[14px] font-semibold text-[var(--st-ink)] mb-4 tracking-wide uppercase">
            Mindful Muse 2.0
          </p>
          <h1 className="mm-display mm-hero mb-6 max-w-3xl mx-auto">
            AI-Powered Mental Health Monitoring Platform
          </h1>
          <p className="mm-lead max-w-2xl mx-auto mb-10">
            Track emotional well-being, monitor patient progress, identify risks early,
            and improve mental healthcare outcomes between therapy sessions.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link to="/patient/register" className="mm-btn-primary">Get Started</Link>
            <Link to="/doctor/register" className="mm-btn-secondary">Register as Doctor</Link>
          </div>
          <p className="text-[12px] text-[#7a7a7a] mt-8 max-w-xl mx-auto">
            For educational and monitoring purposes. Does not provide medical diagnosis.
          </p>
        </motion.div>
      </section>

      {/* How it works — dark tile */}
      <section className="mm-tile-dark mm-section">
        <div className="mm-section-wide px-6">
          <h2 className="mm-display text-[40px] text-center mb-4 text-white">How It Works</h2>
          <p className="text-center text-[#cccccc] mb-16 max-w-xl mx-auto text-[17px]">
            Continuous emotional monitoring from registration to crisis intervention.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-8">
            {steps.map(({ n, title, desc }) => (
              <div key={n} className="text-center">
                <div className="w-12 h-12 rounded-full border border-white/20 flex items-center justify-center mx-auto mb-4 text-[#2997ff] font-semibold">
                  {n}
                </div>
                <h3 className="mm-display text-[17px] text-white mb-2">{title}</h3>
                <p className="text-[14px] text-[#cccccc] leading-relaxed m-0">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mm-tile-parchment mm-section">
        <div className="mm-section-wide px-6">
          <h2 className="mm-display text-[40px] text-center mb-4">Platform Features</h2>
          <p className="text-center text-[#646464] mb-16 text-[17px]">Professional tools for patients, doctors, and clinics.</p>

          <p className="mm-display text-[21px] mb-6">Patient Features</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-16">
            <MMUtilityCard icon={Activity} title="Daily Mood Check-In" description="Mood, stress, anxiety, energy, sleep — under one minute." />
            <MMUtilityCard icon={FileText} title="Emotional Journals" description="Write, upload images, receive AI analysis and recommendations." />
            <MMUtilityCard icon={LineChart} title="Personal Analytics" description="Mood, stress, anxiety, and sleep trend charts." />
          </div>

          <p className="mm-display text-[21px] mb-6">Doctor Features</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-16">
            <MMUtilityCard icon={Stethoscope} title="Clinical Dashboard" description="Monitor all assigned patients from one workspace." />
            <MMUtilityCard icon={Users} title="Patient Management" description="Search, filter, timeline, and export reports." />
            <MMUtilityCard icon={ClipboardCheck} title="Clinical Notes" description="Progress, therapy, and follow-up notes per patient." />
          </div>

          <p className="mm-display text-[21px] mb-6">AI & Monitoring</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <MMUtilityCard icon={Brain} title="AI Emotional Analysis" description="Mood category, sentiment, intensity, risk level, and trends." />
            <MMUtilityCard icon={BarChart3} title="Assessment Engine" description="PHQ-9, GAD-7, burnout, stress — AI-recommended or doctor-assigned." />
            <MMUtilityCard icon={AlertTriangle} title="Crisis Alerts" description="High/critical risk triggers email + dashboard notification to assigned doctor." />
          </div>
        </div>
      </section>

      {/* Role CTAs — light tile */}
      <section className="mm-tile-light mm-section">
        <div className="mm-section-wide px-6 grid lg:grid-cols-3 gap-6" id="patients">
          <div className="mm-utility-card text-center lg:text-left">
            <Users className="h-8 w-8 text-[var(--st-ink)] mx-auto lg:mx-0 mb-4" />
            <h3 className="mm-display text-[28px] mb-3">For Patients</h3>
            <p className="text-[17px] text-[#646464] mb-6">
              Track your emotional well-being and share progress with your mental health professional.
            </p>
            <Link to="/patient/register" className="mm-btn-primary">Create Patient Account</Link>
          </div>
          <div className="mm-utility-card text-center lg:text-left" id="doctors">
            <Stethoscope className="h-8 w-8 text-[var(--st-ink)] mx-auto lg:mx-0 mb-4" />
            <h3 className="mm-display text-[28px] mb-3">For Doctors</h3>
            <p className="text-[17px] text-[#646464] mb-6">
              Monitor patient emotional health, assessments, and crisis alerts through one centralized dashboard.
            </p>
            <Link to="/doctor/register" className="mm-btn-primary">Register as Doctor</Link>
          </div>
          <div className="mm-utility-card text-center lg:text-left">
            <Building2 className="h-8 w-8 text-[var(--st-ink)] mx-auto lg:mx-0 mb-4" />
            <h3 className="mm-display text-[28px] mb-3">For Clinics</h3>
            <p className="text-[17px] text-[#646464] mb-6">
              Scale continuous monitoring across your practice with role-based access and audit trails.
            </p>
            <Link to="/admin/login" className="mm-btn-secondary">Admin Portal</Link>
          </div>
        </div>
      </section>

      {/* Benefits — dark tile */}
      <section className="mm-tile-dark mm-section">
        <div className="mm-section-wide px-6 grid lg:grid-cols-3 gap-12">
          {[
            { title: 'Benefits for Patients', items: ['Daily structure for emotional awareness', 'Clear progress visualization', 'Direct connection to care provider', 'Private, secure journaling'] },
            { title: 'Benefits for Doctors', items: ['Between-session visibility', 'Early risk identification', 'Structured assessments', 'Professional patient reports'] },
            { title: 'Benefits for Clinics', items: ['Platform-wide oversight', 'Doctor approval workflow', 'Crisis alert monitoring', 'Scalable patient management'] },
          ].map(({ title, items }) => (
            <div key={title}>
              <h3 className="mm-display text-[21px] text-white mb-4">{title}</h3>
              <ul className="space-y-3 list-none p-0 m-0">
                {items.map((item) => (
                  <li key={item} className="text-[17px] text-[#cccccc] flex gap-2">
                    <span className="text-[#2997ff]">→</span> {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Security */}
      <section id="security" className="mm-tile-parchment mm-section">
        <div className="mm-section-inner text-center px-6">
          <Lock className="h-12 w-12 text-[var(--st-ink)] mx-auto mb-6" />
          <h2 className="mm-display text-[40px] mb-4">Security & Privacy</h2>
          <p className="text-[17px] text-[#646464] max-w-2xl mx-auto mb-10">
            Secure authentication, encrypted storage, role-based access control, and row-level security.
            HIPAA-inspired design approach with doctors only seeing assigned patients.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left">
            {['Secure Authentication', 'Encrypted Storage', 'Role-Based Access', 'Row Level Security'].map((item) => (
              <div key={item} className="mm-utility-card flex items-center gap-3">
                <Shield className="h-5 w-5 text-[var(--st-ink)] shrink-0" />
                <span className="text-[14px] font-semibold">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mm-tile-light mm-section text-center border-t border-[#f0f0f0]">
        <h2 className="mm-display text-[34px] mb-4">Bridge the gap between therapy sessions</h2>
        <p className="mm-lead mb-8 max-w-xl mx-auto">
          Continuous emotional monitoring, AI-assisted insights, and crisis alert monitoring for modern mental healthcare.
        </p>
        <div className="flex flex-wrap justify-center gap-4">
          <Link to="/patient/login" className="mm-btn-primary">Patient Login</Link>
          <Link to="/doctor/login" className="mm-btn-secondary">Doctor Login</Link>
          <Link to="/admin/login" className="mm-btn-secondary">Admin Login</Link>
        </div>
      </section>

      <MMLandingFooter />
    </div>
  );
}
