# Mindful Muse — Final Role Structure

## Roles

| Role | Login URL | Register URL | Notes |
|------|-----------|--------------|-------|
| **Super Admin** | `/admin/login` | — (login only) | `incognitoshimul@gmail.com` |
| **Admin** | `/admin/login` | `/admin/register` | Platform admin, cannot override super admin email |
| **Doctor** | `/doctor/login` | `/doctor/register` | Requires Super Admin approval |
| **Patient** | `/patient/login` | `/patient/register` | Auto-linked to doctor via wellness contact email |

## Super Admin (`incognitoshimul@gmail.com`)

- Approve / suspend doctors
- View all doctors with patient hierarchy
- View all patients and crisis alerts
- Platform statistics and system health

**Hierarchy view:**
```
Doctor A (MM-D001)
 ├── Patient 1 (MM-P1024)
 └── Patient 2 (MM-P1025)
Doctor B (MM-D002)
 └── Patient 3 (MM-P1026)
```

## Doctor

**Registration fields:** Full Name, Email, Password, Specialization, License Number, Clinic Name, Phone

**After approval:**
- Doctor ID: `MM-D001`
- Doctor Code: `DOC-48391`

**Patient auto-link:** When patient registers with Wellness Contact Email = doctor's email, system creates `doctor_patient_relationship` automatically.

## Patient

**Registration fields:** Full Name, Email, Password, Doctor Email (Wellness Contact)

**After registration:**
- Patient ID: `MM-P1024`
- Assigned to doctor if email matches registered doctor

## Crisis Alert Flow

```
Patient Journal → AI Analysis → High/Critical Risk
  → assigned_doctor_id retrieved
  → crisis_alerts row created
  → SMTP email to doctor
  → Doctor dashboard alert
```

## Deploy

```bash
bash scripts/deploy-role-structure.sh
```

## Fresh start (delete all users)

Run in **Supabase → SQL Editor** (in order):

1. `scripts/setup-clinical-database.sql` — if schema missing
2. `scripts/apply-admin-approval-migration.sql` — admin approval + Super Admin-only doctor approve
3. `scripts/reset-all-users.sql` — wipes all app data + every auth account
4. `scripts/seed-super-admin.sql` — creates only `incognitoshimul@gmail.com` / `12345678`

Then sign in at `/admin/login`. Clear browser site data or use incognito.

See `scripts/RESET_DATABASE.md` for verification queries.

## Approval rules

| Role | Needs Super Admin approval? |
|------|----------------------------|
| Super Admin | No — seeded only (`incognitoshimul@gmail.com`) |
| Admin | **Yes** — `/admin/admins` |
| Doctor | **Yes** — `/admin/doctors` |
| Patient | No — registers and logs in immediately |

## Database Migrations (run in order)

1. `supabase/migrations/20260614000000_clinical_platform.sql`
2. `supabase/migrations/20260614000001_clinical_signup_fix.sql`
3. `supabase/migrations/20260615000000_role_structure.sql`
4. `scripts/ensure-super-admin.sql`

## Wire Journal → Crisis Alert

**Done** in `src/pages/NewJournal.tsx` — after AI analysis, high/critical risk triggers:

1. Links journal to `patients` record
2. `createClinicalCrisisAlert()` → `crisis_alerts` + email to assigned doctor
3. `checkAiAssessmentRecommendations()` for mood trend follow-ups

Server route: `POST /functions/v1/send-clinical-alert` (local API on port 3001)
