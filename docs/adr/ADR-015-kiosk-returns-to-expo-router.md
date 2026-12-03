# ADR-015: Kiosk returns to Expo Router (supersedes ADR-014)

## Status

Accepted 2026-12-01 — implemented same day. Supersedes ADR-014.

## Context

The flat `App.tsx` entry (ADR-014) proved to be entry plumbing, not
simplification:

1. **Registration failure.** `main` pointing directly at `App.tsx` bundles
   fine but never calls `AppRegistry.registerComponent` — runtime error
   `"main" has not been registered`. The fix is a hand-rolled `index.js` with
   `registerRootComponent`, i.e. one more file to keep in sync across two
   package.json roots.
2. **Root runs kept breaking.** From the monorepo root, Expo falls back to
   `expo/AppEntry`, which resolves `../../App` at the project root and failed
   with `Unable to resolve "../../App"`. The `main` added to `app.json` under
   `expo` is not a field Expo reads. Two previous runs hit distinct entry
   errors before this decision.
3. **A latent bug came with the flat conversion.** The old router
   `app/_layout.tsx` owned `bootstrapSecureStorage` — the only production
   caller of `markDeviceKeyReady()`. The flat `App.tsx` never called it, so
   `whenDeviceKeyReady()` never resolved: boot sync and
   `getKioskAttendanceRuntime().record()` hung indefinitely (only tests
   called `markDeviceKeyReady`).

The user accepted the router tradeoffs explicitly: "no importa que volvamos
a usar router".

## Decision

- `attendance-kiosk` goes back to Expo Router:
  `main: "expo-router/entry"`, deps `expo-router@~58.0.32` and
  `expo-linking@~58.0.17`, plugin `'expo-router'` in
  `apps/attendance-kiosk/app.config.ts`.
- Routes: `app/_layout.tsx` (secure-storage bootstrap + headerless `Stack`)
  and `app/index.tsx` (the full kiosk UI moved from `App.tsx`, imports
  adjusted to `../src/`). `App.tsx` and the temporary `index.js` are deleted.
- Monorepo-root runs (the actual dev workflow) are supported explicitly:
  root `package.json` gets `main: "expo-router/entry"`, and root `app.json`
  gets `scheme: "faceattendance"` plus
  `["expo-router", { "root": "./apps/attendance-kiosk/app" }]` so route
  resolution finds the nested `app/` directory from that project root.
- Verified: `pnpm doctor` green; `expo export` succeeds from both the
  monorepo root and `apps/attendance-kiosk`.

## Consequences

- Root-route resolution relies on the expo-router config plugin `root`
  option, which Expo documents as "dangerously customize" — only tools in
  the exact Expo CLI version respect it. **EAS Build remains unverified**;
  if it fails, prefer building from `apps/attendance-kiosk` (its own
  `eas.json`/`app.config.ts`) over inventing new entry plumbing.
- Bundle grows from 1.7MB to ~2.6MB (router + navigation assets) — accepted.
- The restored `_layout` bootstrap fixes the flat-era hang; attendance
  registration and boot sync now have a resolving gate.
- ADR-014 is superseded; `FACE_MOBILE_ARCHITECTURE.md` is back to
  "Expo Router" everywhere. Dated plan snapshots were never rewritten.
