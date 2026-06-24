# Mindful Muse — Clinical Database Setup

If you see **"Could not find the table 'public.doctors' in the schema cache"**, the clinical migrations were never applied to your Supabase project. Run the consolidated setup script below.

## Prerequisites

- Access to your [Supabase Dashboard](https://supabase.com/dashboard)
- The project linked to your Mindful Muse app (check `.env` for `VITE_SUPABASE_URL`)

## Step 1: Open SQL Editor

1. Go to **Supabase Dashboard** → select your project
2. In the left sidebar, click **SQL Editor**
3. Click **New query**

## Step 2: Run the setup script

1. Open `scripts/setup-clinical-database.sql` from this repository
2. Copy the **entire file** contents
3. Paste into the SQL Editor
4. Click **Run** (or press `Cmd+Enter` / `Ctrl+Enter`)
5. Wait for completion — you should see **"Success. No rows returned"** (or similar)

The script is idempotent: safe on a fresh database or one that already has wellness tables but is missing clinical tables.

## Step 3: Verify tables exist

Run these queries one at a time in the SQL Editor:

```sql
-- Core clinical tables
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('doctors', 'patients', 'mood_entries', 'crisis_alerts', 'appointments')
ORDER BY table_name;
```

Expected: 5 rows (`appointments`, `crisis_alerts`, `doctors`, `mood_entries`, `patients`).

```sql
-- doctors table structure (includes status, doctor_id columns)
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'doctors'
ORDER BY ordinal_position;
```

```sql
-- anxiety_level on mood_entries
SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'mood_entries'
  AND column_name = 'anxiety_level';
```

Expected: 1 row.

```sql
-- Super admin role
SELECT u.email, ur.role
FROM auth.users u
JOIN public.user_roles ur ON ur.user_id = u.id
WHERE lower(u.email) = 'incognitoshimul@gmail.com';
```

Expected: `role = super_admin`.

```sql
-- Smoke test: query doctors (same check the app uses)
SELECT id, user_id, status FROM public.doctors LIMIT 5;
```

Expected: succeeds with zero or more rows (no error).

## Step 4: Refresh the app

1. Hard-refresh the Mindful Muse app (`Cmd+Shift+R` / `Ctrl+Shift+R`)
2. Go to **Admin → System Health**
3. **Database (Supabase)** should show a green check

If it still fails, wait 30–60 seconds for Supabase to refresh its schema cache, then refresh again.

## What the script does

| Section | Purpose |
| --- | --- |
| Wellness bootstrap | `app_role` enum, `profiles`, `user_roles`, `journal_entries`, `streaks`, `has_role()` |
| Clinical tables | `doctors`, `patients`, assessments, mood entries, crisis alerts, appointments, etc. |
| Role structure | `doctor_id`, `doctor_code`, `status`, `approve_doctor()`, signup handler |
| Anxiety level | `anxiety_level` column on `mood_entries` |
| RLS policies | Row-level security for clinical data |
| Backfill | Creates patient/doctor rows for existing `auth.users` |
| Super admin | Sets `super_admin` for `incognitoshimul@gmail.com` |

## Troubleshooting

| Error | Fix |
| --- | --- |
| `type "app_role" already exists` | Safe to ignore — script handles this |
| `relation already exists` | Safe — `IF NOT EXISTS` skips duplicates |
| `permission denied for schema auth` | Run as **postgres** role (default in SQL Editor) |
| Still "schema cache" error after run | Wait 1 min, or Dashboard → **Settings → API** → note project ref and retry |

## Alternative: Supabase CLI

If you use the Supabase CLI locally:

```bash
supabase db push
```

This applies all files in `supabase/migrations/` in order. The consolidated script above is equivalent for clinical migrations when CLI access is unavailable.
