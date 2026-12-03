# ADR-016: Mobile app lineup — QR kiosk, dual-module Workforce, new facial app, Inventory deferred

## Status

Accepted 2026-12-01 — product owner decision recorded from working session.
Amends the app list in `FACE_MOBILE_ARCHITECTURE.md` §1.

## Context

§1 originally planned three apps. The product owner clarified the final lineup:

1. **Workforce = one app, both modules.** Not a production-only app: a single
   app covering *either* attendance *or* production (or both), driven by
   scanner/QR input. The backend already models this: `dispositivos.tipo_registro`
   accepts `asistencia | produccion | ambos`, and `/device/produccion*` routes
   exist — the app just consumes whichever module the device is provisioned for.
2. **New facial attendance app.** Attendance-only via facial recognition,
   **separate from the QR kiosk** (the kiosk keeps working as built in the
   current MVP). This app did not exist in the original plan; §15 still puts
   facial recognition out of scope for the *current* MVP — the new app is
   planned post-MVP.
3. **Inventory is deferred**, not cancelled: it starts only once the backend
   warehouse (`almacén`) module it will consume actually exists. The
   `apps/inventory` shell stays as-is.

## Decision

Final lineup:

| # | App | Modules | Input | Status |
|---|-----|---------|-------|--------|
| 1 | FACE Attendance Kiosk | Asistencia | QR / código | **Current MVP — in construction** |
| 2 | FACE Workforce | Asistencia **y/o** Producción (según `tipo_registro` del dispositivo) | Scanner/QR (cámara o lector HID) | Planned — Fase 5, shell ready |
| 3 | FACE Asistencia Facial | Asistencia | Reconocimiento facial | Planned post-MVP — **new app, separate from kiosk** |
| 4 | FACE Inventory | Almacén | — | **Deferred** until backend `almacén` module exists |

- Kiosk QR continues as built; the facial app does not replace it.
- Inventory shell remains but no implementation work until the consuming
  backend module is created.
- The facial app requires its own technology + biometric-privacy ADR
  (biometric data is sensitive personal data — explicit consent, liveness
  detection) before implementation starts.

## Consequences

- §1 app list updated (four entries with status markers).
- §15 ("reconocimiento facial fuera del alcance del MVP") remains true for the
  current MVP deliverable; it does not forbid the future facial app.
- Workforce work can start on the existing shell using everything built for
  the kiosk (`packages/*` shared engines, `tipo_registro` backend gating).
- No code changes with this ADR — planning record only.
