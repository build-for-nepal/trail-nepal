@frontend/AGENTS.md

# Trail Nepal — repo guide

The imported frontend guide covers `frontend/` only. This file adds the
repo-level context it lacks.

## Apps

- `frontend/` — Next.js static site (GitHub Pages), the public Trail Nepal site
  and the admin panel at `/admin-panel`.
- `backend/` — Express 5 + Prisma + Postgres + Better Auth API
  (`/api/me`, `/api/me/profile`, `/api/experiences`).
- `mobile/` — Expo / NativeWind app with its own `src/features`.

## Rules and docs

- `frontend/AGENTS.md` says to read a root `AGENTS.md` first. **That file does
  not exist**; do not look for it. Use the frontend guide and this file.
- `.agents/rules/design-system.md` — design-system rules. Scoped to the admin
  panel today (`frontend/src/app/admin-panel/**`,
  `frontend/src/components/admin/**`), not the public site.

## Design system

- [`docs/design/trails-design-system.md`](docs/design/trails-design-system.md) —
  tokens, component rules and contrast for Plan My Trip first, then the rest of
  the public site. Target look: `docs/design/plan-my-trip-reference.png`. Read it
  before touching `frontend/src/components/plan-my-trip/**`. The admin panel
  keeps its own rules (above).

## Verify (run from `frontend/`)

    npm run typecheck && npx eslint <changed files> && npm run build

## PR flow

Open PRs against `dev`, not `main`. Pushes to `dev` deploy to the staging site
at `/staging`; `main` deploys to production at the site root.
