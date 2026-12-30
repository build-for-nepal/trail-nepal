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

## Working rules

- Change files with the Edit or Write tool only. No sed, no python3, no shell
  heredocs.
- No new dependencies unless the step says so.
- Only touch the folder named in the step (`frontend/src` or `backend/src`).
- Do not start another fix round on your own. Report, then wait.
- Explain in plain words. The owner is new to coding.
- At the end of every step, report the files changed and the gate results.

## Plan My Trip product rules (these do not apply to the admin panel or mobile)

- The label is "Max altitude". Never "highest point" or "sleeping altitude".
- We give our own altitude advice. Never write "an expert must confirm" or
  anything like it, and never claim anything is expert checked or verified.
- Altitude advice wording lives only in
  `frontend/src/features/plan-my-trip/AltitudeAdvice.tsx`. Show it only on a
  trek's own page (Overview and Day by day, not the Map), at most once per screen, and only
  when that trek reaches 3,000 m (`ALTITUDE_GUIDANCE_FROM_M`). It uses
  `EDITOR_ALTITUDE_LINE`. Never on search results, the all-trips screen, the
  packing list or a shared plan. Saved Trips and the old shared links (no saved
  plan behind them) still use `ALTITUDE_ADVICE`.
- The packing list is one list for the whole plan (`packingList.ts`). An item
  shows once, and what only some trips need goes under "Extra for some trips".
- A trip outside its best months is still offered, with a small line, no box,
  "Not the best season" and its best months (`SeasonNote.tsx`). When Trekking is
  chosen and every trek that fits is off season, the results open with "You can
  trek in [month], but it is not the best season": treks you can still plan come
  first, then trips that are in season (board D11).
- Lists of single trips show 3 in a row on wide screens (`TripTile.tsx`).
- The windows for sign in, name, share and save problems share one shape:
  Peaku, a title and a line in the middle, then wide buttons
  (`TripWindows.tsx`).
- Recommend only from real data.
- At most one green button per screen. White text on brand green `#88B112`.
- Fonts: Fraunces and Poppins. Buttons have a 16px radius.
- No black tabs. No green and black together.
- Packing and safety stay separate from the itinerary.
- Planning needs no account. Save and share need sign-in.
- Days inside a trip are fixed. Only rest days the user added inside a trip can
  be removed. A whole trip can be removed or moved as one unit; it is never
  split.
- The app never adds or asks for a rest day; the user adds them.
- Two high treks (4,000 m or more) with fewer than 2 non-trekking days between
  them show a warning in the editor, with no button: title "These two high treks
  are close together", line "Leave 2 days without trekking between them."
- A plan longer than the days searched for is confirmed by the traveller (a
  window after adding a trip, or "Keep n days") before it can be saved or shared.

## Gate (run before saying a step is done)

Frontend, from `frontend/`:

    npm test && npm run typecheck && npx eslint <files> && npm run build

Backend, from `backend/`:

    npx tsc --noEmit && npm test

## Subagents

- `step-reviewer` and `data-safety-checker`: only for risky steps (engine,
  saving, sharing, sign-in, plan format, altitude or safety wording).
- `design-checker`: for screen steps.

## PR flow

Open PRs against `dev`, not `main`. Pushes to `dev` deploy to the staging site
at `/staging`; `main` deploys to production at the site root.
