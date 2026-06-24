# Mindful Muse

Clinical mental-health monitoring platform for patients, doctors, and platform administrators.

## Getting Started

### Prerequisites

- Node.js 18+
- Supabase project with migrations applied
- `.env` configured (see `.env.example`)

### Install and run

```bash
npm install
npm run dev
```

Dev runs on **http://localhost:8090** — keep the terminal open, or use `npm run dev:background` to run detached (logs in `.dev-server.log`).

| Service | URL |
|---------|-----|
| Web app | http://localhost:8090/ |
| API health (via proxy) | http://localhost:8090/local-api/health |
| API direct | http://localhost:3002/health |

- **Frontend:** Vite HMR hot-reloads React changes without restarting.
- **API:** `tsx watch` reloads server code on save without a full restart.

For full architecture, roles, and database setup, see [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md).
