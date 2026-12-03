# ADR-017: Attendance method and origin are separate axes

## Status

Accepted 2026-12-01 — implemented same day (backend mig 377 + kiosk Fase B).

## Context

`asistencia.metodo_registro` mixed two concerns:

- **method** of capture (`manual`, `qr`, ...), and
- **origin** — `DeviceAsistenciaService` wrote the literal `'dispositivo'`
  into it, while the web service fell back to `'automatico'`, a value that
  exists in NEITHER the DTO enum NOR the PG enum (`manual|tarjeta|qr|biometrico|dispositivo`)
  — the non-manual web path would crash on insert.

Consequences: a manual punch from the dashboard and one typed on a kiosk were
indistinguishable; `por_metodo` stats mixed origins; and the planned services
(facial, QR code, manual — per ADR-016 lineup) had no honest value to carry.

Verified in the real DB: `metodo_registro` NOT NULL default `'manual'`.

## Decision

Two independent axes:

1. `metodo_registro` — the service used: `manual | tarjeta | qr | biometrico`.
   NULL = unknown (allowed after mig 377; legacy `'dispositivo'` normalized to
   NULL). The PG enum is NOT recreated (PG cannot DROP VALUE cheaply); the
   legacy label stays as a orphan nobody writes anymore.
2. `origen_registro VARCHAR(20) NOT NULL DEFAULT 'dashboard'` with
   `CHECK (dashboard|dispositivo)` — new column, migrated from
   `id_dispositivo IS NOT NULL` (the reliable FK invariant), plus an index for
   the stats cut.

Contract:

- Device DTOs (`DeviceEntradaDTO`/`DeviceSalidaDTO`) and
  `DeviceSyncBatchDTO` accept optional `metodo_registro`; omitted = NULL.
- Kiosk declares its real method: QR scan → `'qr'`, typed → `'manual'`
  (`submitAttendance(deps, code, metodo)` → `AttendanceEvent.metodoRegistro`
  → SQLite column via database migration `002_attendance_metodo_registro` →
  batch body `metodo_registro`).
- Web create keeps DB default origin `dashboard`; the `'automatico'` fallback
  bug is fixed to NULL.
- Stats expose `por_origen` alongside `por_metodo`; CSV export gains the
  `origen_registro` column.

## Consequences

- Historical device rows keep method NULL and origin `dispositivo` — honest,
  not invented.
- Future facial app reports `metodo_registro: 'biometrico'` with zero schema
  change; per-device method policy (`modalidades_permitidas[]`) deliberately
  NOT added yet (ADR-016 option A — revisit when the facial app ships).
- `por_origen` is additive to the stats response; frontend display pending.
- Producción needs no method axis (origin already tracked by
  `produccion.id_dispositivo` FK).
