# The Blueprint Gym — project notes

Owners-only, phone-first gym management PWA. Plan: `docs/PLAN.md`. Run/test: see `README.md`.

- Demo data only until the owner says the app is ready (reset: dropdb/createdb `blueprint_gym`, `npm run migrate`, `npm run seed`). **At launch: remove ALL demo data** (demo members, payments, check-ins, demo owner/manager accounts) and create the real owner + manager accounts — owner request 2026-11-26.
- App colours: glacier blue + navy (chosen 2026-11-26), all in `apps/web/src/theme.css`. Logo colour is blueprint blue #123F7E (logo only).
- Logo: compass kettlebell (redrawn with real kettlebell proportions), drawn in Inkscape — sources in `branding/logo-final/` (old padlock-look version in `branding/logo-final-v1-padlock-look/`). Don't run `npm run icons` (it overwrites the kettlebell icons with placeholders).
- Deployment: owner approved free hosting 2026-11-27 (Cloudflare Pages + Render + Neon, see docs/DEPLOY.md). No tunnels or public previews from the laptop. No AI attribution lines in commits.

## Skills
Shared skills are symlinked into `.claude/skills/` (same set as the other projects, pointing at `~/.agents/skills/`, `~/.claude/skills/` and `~/Projects/.shared-skills/`), including `impeccable` for UI design/polish. Add new shared skills here as symlinks, never home-level only.
