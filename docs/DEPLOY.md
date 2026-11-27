# Deploying The Blueprint Gym (free)

Three free services: Neon (database), Render (API), Cloudflare Pages (web app + a small proxy for `/api`).
The browser only ever talks to the Cloudflare Pages address. Do steps in this order.

## a) Neon (database)
1. Create a project named `blueprint-gym`, region Frankfurt.
2. Copy the connection string (the pooled one is fine). It must start with `postgresql://` and include `sslmode=require`.

## b) Render (API)
1. Push the repo to GitHub.
2. Render: New > Blueprint > pick the repo. It reads `render.yaml`.
3. Fill in the four values it asks for:
   - `DATABASE_URL`: the Neon string from step a.
   - `PROXY_SECRET`: run `openssl rand -hex 32` and paste the result. Keep a copy for step c.
   - `SEED_OWNER_PASSWORD` and `SEED_MANAGER_PASSWORD`: at least 12 characters each. These become the demo owner and manager passwords.
4. After the deploy, note the API address (`https://blueprint-gym-api.onrender.com` or similar). Check `https://<that address>/api/health` shows `{"ok":true}`.

On every start the API applies migrations and, only if the database has no owners yet, loads the demo data.
Logins: owner phone `0999000111`, manager phone `0999000222`.

## c) Cloudflare Pages (web)
1. Workers & Pages > Create > Pages > connect the GitHub repo.
2. Production branch `main`. Root directory `/` (the repo root, so the `functions/` folder is picked up).
3. Build command: `npm ci --include=dev && npm run build -w apps/web`. Output directory: `apps/web/dist`.
4. Environment variables (Production):
   - `NODE_VERSION` = `22`
   - `API_ORIGIN` = `https://<your-render-host>` (no trailing slash, no `/api`)
   - `PROXY_SECRET` = the same value as on Render
5. Deploy. Open the Pages address and log in.

## d) Free-tier notes
- Render free services sleep after about 15 minutes without traffic. The first request after a sleep takes roughly a minute; the app then works normally.
- Neon free databases also pause when idle and wake on the first query.

## e) Wiping the demo data at launch
Demo members, payments and check-ins are loaded on first start. To remove the demo members, payments and check-ins but keep the plans, run this in the Neon SQL editor:

```sql
TRUNCATE check_ins, payments, subscriptions, members, audit_log RESTART IDENTITY CASCADE;
ALTER SEQUENCE member_code_seq RESTART WITH 1;
ALTER SEQUENCE receipt_seq RESTART WITH 1;
```

The demo owner and manager accounts stay. At launch, create the real owner and manager accounts in the Management portal, then remove the demo ones. Do not empty the owners table while the service runs: the next start would re-seed the demo data.
