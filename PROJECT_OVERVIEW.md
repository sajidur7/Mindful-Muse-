# Mindful Muse — Project Overview

**Mindful Muse** is a clinical mental-health monitoring platform that connects **patients**, **doctors**, and **platform administrators** in a single web application. It is designed for professional outpatient monitoring and care coordination—not a university demo or a standalone journaling toy. Patients log structured daily data, complete clinician-assigned assessments, and journal with AI-assisted mood analysis; doctors review trends, intervene on risk signals, assign instruments, and message patients; Super Admins govern onboarding and platform health.

---

## 1. Project vision and purpose

Mindful Muse bridges the gap between consumer wellness apps and clinical oversight. The platform supports:

- **Continuous monitoring** through daily clinical check-ins, journals, and standardized assessments (PHQ-9, GAD-7, and others).
- **Proactive risk detection** via rule-based early warnings and crisis alerts triggered by journal AI analysis or check-in risk screening.
- **Doctor workflow tools** including patient dashboards, per-patient analytics, assessment assignment, AI-suggested instruments (with doctor approval), and secure messaging.
- **Governed onboarding** so only approved clinicians receive patients, and patients are linked to their doctor at registration.

The product goal is a deployable clinical monitoring surface: structured data collection, clinician visibility, audit-friendly flows, and AI augmentation where it adds value without replacing clinical judgment.

---

## 2. User roles and how they connect

### Roles

| Role | Purpose | Login |
|------|---------|-------|
| **Super Admin** | Approves doctors and platform admins, views all patients, monitors system health | `/admin/login` |
| **Doctor** | Monitors assigned patients, assigns assessments, handles alerts and messaging | `/doctor/login` |
| **Patient** | Daily check-ins, journaling, assessments, messaging with assigned doctor | `/patient/login` |

Platform **Admin** accounts (sub-admins) can also register at `/admin/register` and require Super Admin approval. Super Admin is a fixed privileged account seeded on database reset.

### Registration → approval → linking

```
Doctor registers  →  Super Admin approves  →  Doctor receives Doctor ID (e.g. MM-D001)
Patient registers with doctor's email  →  System validates approved doctor  →  Auto-linked via doctor_patient_relationship
```

**Doctor registration** collects full name, email, password, specializations (up to five), clinic name, and optional phone. **No license number is required** in the current registration UI.

**Patient registration** requires full name, email, password, and the **assigned doctor email** (wellness contact). Registration fails if no **approved** doctor matches that email. On success, the patient receives a Patient ID (e.g. MM-P1024) and is linked to the doctor automatically.

**Doctor approval:** New doctors land on `/doctor/pending` until Super Admin approves them at `/admin/doctors`. Suspended or rejected doctors cannot access the clinical portal.

---

## 3. Functional requirements and features by role

### Patient

| Area | Route | Description |
|------|-------|-------------|
| **Dashboard** | `/patient/dashboard` | Emotional health overview; wellness score card when data exists; mood/stress/anxiety/sleep trend charts with human-readable axis labels; check-in prompt if today’s check-in is missing; activity timeline |
| **Clinical Daily Check-In** | `/patient/check-in` | Seven-section form (risk screening is **conditional**, sections 1–6 always); **once per calendar day**; computes daily wellness score and may trigger early warnings |
| **Journal** | `/journal/new`, `/journal/:id` | Free-form entries with **OpenAI mood analysis** (mood, intensity, risk level, recommendations, personalized quote) |
| **History** | `/history` | Past journal entries |
| **Saved Quotes** | `/patient/quotes` | Quotes saved from journal AI analysis |
| **Analytics** | `/patient/analytics` | Personal trends and insights |
| **Assessments** | `/patient/assessments`, `/patient/assessments/:id` | Rich cards showing assigner, due date, purpose, priority, doctor message; completed results with **severity** and score |
| **Doctor Messages** | `/patient/messages` | Two-way secure chat with assigned doctor |
| **Random Chat** | `/random-chat` | Anonymous peer matching for supportive conversation (patient-only) |
| **Wellness AI Chat** | `/patient/ai-chat` | OpenAI-powered wellness companion chat |
| **Profile** | `/patient/profile` | Patient ID, emergency contacts, assigned doctor display |

**Check-in sections:** (1) Emotional State, (2) Anxiety & Stress, (3) Sleep, (4) Energy & Motivation, (5) Social Wellbeing, (6) Daily Reflection, (7) **Risk Screening**—shown only when recent check-in patterns indicate elevated concern (low mood, high stress, poor sleep, etc.).

### Doctor

| Area | Route | Description |
|------|-------|-------------|
| **Dashboard** | `/doctor/dashboard` | Patient counts, active patients, crisis and early-warning counts; **mood distribution and activity charts via Express API** (service-role aggregation, not client-side RLS); recent crisis alerts |
| **Patient list** | `/doctor/patients` | All assigned patients with engagement and assessment status |
| **Patient detail** | `/doctor/patients/:patientId` | Check-in summary card, PHQ-9 trend chart, mood analytics, wellness score, **Refresh Score**, AI weekly summary, printable **AI Report**, tags, timeline |
| **Per-patient messaging** | `/doctor/patients/:patientId/messages` | Full-page two-way chat |
| **Assessments** | `/doctor/assessments` | Tabbed hub: **Library** (standard templates), **Assign** (patient, template, priority, due date, message), **AI Recommended** (approve / reject / defer), **Reviews** (pending doctor review), **Custom Builder**, **Analytics** (completion rate, pending, overdue, average PHQ-9) |
| **Assessment review** | `/doctor/assessments/:assessmentId` | Review completed assessment with AI summary and doctor notes |
| **AI Recommendations** | `/doctor/recommendations` | Dedicated page for pending AI-suggested assessments |
| **Crisis Alerts** | `/doctor/alerts` | High/critical journal- or check-in-driven alerts; acknowledge and resolve |
| **Early Warnings** | `/doctor/early-warnings` | Proactive rule-based warnings; **Scan all patients** to re-evaluate; acknowledge / resolve |
| **Settings** | `/doctor/settings` | Clinic and profile preferences |

### Super Admin

| Area | Route | Description |
|------|-------|-------------|
| **Dashboard** | `/admin/dashboard` | Approved/pending doctors and admins, total patients, doctor → patient hierarchy tree |
| **Doctor management** | `/admin/doctors` | Approve, reject, suspend doctors; assign Doctor IDs |
| **Admin management** | `/admin/admins` | Approve pending platform admin registrations |
| **All Patients** | `/admin/patients` | Cross-doctor patient list |
| **System Health** | `/admin/health` | API, database, OpenAI, and email connectivity checks |

**Crisis alerts are not exposed in the Super Admin UI.** Risk response is a doctor-facing workflow. Legacy admin alert routes exist in older layout files but are not wired into the active `SuperAdminLayout` navigation.

---

## 4. Key clinical flows

### Check-in → wellness score → early warnings

1. Patient completes the daily clinical check-in (sections 1–6, plus section 7 if triggered).
2. Server computes a **daily wellness score** (0–100), risk level, and human-readable labels; persists to `mood_entries` and refreshes `patient_wellness_scores`.
3. Concerning patterns create or update **early_warnings** for the assigned doctor (e.g. sustained low mood, PHQ-9 increase, inactivity).
4. Doctors can manually **Refresh Score** on a patient profile or run a bulk **Scan** on the Early Warnings page.

### Journal high risk → crisis alert

1. Patient submits a journal entry; Express `/functions/v1/analyze-mood` calls **OpenAI** with structured tool output including `risk_level`.
2. If risk is **high** or **critical**, the system creates a `crisis_alerts` row tied to the patient and assigned doctor.
3. Email notification is attempted via **Resend** (or SMTP fallback); the alert appears on the doctor’s Crisis Alerts dashboard.

### Assessment complete → severity, trends, early warnings, AI summary, doctor review

1. Doctor assigns an assessment (or approves an AI recommendation, which auto-assigns).
2. Patient completes the instrument at `/patient/assessments/:id`.
3. Server scores the assessment, sets **severity** (e.g. minimal / mild / moderate / severe for PHQ-9), stores **AI summary** text, updates patient wellness components, and re-runs early-warning rules (e.g. concerning PHQ-9 delta).
4. Assessment enters **pending doctor review** until the clinician opens the review page and adds notes.

### AI recommendations → doctor approval → assign assessment

1. The **recommendation engine** (rule-based, using check-ins, journals, assessments, and wellness data) proposes instruments in `ai_recommendations` with status `pending_approval`.
2. Doctor **approves**, **rejects**, or **defers** on the Assessments or AI Recommendations pages.
3. Approval creates an assigned assessment for the patient with the recommended type and reason preserved.

---

## 5. Technology stack

Derived from `package.json` and runtime configuration:

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, TypeScript, Vite 5, React Router 6 |
| **UI** | Tailwind CSS 3, Radix UI / shadcn-style components, Recharts, Framer Motion, Lucide icons |
| **State / data** | TanStack React Query, React Hook Form, Zod |
| **Backend API** | Node.js, Express 4, `tsx` (dev watch) |
| **Database & auth** | Supabase (PostgreSQL, Auth, RLS) |
| **AI** | OpenAI API (`openai` SDK, default model `gpt-4o-mini`) |
| **Email** | Resend (HTTP API) with **Nodemailer** SMTP fallback |
| **Testing** | Vitest, Testing Library |
| **Tooling** | ESLint 9, TypeScript 5.8, Concurrently (runs API + Vite together) |

---

## 6. Architecture

```
┌─────────────────┐     /local-api/*      ┌──────────────────────┐
│  React SPA      │ ──────────────────────► │  Express (port 3002) │
│  Vite :8090     │     JWT in headers      │  Service-role client │
└────────┬────────┘                         └──────────┬───────────┘
         │                                             │
         │  Supabase Auth (anon key)                   │  Supabase Admin
         ▼                                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Supabase (PostgreSQL)                        │
│  RLS for direct client reads · privileged writes via Express    │
└─────────────────────────────────────────────────────────────────┘
```

- **Development:** `npm run dev` starts **both** the Vite client (port **8090**) and the Express API (port **3002**). Vite proxies `/local-api` → `http://127.0.0.1:3002`.
- **Client → API:** Most clinical operations (check-ins, assessments, doctor analytics, registration, AI endpoints) go through Express with the user’s Supabase JWT validated server-side, then executed with the **service role** where RLS would block cross-patient reads.
- **Client → Supabase:** Authentication and some direct queries (e.g. admin dashboard counts) use the anon key and RLS.
- **Migrations:** SQL files under `supabase/migrations/`; applied via npm scripts or Supabase SQL editor.

### Key npm scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Start API + web client |
| `npm run build` | Production frontend build |
| `npm run test` | Run Vitest suite |
| `npm run reset:database` | Wipe app data and auth users; re-seed Super Admin |
| `npm run seed:admin` | Seed Super Admin only |
| `npm run apply:pending-migrations` | Apply outstanding SQL migrations |
| `npm run apply:clinical-checkin` | Clinical daily check-in schema |
| `npm run apply:early-warnings` | Early warnings table |
| `npm run apply:clinical-v2-tables` | Wellness scores, summaries, tags, clinics |
| `npm run apply:assessment-upgrade` | Assessment templates, custom builder, AI workflow |
| `npm run apply:doctor-messages` | Doctor–patient messaging table |
| `npm run setup:supabase` | Bootstrap new Supabase project |
| `npm run fresh:start` | Full fresh setup helper |

---

## 7. AI usage

### OpenAI (generative)

| Feature | Endpoint / module | Role |
|---------|-------------------|------|
| Journal mood analysis | `POST /functions/v1/analyze-mood` | Mood, risk, recommendations, quote |
| Wellness chat | `POST /functions/v1/wellness-chat` | Patient AI companion |
| Weekly reflection | `POST /functions/v1/generate-reflection` | Structured reflection content |
| Mood quiz | `POST /functions/v1/generate-quiz` | Interactive quiz generation |
| Patient report narrative | `clinicalPlatform` report handler | Doctor-facing progress narrative |
| Assessment AI summary | `assessmentSummary` | Post-completion clinical summary |
| Check-in insights | `clinicalCheckIn` (optional) | Short interpretive text when OpenAI is configured |

All generative paths require `OPENAI_API_KEY`. The default model is configurable via `OPENAI_MODEL` (falls back to `gpt-4o-mini`).

### Rule-based (deterministic)

| Feature | Module | Role |
|---------|--------|------|
| Wellness score | `wellnessScore.ts` | Composite 0–100 from check-ins, journals, assessments, sleep, engagement |
| Early warnings | `earlyWarnings.ts` | Threshold rules on mood streaks, PHQ-9 changes, inactivity, check-in risk |
| AI recommendations | `recommendationEngine.ts` | Suggests assessment types from clinical signals (doctor must approve) |
| Check-in risk section | `shouldShowRiskSection()` | Decides whether section 7 is shown |
| Crisis escalation | `flagCrisisIfNeeded()` | Creates alerts from check-in self-harm / hopelessness signals |

When OpenAI is unavailable, core clinical flows still work; AI-enhanced text is skipped or degraded gracefully.

---

## 8. Database entities (high level)

| Domain | Tables |
|--------|--------|
| **Identity** | `profiles`, `user_roles` (roles: `patient`, `doctor`, `admin`, `super_admin`) |
| **Clinical actors** | `patients`, `doctors`, `doctor_patient_relationships`, `clinics`, `clinic_admins` |
| **Daily monitoring** | `mood_entries` (clinical check-in payload, wellness score, risk level) |
| **Journaling** | `journal_entries`, `mood_analyses` |
| **Assessments** | `assessment_templates`, `assessments`, `assessment_questions`, `assessment_answers`, `doctor_custom_templates` |
| **AI workflow** | `ai_recommendations` |
| **Risk** | `crisis_alerts`, `early_warnings` |
| **Messaging** | `doctor_patient_messages` |
| **Wellness analytics** | `patient_wellness_scores`, `patient_weekly_summaries`, `therapy_goals`, `patient_tags`, `patient_consents` |
| **Clinical notes** | `clinical_notes` (doctor-private) |
| **Other** | `appointments`, `patient_medications`, `random_chat_*`, audit-related tables |

Row Level Security is enabled on sensitive tables; Express bypasses RLS with the service role for authorized cross-entity clinical queries.

---

## 9. Getting started

### Prerequisites

- Node.js 18+
- A Supabase project with migrations applied
- `.env` configured (see `.env.example`)

### Run locally

```bash
npm install
npm run dev
```

| Service | URL |
|---------|-----|
| **Web app** | http://localhost:8090/ |
| **API health** | http://localhost:8090/local-api/health |
| **API direct** | http://localhost:3002/health |

A healthy API responds with:

```json
{"ok":true,"openai":true,"resend":true,"supabase":true}
```

(Boolean flags reflect whether each integration’s env vars are set.)

### Super Admin after database reset

```bash
npm run reset:database
```

This wipes application data and re-creates the Super Admin account:

- **Email:** `incognitoshimul@gmail.com`
- **Password:** `12345678`

Sign in at `/admin/login`, then approve doctor registrations before patients can link to those doctors.

### Typical onboarding order

1. Super Admin logs in.
2. Doctor registers at `/doctor/register` → Super Admin approves at `/admin/doctors`.
3. Patient registers at `/patient/register` with the doctor’s email.
4. Patient completes daily check-in; doctor reviews dashboard and patient detail.

---

## 10. Out of scope and future work

The following are **not** part of the current production scope:

- Native iOS/Android or desktop clients (web SPA only).
- Video telehealth or real-time therapy sessions.
- Full EHR/HL7/FHIR integration or insurance billing.
- Automated medication prescribing or e-prescribing networks.
- Patient-facing crisis alerts or emergency dispatch (crisis workflow is doctor-mediated).
- Super Admin crisis alert inbox (by design).
- Multi-tenant clinic billing and subscription enforcement (clinic tables exist but are lightly used).
- Offline-first PWA with encrypted local store.
- Regulatory certification packages (HIPAA BAA, CE marking, etc.)—architecture supports audit trails but compliance is an deployment concern.

**Near-term enhancements** implied by schema and partial UI: appointment scheduling, medication adherence logging, expanded clinic admin roles, and deeper analytics exports for research or reporting.

---

*This document reflects the codebase as of the clinical platform v2 upgrade. Update it when migrations, routes, or role policies change.*
