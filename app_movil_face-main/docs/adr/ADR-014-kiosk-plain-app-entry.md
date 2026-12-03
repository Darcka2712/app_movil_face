# ADR-014: Attendance kiosk uses a plain `App.tsx` entry instead of Expo Router

## Status

Accepted 2026-11-30 — implemented in commit `7cead1a`
("quitar expo-router y expo-linking, usar App.tsx simple"); recorded
retroactively. Supersedes the Expo Router entry for `attendance-kiosk` only.

**Superseded 2026-12-01 by ADR-015** — the kiosk returned to Expo Router.

## Context

Fase 1 scaffolded the kiosk with Expo Router (`app/_layout.tsx`,
`app/index.tsx`, `app/status.tsx`, `main: expo-router/entry`, plugin in both
`app.config.ts` and root `app.json`).

Three pressures made that entry a poor fit:

1. **EAS Build friction.** The git root is `empresa/`, which contains the
   backend (`mezclas/`) and `frontend-v2/`; EAS uploads from the git root, so
   builds carried an oversized context. The lockfile was regenerated twice for
   EAS (`9a9b182`) and `.easignore` landed in the same commit as the router
   removal. `expo-router/entry` resolves routes relative to the Expo project
   root, which is fragile across that nested layout.
2. **No routing benefit.** The kiosk is effectively a single screen: register
   attendance plus status shown inline in the header (device-key pill,
   pending count). A router, a scheme, and two extra dependencies bought
   nothing.
3. **Broken extraction.** Commit `7cead1a` inlined the old screen into
   `App.tsx` but omitted the React hook imports, invented
   `./src/modules/attendance/config/*` paths (real location: `./src/config/*`),
   and left dead code. The app crashed on boot; a placeholder stub replaced it.
   Repaired 2026-11-30: correct imports, real config paths, dead code removed.

## Decision

- `attendance-kiosk` entry is `main: ./App.tsx` — a single flat component.
  `expo-router` and `expo-linking` are removed from its dependencies, and the
  `expo-router` plugin is removed from `apps/attendance-kiosk/app.config.ts`
  and the root `app.json`.
- Status/operational state lives inline in the header, not a `/status` route.
- `workforce` and `inventory` keep Expo Router (`app/` routes,
  `main: expo-router/entry`) — they are untouched shells for Fase 5/6.
- Dead router-era files were deleted: `src/modules/attendance/screens/
  HomeScreen.tsx`, `StatusScreen.tsx` (imported the removed `expo-router`;
  typecheck passed only because pnpm `node-linker=hoisted` exposes it at the
  workspace root), and `src/providers/AppProviders.tsx`.

## Consequences

- Kiosk entry resolution no longer depends on router project-root rules;
  EAS context is controlled by `.easignore` instead.
- Re-evaluate Expo Router if the kiosk grows to three or more navigable
  screens; reverting means restoring deps + plugin + `main` and superseding
  this ADR.
- `FACE_MOBILE_ARCHITECTURE.md` §2 (stack table) and the master prompt's
  "RESPETA EL STACK" section now document the split (router for
  workforce/inventory, flat entry for kiosk).
- Dated plan snapshots (`docs/plans/2026-11-18-fase1-monorepo-foundation.md`,
  `2026-11-18-fase4-attendance-kiosk-mvp.md`) still describe the router-based
  kiosk; they are historical records and are not rewritten — this ADR
  supersedes them for the kiosk.
