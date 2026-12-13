# The Blueprint Gym

A gym management app for the owner and the manager. It works best on a phone and can be installed on the home screen.

**Live site:** https://blueprintgym.pages.dev

## What it does

- **Members:** add and edit members, see who is active, expiring or owing money
- **Plans:** sell and renew monthly or other plans, with set prices
- **Payments:** record payments and print receipts. A payment can be cancelled with a reason, but it is never deleted.
- **Check-in and check-out:** find a member by name and check them in, and see who forgot to check out
- **Home dashboard:** today's visits, money in and plans about to run out

## Who uses it

| | Owner | Manager |
|---|---|---|
| Members, check-ins, selling plans, payments, receipts | yes | yes |
| Cancel a payment, change plans and prices | yes | view only |
| Add, reset or switch off a manager account | yes | no |

Accounts lock for 15 minutes after five wrong passwords. Sessions end after 12 hours without use.

## How it is built

| Part | Folder | Tools |
|---|---|---|
| App | `apps/web` | React, Vite, TypeScript, installable on a phone |
| Server | `apps/api` | Express, TypeScript, PostgreSQL |

## Run it on your computer

You need Node 20 or newer and PostgreSQL 16.

```bash
npm install
cp .env.example .env     # fill in DATABASE_URL; JWT_SECRET: openssl rand -base64 48
createdb blueprint_gym && createdb blueprint_gym_test
npm run migrate
npm run seed             # demo plans, members and two logins
npm run dev              # server on 127.0.0.1:4100, app on http://localhost:5180
```

The seed creates random passwords and saves them in `apps/api/SEED_CREDENTIALS.local.md`, which is never uploaded.

Tests: `npm test`. Build: `npm run build`.

## Hosting

App on Cloudflare Pages, server on Render, database on Neon, all on free plans. Steps are in `docs/DEPLOY.md`.

## Notes

- Money is in whole kwacha. Times use Malawi time.
- Members are archived, never deleted.
- Not built yet: QR check-in, reports and exports, SMS, online payments, expenses.
