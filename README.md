# The Blueprint Gym

Gym management PWA (phone first) for two users: the **Owner** and the **Manager**. Phase 1 built: login, members, plans, subscriptions, payments + receipts (void, never delete), check-in/out by search, dashboard, payments list, My account, Management portal, installable PWA. See `docs/PLAN.md`.

Monorepo: `apps/api` (Express + TypeScript + PostgreSQL) and `apps/web` (React + Vite + PWA). Free hosting steps (Cloudflare Pages + Render + Neon): see docs/DEPLOY.md.

## Setup

Requires Node 20+ and a local PostgreSQL (16 tested) on localhost:5432.

```bash
npm install
cp .env.example .env            # then edit DATABASE_URL; set JWT_SECRET to 32+ random characters
                                # (e.g. `openssl rand -base64 48`) - the API refuses to start otherwise
PGBIN=/usr/local/opt/postgresql@16/bin
$PGBIN/createdb blueprint_gym
$PGBIN/createdb blueprint_gym_test
npm run migrate                 # applies apps/api/migrations/*.sql
npm run seed                    # plans, one owner, one manager, demo members (refuses NODE_ENV=production)
```

The seed prints both logins (owner `0999000111`, manager `0999000222`) with generated passwords and writes them to `apps/api/SEED_CREDENTIALS.local.md` (gitignored). Set `SEED_OWNER_PASSWORD` / `SEED_MANAGER_PASSWORD` to choose them.

## Run (dev)

```bash
npm run dev          # API on 127.0.0.1:4100 and web on :5180 together
# or separately: npm run dev:api   /   npm run dev:web
```

Open http://localhost:5180. The Vite dev server proxies `/api` to the API (and forwards the client IP, so login rate limiting is per device), so cookies work on one origin. The API itself only listens on 127.0.0.1.

## Open on a phone (same Wi-Fi)

The Vite config sets `server.host: true`, so `npm run dev` is reachable on your LAN. Use the "Network" URL it prints (for example `http://192.168.x.x:5180`). The API is not exposed; the proxy forwards requests. LAN only: no tunnel or public hosting. Note: install-to-home-screen and the service worker need HTTPS or localhost, so on a LAN IP you can use the app but the install prompt may not appear.

## Roles

| | Owner | Manager |
|---|---|---|
| Check-in/out, set check-out time, members add/edit, sell/renew plans, record payments, receipts, Home, Payments list and totals, Didn't check out, My account | yes | yes |
| Void a payment, create/edit plans and prices | yes | no (read-only) |
| Management portal (add manager, reset manager password, disable/enable manager) | yes | no |

Enforced on the server (403) and hidden in the UI. Sessions last 12 hours (renewed while in use); changing a password or "Log out all devices" signs out every other device. Five wrong passwords lock an account for 15 minutes.

## Tests and build

```bash
npm test             # vitest + supertest against blueprint_gym_test (refuses any other DB or host)
npm run build        # tsc for the API, tsc + vite build (with PWA) for the web
```

## Notes

- Money is stored as integer MWK. Dates use the gym time zone (`GYM_TZ`, default Africa/Blantyre).
- Subscription `end_date` is inclusive: a 30-day plan starting today ends today + 29.
- "Expiring" = 5 days or fewer left. Red status = expired, no plan, or owing money.
- Plans start between 30 days back and 60 days ahead; a plan that starts later shows as "upcoming" and does not let the member in yet.
- Archived members are never deleted; selling them a plan reactivates them.
- Skipped (later phases): QR, offline queue, reports/exports, SMS, PayChangu, expenses, activity log screen.
