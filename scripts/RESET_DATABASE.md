# Reset all users & data (fresh start)

Use this when you want a **completely new site** — every account and all patient/doctor/journal data removed, then **one** Super Admin account restored.

The database **schema stays**; only data is wiped.

## ⚠️ Warning

This is **permanent**. You cannot undo it. Export anything you need before running.

## Steps

1. Open [Supabase Dashboard](https://supabase.com/dashboard) → your project → **SQL Editor**.
2. If you see errors like `Could not find the table 'public.doctors'`, run **`scripts/setup-clinical-database.sql`** first.
3. Run **`scripts/apply-admin-approval-migration.sql`** (admin approval + Super Admin-only doctor approve).
4. Paste and run **`scripts/reset-all-users.sql`** → **Run**.
5. Paste and run **`scripts/seed-super-admin.sql`** → **Run**.
6. Confirm with verification queries:

```sql
SELECT count(*) AS auth_users FROM auth.users;
SELECT count(*) AS auth_identities FROM auth.identities;
SELECT count(*) AS profiles FROM public.profiles;
SELECT count(*) AS user_roles FROM public.user_roles;

SELECT u.email, ur.role
FROM auth.users u
JOIN public.user_roles ur ON ur.user_id = u.id;
```

Expected: **1** auth user, **1** identity, **1** profile, **1** role row — email `incognitoshimul@gmail.com`, role `super_admin`.

## Super Admin login

| Field | Value |
|-------|-------|
| URL | `/admin/login` |
| Email | `incognitoshimul@gmail.com` |
| Password | `12345678` |

Do **not** register this email again — it is seeded by SQL. Use **Sign In** only.

## After reset (adding other roles)

| Role | How to start again |
|------|--------------------|
| **Admin** | Register at `/admin/register` → **Super Admin approves** at `/admin/admins` |
| **Doctor** | Register at `/doctor/register` → Super Admin approves |
| **Patient** | Register at `/patient/register` with assigned doctor email |

Patient IDs restart at **MM-P0001**, doctor IDs at **MM-D001** after the first approval.

## Local app — clear cached auth

If you still see **"User already registered"** or stale login after reset:

1. **Sign out** in the app (or skip if login fails).
2. Clear site data for localhost:
   - Chrome: DevTools → Application → Storage → **Clear site data**
   - Or use a **private/incognito** window
3. Supabase stores sessions in `localStorage` keys like `sb-<project-ref>-auth-token`.
4. Restart the dev server:

```bash
npm run dev
```

Web: http://localhost:8080/

### Why "email already registered" persists

| Cause | What happened | Fix |
|-------|---------------|-----|
| **Auth row still exists** | `auth.users` or `auth.identities` was not fully deleted (partial reset, FK error, or only public tables truncated) | Re-run `reset-all-users.sql`; verify `auth.users` count is 0 before seeding |
| **Browser session cache** | Old JWT/session in localStorage makes the app think you are logged in, or sign-up hits GoTrue while a stale tab still holds state | Clear site data / incognito window |
| **Skipped seed step** | Reset succeeded but no account exists — sign-up should work; if it fails, auth rows likely remain | Check Dashboard → Authentication → Users |

GoTrue returns **"User already registered"** when the email exists in **`auth.users`** (checked at sign-up). It is **not** driven by `public.profiles` alone.

## Alternative: Dashboard Auth (if SQL seed login fails)

1. Run `reset-all-users.sql` only.
2. Supabase Dashboard → **Authentication** → **Users** → **Add user**
3. Email: `incognitoshimul@gmail.com`, Password: `12345678`, **Auto Confirm User**: on
4. Run **`scripts/ensure-super-admin.sql`** to set `super_admin` role

## Optional: Admin API reset (requires service role key)

If `SUPABASE_SERVICE_ROLE_KEY` is set in `.env`, you can delete users via the Auth Admin API instead of SQL:

```bash
# List users (requires service role key)
curl -s "$SUPABASE_URL/auth/v1/admin/users" \
  -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY"

# Delete by user id
curl -X DELETE "$SUPABASE_URL/auth/v1/admin/users/<USER_ID>" \
  -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" \
  -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY"
```

The SQL reset script is preferred — it clears sessions, identities, and all public data in one transaction.
