# Fresh start with a new Supabase project

Use this after creating a **brand-new** Supabase project (or wiping an old one).

## 1. Create Supabase project

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) → **New project**.
2. Wait until the project is **Active** (database ready).
3. Open **Project Settings → API** and copy:
   - **Project URL**
   - **anon** `public` key
   - **service_role** `secret` key (shown once — store in `.env` only)

## 2. Configure `.env`

Copy `.env.example` if needed, then set (same URL/anon in both frontend and backend vars):

| Variable | Value |
|----------|--------|
| `VITE_SUPABASE_URL` | Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | anon key |
| `VITE_SUPABASE_PROJECT_ID` | ref from URL (e.g. `abcdxyz` from `https://abcdxyz.supabase.co`) |
| `SUPABASE_URL` | same as `VITE_SUPABASE_URL` |
| `SUPABASE_ANON_KEY` | same as anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key |

Keep `VITE_API_URL=/local-api` and `PORT=3002` for local dev.

## 3. Run database SQL (once)

1. Dashboard → **SQL Editor** → **New query**.
2. Open `scripts/FRESH_SUPABASE_SETUP.sql` in this repo, paste **the entire file**, click **Run**.
3. Confirm no errors (schema + RPCs + admin approval triggers).

## 4. Seed Super Admin (terminal)

```bash
cd /Users/shimul/Documents/Final/mindful-muse-main
npm run setup:supabase
```

This checks `.env`, verifies tables exist, runs `seed:admin` and `verify:admin`.

Expected: `LOGIN OK` and setup complete message.

| Field | Value |
|-------|-------|
| Email | `incognitoshimul@gmail.com` |
| Password | `12345678` (8 characters) |

## 5. Run the app

```bash
npm run dev
```

| Service | URL |
|---------|-----|
| Web | http://localhost:8090/ |
| Admin login | http://localhost:8090/admin/login |
| API health (via proxy) | http://localhost:8090/local-api/health |

Use an **incognito** window for first admin login after setup.

## Optional: local Supabase (Docker)

If you prefer local DB instead of cloud:

```bash
npx supabase start
npx supabase status -o env   # copy URL + keys into .env
# then run FRESH_SUPABASE_SETUP.sql against local Studio SQL editor
npm run setup:supabase
```

Requires Docker Desktop running.

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `Missing URL or anon key` | Fill `.env` from dashboard API settings |
| `SUPABASE_SERVICE_ROLE_KEY is empty` | Add service_role key to `.env` |
| `Database schema not ready` | Run `FRESH_SUPABASE_SETUP.sql` in SQL Editor |
| `Invalid login credentials` after seed | Re-run `npm run setup:supabase`; check service role key |
| System Health “Not reachable” | Ensure `npm run dev` is running and `VITE_API_URL=/local-api` |

Legacy multi-file SQL (same content split): `setup-clinical-database.sql` + `apply-admin-approval-migration.sql`.
