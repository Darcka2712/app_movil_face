# Workforce Offline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** FACE Workforce opera sin internet: valida empleados y catálogos en caché local, guarda capturas de producción con idempotencia y sincroniza al reconectar — más la sección de pendientes/sincronizar.

**Architecture:** El backend `POST /device/sync` (que ya deduplica por `eventId`) gana `kind: 'produccion'`. `EmployeeCache` se mueve a `packages/offline-sync` (compartido kiosk/workforce). Workforce gana tablas `device_cache` (catálogos JSON) y `production_events` (cola liviana con backoff simple), un drain manual/en boot, y UI de pendientes.

**Tech Stack:** Node ESM+Express+Zod+PG · Expo SDK58 + TS · `@face/database` (SQLite) + `@face/offline-sync` + NetInfo.

**Spec:** diseño aprobado en sesión 2026-12-03 (chat) + `FACE_MOBILE_ARCHITECTURE.md` §8/§15 (§15 se actualiza con ADR-020).

## Global Constraints

- TDD RED→GREEN por tarea; migraciones en `sql/migrations/NNN` idempotentes (siguiente libre tras382).
- Retrocompat: kiosk sigue enviando eventos sin `kind` (= asistencia) — cero cambios de contrato para él.
- Backend = autoridad: D5/cobertura/día se re-validan al sincronizar; el cliente solo best-effort.
- No tocar el flujo verde del kiosk salvo los imports por el movimiento de `EmployeeCache`.
- Commits por tarea; móvil solo dentro de `app_movil_face-main`; push solo del repo móvil.

## Review Focus

1. **Duplicados al reintentar producción** → test: mismo `eventId` en2 syncs → `DUPLICATE`, solo1 fila de `produccion` (T1).
2. **Evento de producción con campo faltante** → test: `kind=produccion` sin `id_item` → `REJECTED` con error claro, sin fila (T1).
3. **Kiosk roto por el move de EmployeeCache** → test: `pnpm doctor` (suite kiosk completa) después del move (T2).
4. **Cola con resultados parciales** → test: batch con3 eventos,1 `REJECTED` → solo ese queda marcado, los otros `SYNCED` (T4).
5. **Offline con caché vacía** → test: `puedeEnviar`/validación con `EmployeeCache` sin filas → rechaza con mensaje "descargue empleados con conexión" (T5).

---

### Task 1: sync batch acepta kind=produccion (backend)

**Files:**
- Modify: `mezclas/src/modules/device/dto/DeviceSyncDTO.js`
- Modify: `mezclas/src/modules/device/services/DeviceSyncService.js`
- Modify: `mezclas/src/modules/device/index.js` (inyectar produccionService)
- Test: `mezclas/src/modules/device/test/DeviceSyncDTO.test.js` (extender)

**Interfaces:**
- Produces: evento acepta `kind?: 'asistencia'|'produccion'` (default asistencia), `id_sector?`, `id_cultivo?`, `id_item?`, `cantidad?` cuando kind=produccion; servicio enruta a `DeviceProduccionService.registrarProduccion(device, {codigo|id_empleado, id_sector, id_cultivo, id_item, cantidad, timestamp: occurredAt})` y reutiliza el tracking `device_sync_events` (SYNCED/DUPLICATE/REJECTED).

- [ ] **Step1 RED**: tests — `kind produccion exige id_item y cantidad`, `kind ausente = asistencia (retro)`, `kind produccion rechaza sin id_sector`.
- [ ] **Step2 GREEN**: DTO con refine por kind + routing en `_syncOne`.
- [ ] **Step3**: correr `src/modules/device/test` → PASS.

### Task 2: EmployeeCache → packages/offline-sync

**Files:**
- Create: `app_movil_face-main/packages/offline-sync/src/employee-cache.ts` (movido de kiosk; `syncEmployeeCache` hace inline `client.get('/device/empleados', {device:true})` — sin dep de deviceApi del kiosk)
- Modify: `packages/offline-sync/src/index.ts` (export) · kiosk `services/employeeCache.ts` → re-export desde `@face/offline-sync` · imports del kiosk intactos vía re-export
- Test: mover `employeeCache.test.ts` a `packages/offline-sync/src/__tests__/`

- [ ] **Step1 RED**: mover test → `pnpm --filter @face/offline-sync test` FALLA (módulo inexistente).
- [ ] **Step2 GREEN**: crear módulo + export + re-export en kiosk.
- [ ] **Step3**: PASS + `pnpm doctor` (kiosk verde).

### Task 3: migración 003 — device_cache + production_events

**Files:**
- Create: `app_movil_face-main/packages/database/src/migrations/003_workforce_offline.ts` + registrar en `migrate.ts`
- Test: `packages/database/src/__tests__/migrate.test.ts` (extender: aplica003)

**Schema:**
- `device_cache(key TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL)`
- `production_events(event_id TEXT PRIMARY KEY, payload TEXT NOT NULL, sync_status TEXT NOT NULL, attempt_count INTEGER NOT NULL DEFAULT 0, last_error TEXT, next_attempt_at TEXT NOT NULL, created_at TEXT NOT NULL)`

- [ ] RED → GREEN → PASS.

### Task 4: cola y cachés en workforce

**Files:**
- Create: `apps/workforce/src/modules/production/services/productionQueue.ts` (enqueue/listPending/markSynced/markRejected/markRetry con backoff simple = `computeBackoffMs` de `@face/offline-sync`)
- Create: `apps/workforce/src/modules/production/services/catalogCache.ts` (get/set JSON por key: `items`, `sectores:${area}`, `cultivos:${sector}`)
- Create: `apps/workforce/src/config/sync.ts` (migrate + drain: pending → `POST /device/sync kind=produccion` → resultados por evento)
- Modify: `apps/workforce/package.json` (+`@react-native-community/netinfo`)
- Tests: `productionQueue.test.ts` (enqueue/list/estados), `catalogCache.test.ts` (set/get/expireación simple por `updated_at`), `sync.test.ts` (drain con resultados parciales = Review Focus4)

- [ ] RED tests → GREEN implementación → `pnpm --filter workforce test` PASS.

### Task 5: UI workforce offline

**Files:**
- Modify: `apps/workforce/app/index.tsx`

**Comportamiento:**
- Boot: `migrate` + si hay red → `refresh employees + items` + `drain()`.
- Tarjeta **Pendientes**: conteo + botón **Sincronizar** + último resultado (SYNCED/REJECTED).
- Captura offline: valida código en `EmployeeCache` (vacío → mensaje "conecte para descargar empleados"), `D5` con catálogo cacheado (si el sector no está en caché → permite y el backend rechaza al sincronizar = Review Focus5), `enqueue` → "Guardado en dispositivo — pendiente".
- NetInfo listener → drenar al volver la red.

- [ ] RED (lógica pura extraíble: `puedeEncolar` con estado de caché) → GREEN → doctor + export.

### Task 6: docs + gates

- [ ] `ADR-020-workforce-offline.md` (mezclas) + actualizar `FACE_MOBILE_ARCHITECTURE.md` §15 + `API_CONTRACTS.md` (sync kind=produccion).
- [ ] Gates: backend `npm test` · móvil `pnpm doctor` + exports kiosk/workforce · commit + push móvil.

## Self-review

Cobertura: contrato (T1) · compartido (T2) · esquema (T3) · motor (T4) · UX (T5) · docs/gates (T6). Retrocompat kiosk verificada en T1 (default asistencia) y T2 (re-exports).
