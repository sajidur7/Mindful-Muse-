import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity, BarChart3, Shield, Stethoscope, Users, Brain,
  FileText, AlertTriangle, ClipboardCheck, Building2, Lock, LineChart,
} from 'lucide-react';
import { MMGlobalNav, MMLandingFooter, MMUtilityCard, MMCheckItem } from '@/components/design/MMLandingChrome';
import { SelineDashboardPreview } from '@/components/design/SelineDashboardPreview';
import { LandingPhoto, landingImages } from '@/components/design/LandingImagery';

const steps = [
  { n: '1', title: 'Patient registers under a doctor', desc: 'Enter assigned doctor email — automatic relationship created.' },
  { n: '2', title: 'Daily mood & journals', desc: 'Structured check-ins and emotional journaling in under a minute.' },
  { n: '3', title: 'AI analyzes trends', desc: 'Sentiment, risk scores, and emotional decline detection.' },
  { n: '4', title: 'Doctor monitors progress', desc: 'Clinical dashboard with timelines, notes, and assessments.' },
  { n: '5', title: 'Crisis alerts when needed', desc: 'High-risk entries notify the assigned doctor immediately.' },
];

export default function Landing() {
  return (
    <div className="nexus-body min-h-screen cu-canvas">
      <MMGlobalNav />

      <section className="cu-hero relative overflow-hidden">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: 'ease' }}
          className="nexus-section relative z-10 !py-16 lg:!py-24"
        >
          <div className="nexus-section-wide px-6 grid lg:grid-cols-2 gap-12 lg:gap-16 items-start">
            <div>
              <span className="seline-tag mb-5">Healthcare Platform</span>
              <h1 className="nexus-hero mb-5">
                Mental health monitoring that is{' '}
                <span className="seline-highlight">simple & actionable</span>
              </h1>
              <p className="text-[18px] leading-[1.56] max-w-xl mb-8 text-cu-charcoal tracking-[-0.09px]">
                Track emotional well-being, monitor patient progress, identify risks early,
                and improve outcomes between therapy sessions.
              </p>
              <div className="flex flex-wrap gap-3 items-center mb-6">
                <Link to="/patient/register" className="nexus-btn-primary">Get Started</Link>
                <Link to="/doctor/register" className="nexus-btn-secondary">Register as Doctor</Link>
              </div>
              <p className="text-[12px] text-cu-charcoal max-w-md">
                For educational and monitoring purposes. Does not provide medical diagnosis.
              </p>
            </div>

            <div>
              <SelineDashboardPreview>
                <div className="flex items-center gap-2 mb-6 border-b border-cu-cloud pb-4">
                  {['Dashboard', 'Patients', 'Alerts', 'Reports'].map((tab, i) => (
                    <span
                      key={tab}
                      className={`text-[14px] font-medium px-3 py-1 ${i === 0 ? 'text-cu-ink border-b-2 border-cu-brand -mb-[17px] pb-4' : 'text-cu-charcoal'}`}
                    >
                      {tab}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
                  {[
                    { label: 'Active Patients', value: '2,400+', trend: '+12%' },
                    { label: 'Daily Check-ins', value: '18k', trend: '+8%' },
                    { label: 'Alerts Resolved', value: '98%', trend: '+2%' },
                  ].map((stat) => (
                    <div key={stat.label} className="p-3 rounded-input bg-cu-canvas">
                      <p className="seline-stat-label">{stat.label}</p>
                      <p className="seline-stat-value mt-1">{stat.value}</p>
                      <p className="text-[12px] font-medium text-cu-brand mt-1">{stat.trend}</p>
                    </div>
                  ))}
                </div>
                <div className="flex items-end gap-1 h-16 mb-4">
                  {[40, 65, 45, 80, 55, 90, 70, 85, 60, 95, 75, 88].map((h, i) => (
                    <div
                      key={i}
                      className={`seline-bar flex-1 ${i % 3 === 0 ? 'seline-bar-muted' : ''}`}
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-3 pt-4 border-t border-cu-cloud">
                  <Brain className="h-5 w-5 text-cu-brand" strokeWidth={1.75} />
                  <div>
                    <p className="text-[14px] font-medium text-cu-ink">AI Clinical Insights</p>
                    <p className="text-[13px] text-cu-charcoal">Sentiment analysis & risk scoring</p>
                  </div>
                </div>
              </SelineDashboardPreview>
            </div>
          </div>
        </motion.div>
      </section>

      <section className="nexus-section !py-16 lg:!py-24">
        <div className="nexus-section-wide px-6 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <LandingPhoto
            src={landingImages.heroWellness}
            alt="Patient reflecting during a calm morning wellness check-in"
            aspect="portrait"
            className="order-2 lg:order-1 max-w-md mx-auto lg:mx-0 w-full"
          />
          <div className="order-1 lg:order-2">
            <span className="seline-tag mb-4 inline-block">Built for real people</span>
            <h2 className="cu-heading text-[32px] lg:text-[40px] mb-5">
              Care that feels <span className="seline-highlight">human</span>, not clinical
            </h2>
            <p className="text-[16px] text-cu-charcoal leading-[1.54] mb-6 max-w-lg">
              Mindful Muse sits quietly in daily life — a minute for mood, a moment to journal,
              and a clear line to the clinician who already knows your story.
            </p>
            <ul className="space-y-3 list-none p-0 m-0 mb-8">
              {[
                'Warm, approachable check-ins patients actually complete',
                'Thoughtful design that reduces stigma around mental health tools',
                'Real visibility for clinicians between appointments',
              ].map((item) => (
                <MMCheckItem key={item}>{item}</MMCheckItem>
              ))}
            </ul>
            <Link to="/patient/register" className="nexus-btn-primary">Start your journey</Link>
          </div>
        </div>
      </section>

      <section className="nexus-section !py-12">
        <div className="nexus-section-wide px-6 text-center">
          <p className="text-[16px] font-medium text-cu-ink mb-6">Trusted by clinics and mental health professionals</p>
          <div className="flex flex-wrap justify-center items-center gap-8 text-cu-charcoal text-[14px]">
            {['CareFirst', 'MindWell', 'Serenity Health', 'Northside Clinic', 'Harmony MD'].map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="nexus-tile-parchment nexus-section">
        <div className="nexus-section-wide px-6 mb-20 lg:mb-28">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-5 order-2 lg:order-1">
              <span className="seline-tag mb-4 inline-block">In the room</span>
              <h2 className="cu-heading text-[32px] lg:text-[40px] mb-5 tracking-[-0.02em]">
                Better conversations, backed by <span className="seline-highlight">better data</span>
              </h2>
              <p className="text-[16px] text-cu-charcoal leading-[1.54] mb-8 max-w-md">
                When patients track mood and journals throughout the week, therapists walk into
                sessions with context — not guesswork. That is continuous care, not just appointments.
              </p>
              <div className="grid grid-cols-2 gap-3 max-w-sm">
                {[
                  { value: '87%', label: 'Patients report clearer sessions' },
                  { value: '4×', label: 'More between-visit touchpoints' },
                ].map(({ value, label }) => (
                  <div
                    key={label}
                    className="rounded-card border border-cu-cloud bg-cu-white px-4 py-3"
                  >
                    <p className="seline-stat-value text-[24px]">{value}</p>
                    <p className="text-[12px] text-cu-charcoal leading-[1.4] mt-1">{label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 order-1 lg:order-2 relative">
              <div
                className="absolute inset-0 rounded-card bg-cu-brand/10 translate-x-3 translate-y-3 lg:translate-x-4 lg:translate-y-4"
                aria-hidden
              />
              <div className="relative">
                <LandingPhoto
                  src={landingImages.careSession}
                  alt="Therapist and patient in a supportive care conversation"
                  aspect="video"
                  className="w-full shadow-seline-preview"
                />
                <blockquote className="absolute bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-[280px] rounded-card border border-cu-cloud bg-cu-white/95 backdrop-blur-sm px-4 py-3 shadow-seline-preview">
                  <p className="text-[13px] text-cu-ink leading-[1.5] m-0 font-medium">
                    &ldquo;I finally walk in knowing what happened between visits.&rdquo;
                  </p>
                  <footer className="text-[11px] text-cu-charcoal mt-2 not-italic">
                    — Clinical therapist, Mindful Muse partner clinic
                  </footer>
                </blockquote>
              </div>
            </div>
          </div>
        </div>

        <div className="nexus-section-wide px-6 border-t border-cu-cloud pt-16 lg:pt-20">
          <div className="text-center mb-12 max-w-2xl mx-auto">
            <span className="seline-tag mb-4 inline-block">Process</span>
            <h2 className="cu-heading">How It Works</h2>
            <p className="text-cu-charcoal mt-4 text-[16px] leading-[1.54]">
              Continuous emotional monitoring from registration to crisis intervention.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {steps.map(({ n, title, desc }) => (
              <div key={n} className="nexus-utility-card text-left">
                <span className="text-[12px] font-medium text-cu-brand mb-3 block">Step {n}</span>
                <h3 className="font-sans text-[16px] font-medium text-cu-ink mb-2">{title}</h3>
                <p className="text-[14px] text-cu-charcoal leading-[1.5] m-0">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="nexus-section">
        <div className="nexus-section-wide px-6">
          <div className="text-center mb-12 max-w-2xl mx-auto">
            <span className="seline-tag mb-4 inline-block">Capabilities</span>
            <h2 className="cu-heading">Platform Features</h2>
            <p className="text-cu-charcoal mt-4 text-[16px]">Professional tools for patients, doctors, and clinics.</p>
          </div>

          <p className="font-sans text-[20px] font-medium mb-5 text-cu-ink tracking-[-0.01em]">Patient Features</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
            <MMUtilityCard icon={Activity} title="Daily Mood Check-In" description="Mood, stress, anxiety, energy, sleep — under one minute." />
            <MMUtilityCard icon={FileText} title="Emotional Journals" description="Write, upload images, receive AI analysis and recommendations." />
            <MMUtilityCard icon={LineChart} title="Personal Analytics" description="Mood, stress, anxiety, and sleep trend charts." />
          </div>

          <p className="font-sans text-[20px] font-medium mb-5 text-cu-ink tracking-[-0.01em]">Doctor Features</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
            <MMUtilityCard icon={Stethoscope} title="Clinical Dashboard" description="Monitor all assigned patients from one workspace." />
            <MMUtilityCard icon={Users} title="Patient Management" description="Search, filter, timeline, and export reports." />
            <MMUtilityCard icon={ClipboardCheck} title="Clinical Notes" description="Progress, therapy, and follow-up notes per patient." />
          </div>

          <p className="font-sans text-[20px] font-medium mb-5 text-cu-ink tracking-[-0.01em]">AI & Monitoring</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <MMUtilityCard icon={Brain} title="AI Emotional Analysis" description="Mood category, sentiment, intensity, risk level, and trends." />
            <MMUtilityCard icon={BarChart3} title="Assessment Engine" description="PHQ-9, GAD-7, burnout, stress — AI-recommended or doctor-assigned." />
            <MMUtilityCard icon={AlertTriangle} title="Crisis Alerts" description="High/critical risk triggers email + dashboard notification to assigned doctor." />
          </div>
        </div>
      </section>

      <section className="nexus-tile-parchment nexus-section">
        <div className="nexus-section-wide px-6 grid lg:grid-cols-3 gap-4 items-stretch" id="patients">
          <div className="cu-feature-card text-left flex flex-col h-full">
            <Users className="h-6 w-6 text-cu-brand mb-4" strokeWidth={1.75} />
            <h3 className="font-display text-[24px] font-medium mb-3 text-cu-ink tracking-[-0.02em]">For Patients</h3>
            <p className="text-[16px] text-cu-charcoal mb-6 leading-[1.54] flex-1">
              Track your emotional well-being and share progress with your mental health professional.
            </p>
            <Link to="/patient/register" className="nexus-btn-primary mt-auto">Create Patient Account</Link>
          </div>
          <div className="cu-feature-card text-left flex flex-col h-full" id="doctors">
            <Stethoscope className="h-6 w-6 text-cu-brand mb-4" strokeWidth={1.75} />
            <h3 className="font-display text-[24px] font-medium mb-3 text-cu-ink tracking-[-0.02em]">For Doctors</h3>
            <p className="text-[16px] text-cu-charcoal mb-6 leading-[1.54] flex-1">
              Monitor patient emotional health, assessments, and crisis alerts through one centralized dashboard.
            </p>
            <Link to="/doctor/register" className="nexus-btn-primary mt-auto">Register as Doctor</Link>
          </div>
          <div className="nexus-utility-card text-left flex flex-col h-full">
            <Building2 className="h-6 w-6 text-cu-brand mb-4" strokeWidth={1.75} />
            <h3 className="font-display text-[24px] font-medium mb-3 text-cu-ink tracking-[-0.02em]">For Clinics</h3>
            <p className="text-[16px] text-cu-charcoal mb-6 leading-[1.54] flex-1">
              Scale continuous monitoring across your practice with role-based access and audit trails.
            </p>
            <Link to="/admin/login" className="nexus-btn-tertiary mt-auto">Admin Portal</Link>
          </div>
        </div>
      </section>

      <section className="nexus-section">
        <div className="nexus-section-wide px-6 grid lg:grid-cols-3 gap-12">
          {[
            { title: 'Benefits for Patients', items: ['Daily structure for emotional awareness', 'Clear progress visualization', 'Direct connection to care provider', 'Private, secure journaling'] },
            { title: 'Benefits for Doctors', items: ['Between-session visibility', 'Early risk identification', 'Structured assessments', 'Professional patient reports'] },
            { title: 'Benefits for Clinics', items: ['Platform-wide oversight', 'Doctor approval workflow', 'Crisis alert monitoring', 'Scalable patient management'] },
          ].map(({ title, items }) => (
            <div key={title}>
              <h3 className="font-sans text-[20px] font-medium text-cu-ink mb-4 tracking-[-0.01em]">{title}</h3>
              <ul className="space-y-3 list-none p-0 m-0">
                {items.map((item) => (
                  <MMCheckItem key={item}>{item}</MMCheckItem>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section id="security" className="nexus-tile-parchment nexus-section">
        <div className="nexus-section-inner text-center px-6">
          <span className="seline-tag mb-4 inline-block">Security</span>
          <h2 className="cu-heading mb-4">Security & Privacy</h2>
          <p className="text-[16px] text-cu-charcoal max-w-2xl mx-auto mb-10 leading-[1.54]">
            Secure authentication, encrypted storage, role-based access control, and row-level security.
            HIPAA-inspired design approach with doctors only seeing assigned patients.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left">
            {['Secure Authentication', 'Encrypted Storage', 'Role-Based Access', 'Row Level Security'].map((item) => (
              <div key={item} className="nexus-utility-card flex items-center gap-3">
                <Shield className="h-5 w-5 text-cu-brand shrink-0" strokeWidth={1.75} />
                <span className="text-[14px] font-medium text-cu-ink">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="cu-cta-brand nexus-section text-center mx-6 max-w-[1152px] lg:mx-auto">
        <h2 className="font-display text-[28px] lg:text-[40px] font-medium mb-4 text-cu-ink tracking-[-0.67px]">
          Bridge the gap between therapy sessions
        </h2>
        <p className="text-[16px] text-cu-charcoal mb-8 max-w-xl mx-auto leading-[1.54]">
          Continuous emotional monitoring, AI-assisted insights, and crisis alert monitoring for modern mental healthcare.
        </p>
        <div className="flex flex-wrap justify-center gap-3 items-center">
          <Link to="/patient/login" className="nexus-btn-primary">Patient Login</Link>
          <Link to="/doctor/login" className="nexus-btn-secondary">Doctor Login</Link>
        </div>
      </section>

      <MMLandingFooter />
    </div>
  );
}
