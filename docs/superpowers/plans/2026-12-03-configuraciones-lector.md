# Configuraciones de App (tipo de lector + sesión + caché) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantalla de Configuraciones en FACE Workforce (lector Cámara/Colectora con permiso por dispositivo desde backend, cerrar sesión, limpiar caché) + soporte wedge para colectoras.

**Architecture:** El backend guarda `lectores_permitidos` por dispositivo (`'camara'|'colectora'|'ambos'`, default `'ambos'`) y lo expone en `GET /device/info`. Admin lo edita en el formulario de dispositivos (frontend-v2). Workforce resuelve el modo efectivo = permiso backend ∩ preferencia local (cacheada en `device_cache`) y muestra la pantalla Configuraciones (⚙) con selector de lector, cerrar sesión y limpiar caché. En modo colectora la cámara se oculta y el escaneo wedge llega por Enter en el campo Empleado.

**Tech Stack:** Node ESM + Express + Sequelize (backend), Zod 4, React 19 + TS (frontend-v2), Expo/React Native 0.88 + expo-camera 15 (workforce), SQLite local (`device_cache`, `employees_cache`, `production_events`), Jest 29/30.

**Spec:** Descripción aprobada en chat (2026-12-03): permiso por dispositivo = Opción A; operador en dispositivo sin control remoto; cámara siempre disponible como respaldo cuando el permiso lo permite; cerrar sesión borra solo la key; limpiar caché preserva la cola de producción.

## Global Constraints

- Commits con pathspecs explícitos NUNCA `git add <dir>` (hay sesiones paralelas en `mezclas` y `frontend-v2`).
- NO push a `mezclas` ni `frontend-v2` sin confirmación explícita del usuario. Push del repo móvil (`app_movil_face-main`) sí rutinario.
- Número de migración: verificar `386` libre al ejecutar (sesión paralela de carnets reclama números); si está tomado, usar el siguiente libre.
- Valores exactos del enum: `'camara' | 'colectora' | 'ambos'`; default `'ambos'`; modo local: `'camara' | 'colectora'`.
- Respuesta backend: `{success, data}`; errores `CustomError`.
- Backend gates: `node scripts/test-with-tz.mjs --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js <paths> --testPathIgnorePatterns='__tests__/integration'` + lint.
- Móvil gates: `pnpm --filter workforce typecheck|test|lint` + `pnpm --filter offline-sync test` + `npx expo export --platform android`.
- Frontend gates: lint + tsc (como en gates previos de la sesión).
- Kiosk fuera de alcance (non-goal), endpoint remoto `/device/config` fuera de alcance, integración por marca (DataWedge) fuera de alcance.

## Review Focus

- **Offline al boot:** `/device/info` falla → el dispositivo debe conservar el último permiso cacheado, no perder la config. → T4 test: `resolveLectorMode(null, …)` y lectura de caché en T5 (caché leída antes del try; rama catch reutiliza el valor cacheado).
- **Permisos se reducen mientras el dispositivo tiene modo local:** admin cambia `ambos→camara` con el device en `colectora` → debe quedar en `camara` aunque el modo local diga colectora. → T4 test: clamp.
- **Limpiar caché borra eventos pendientes:** prohibido tocar `production_events`. → T6 test: `CatalogCache.clear` solo borra `device_cache` con claves no preservadas; `EmployeeCache.clear` solo `employees_cache` (verificar en test que la cola — tabla separada — no se pasa por ahí; el test de cola existente `productionQueue.test.ts` debe seguir verde).
- **Wedge vs botón manual:** Enter en el campo Empleado dispara el mismo despacho que el escaneo de cámara sin duplicar registros (guard `marcando`/`sending` existente). → cubierto por guards existentes; verificación manual E2E al final (sin infra de UI tests).
- **`getInfo` ausente del campo:** dispositivos creados antes de la migración responden con default `'ambos'` (no `undefined`). → T2 test.

---

### Task 1: Backend — migración + schema `lectores_permitidos`

**Files:**
- Create: `mezclas/sql/migrations/386-add-lectores-permitidos-dispositivos.sql`
- Modify: `mezclas/src/schema/dispositivos.js` (columna tipo_registro-adjacente)

**Interfaces:**
- Produces: columna `dispositivos.lectores_permitidos VARCHAR(20) NOT NULL DEFAULT 'ambos' CHECK (…IN ('camara','colectora','ambos'))`; atributo Sequelize `lectores_permitidos` (ENUM de los3 valores, defaultValue `'ambos'`) que hace fluir el campo vía `toJSON()` en `authenticateDevice` → `req.device` sin tocar el middleware.

- [ ] **Step 1: Verificar número libre**

Run: `Get-ChildItem sql\migrations -Name | Select-String '^386'` (mezclas). Esperado: vacío; si existe, renumerar a 387+ en todos los pasos siguientes.

- [ ] **Step 2: Escribir migración idempotente**

```sql
BEGIN;
ALTER TABLE dispositivos
  ADD COLUMN IF NOT EXISTS lectores_permitidos VARCHAR(20) NOT NULL DEFAULT 'ambos';
ALTER TABLE dispositivos DROP CONSTRAINT IF EXISTS dispositivos_lectores_permitidos_check;
ALTER TABLE dispositivos ADD CONSTRAINT dispositivos_lectores_permitidos_check
  CHECK (lectores_permitidos IN ('camara', 'colectora', 'ambos'));
COMMIT;
```

- [ ] **Step 3: Aplicar migración y verificar**

Run (postgres MCP, container `agroface-postgres`): ejecutar el SQL; luego `SELECT column_name, column_default FROM information_schema.columns WHERE table_name='dispositivos' AND column_name='lectores_permitidos';`
Expected: fila con default `'ambos'`.

- [ ] **Step 4: Agregar columna al schema Sequelize**

En `mezclas/src/schema/dispositivos.js`, junto a `tipo_registro` (línea ~32), mismo patrón:

```js
lectores_permitidos: {
  type: DataTypes.ENUM('camara', 'colectora', 'ambos'),
  allowNull: false,
  defaultValue: 'ambos'
},
```

- [ ] **Step 5: Commit**

```bash
git add sql/migrations/386-add-lectores-permitidos-dispositivos.sql src/schema/dispositivos.js
git commit -m "feat(dispositivos): columna lectores_permitidos (camara|colectora|ambos, default ambos)"
```
(Workdir `mezclas`, sin push.)

---

### Task 2: Backend — DTO + `GET /device/info` + tests

**Files:**
- Modify: `mezclas/src/modules/dispositivos/dto/DispositivoDTO.js:9-25`
- Modify: `mezclas/src/modules/device/controllers/DeviceAsistenciaController.js:32-43`
- Test: `mezclas/src/modules/dispositivos/test/DispositivoDTO.test.js` (extender)
- Test: crear `mezclas/src/modules/device/test/deviceInfo.test.mjs`

**Interfaces:**
- Consumes: columna del T1 (fluye por `req.device` automáticamente).
- Produces: `DispositivoCreateDTO/DispositivoUpdateDTO` aceptan `lectores_permitidos` opcional; `GET /device/info` responde `data.lectores_permitidos` con string (default `'ambos'` si falta). El servicio NO cambia (`create`/`update` ya hacen spread de `data`).
- El formulario frontend (T3) consume `lectores_permitidos` en POST/PUT `/dispositivos`.

- [ ] **Step 1: Escribir tests rojos**

En `DispositivoDTO.test.js` (existente, sigue su patrón `base`):

```js
it('create acepta lectores_permitidos colectora', async () => {
  const r = await DispositivoCreateDTO.validate({ ...base, lectores_permitidos: 'colectora' })
  expect(r.lectores_permitidos).toBe('colectora')
})
it('update acepta lectores_permitidos camara', async () => {
  const r = await DispositivoUpdateDTO.validate({ lectores_permitidos: 'camara' })
  expect(r.lectores_permitidos).toBe('camara')
})
it('create rechaza lectores_permitidos inválido', async () => {
  await expect(DispositivoCreateDTO.validate({ ...base, lectores_permitidos: 'otro' })).rejects.toThrow()
})
```

Nuevo `deviceInfo.test.mjs`: instancia el controller (si el constructor exige service, pasa stub `{}`), `req = { device: { id_dispositivo: 1, nombre: 'x', tipo_registro: 'ambos', asignaciones: [], lectores_permitidos: 'colectora' } }`, `res.json` spy → assert `data.lectores_permitidos === 'colectora'`; segundo caso sin el campo → `'ambos'`.

- [ ] **Step 2: Correr — Expected FAIL**

Run: comando backend jest con paths `src/modules/dispositivos/test/DispositivoDTO.test.js src/modules/device/test/deviceInfo.test.mjs`. Expected: FAIL (campo inexistente).

- [ ] **Step 3: Implementar**

DTO (create y update, opcional):

```js
lectores_permitidos: z.enum(['camara', 'colectora', 'ambos']).optional(),
```

Controller getInfo, dentro de `data`:

```js
lectores_permitidos: d.lectores_permitidos ?? 'ambos',
```

- [ ] **Step 4: Correr — Expected PASS** (mismos paths)

- [ ] **Step 5: Suite afectada completa + lint**

Run: jest paths `src/modules/dispositivos src/modules/device` (sin integración) + `npx eslint src/modules/dispositivos src/modules/device`. Expected: PASS/0.

- [ ] **Step 6: Commit**

```bash
git add src/modules/dispositivos/dto/DispositivoDTO.js src/modules/dispositivos/test/DispositivoDTO.test.js src/modules/device/controllers/DeviceAsistenciaController.js src/modules/device/test/deviceInfo.test.mjs
git commit -m "feat(device): lectores_permitidos en DTO y GET /device/info"
```
(Sin push.)

---

### Task 3: Frontend — campo "Lectores permitidos" en alta/edición de dispositivos

**Files:**
- Modify: `frontend-v2/src/modules/dispositivos/pages/DispositivoCreatePage.tsx`
- Modify: `frontend-v2/src/modules/dispositivos/pages/DispositivoEditPage.tsx`
- Modify: `frontend-v2/src/modules/dispositivos/pages/DispositivoDetailPage.tsx` (mostrar valor, si el patrón de la página lo permite de una)

**Interfaces:**
- Consumes: `lectores_permitidos` del T2 (aceptado en POST/PUT `/dispositivos`, devuelto en GET).
- Produces: payload `lectores_permitidos: 'camara'|'colectora'|'ambos'` en create/update; form state inicial `detail.lectores_permitidos ?? 'ambos'` en Edit.

- [ ] **Step 1: Agregar select al Create**

Mismo patrón que el select de `tipo_registro` de esa página: label "Lectores permitidos", opciones Cámara/Colectora/Ambos, valor inicial `'ambos'`, incluido en el body del POST.

- [ ] **Step 2: Agregar al Edit**

State inicial desde `detail.lectores_permitidos ?? 'ambos'` (junto a `nombre`/`tipo_registro`, línea ~28) e incluido en el body del PUT (línea ~101).

- [ ] **Step 3: Mostrar en Detail** (si el patrón lo permite en una línea; si no, omitir y anotar en receipt)

- [ ] **Step 4: Gates frontend**

Run (workdir `frontend-v2`): `npm run lint` y tsc del proyecto. Expected: 0/0.

- [ ] **Step 5: Commit**

```bash
git add src/modules/dispositivos/pages/DispositivoCreatePage.tsx src/modules/dispositivos/pages/DispositivoEditPage.tsx src/modules/dispositivos/pages/DispositivoDetailPage.tsx
git commit -m "feat(dispositivos): selector lectores_permitidos en formularios"
```
(Sin push.)

---

### Task 4: Workforce — resolvedor de modo lector (TDD)

**Files:**
- Create: `app_movil_face-main/apps/workforce/src/config/lector.ts`
- Test: `app_movil_face-main/apps/workforce/src/config/__tests__/lector.test.ts`

**Interfaces:**
- Produces:

```ts
export type LectorPermitido = 'camara' | 'colectora' | 'ambos';
export type LectorModo = 'camara' | 'colectora';
export function resolveLectorMode(
  permiso: LectorPermitido | null | undefined,
  local: LectorModo | null,
): LectorModo
```

- Consumido por T5 (bootstrap + render de `cameraBlocks`).

- [ ] **Step 1: Test rojo** (patrón de `src/config/__tests__/modos.test.ts`)

```ts
// permiso manda, aunque el modo local diga lo contrario
expect(resolveLectorMode('camara', 'colectora')).toBe('camara')
expect(resolveLectorMode('colectora', 'camara')).toBe('colectora')
// ambos → preferencia local, default cámara
expect(resolveLectorMode('ambos', 'colectora')).toBe('colectora')
expect(resolveLectorMode('ambos', null)).toBe('camara')
expect(resolveLectorMode('ambos', 'camara')).toBe('camara')
// offline sin permiso cacheado → cámara (respaldo universal)
expect(resolveLectorMode(null, 'colectora')).toBe('camara')
expect(resolveLectorMode(undefined, null)).toBe('camara')
```

- [ ] **Step 2: Correr — Expected FAIL** (`pnpm --filter workforce test -- lector`)

- [ ] **Step 3: Implementar** en `lector.ts` con las 4 ramas del test (sin extras).

- [ ] **Step 4: Correr — Expected PASS**

- [ ] **Step 5: Commit**

```bash
git add apps/workforce/src/config/lector.ts apps/workforce/src/config/__tests__/lector.test.ts
git commit -m "feat(workforce): resolveLectorMode (permiso backend ∩ modo local)"
```

---

### Task 5: Workforce — wiring bootstrap: permiso de `/device/info` + modo local cacheado

**Files:**
- Modify: `app_movil_face-main/apps/workforce/app/index.tsx`

**Interfaces:**
- Consumes: `resolveLectorMode` (T4); `CatalogCache` keys nuevas: `'lectores_permitidos'` (string del backend), `'lector_modo'` (selección local).
- Produce: estado `lectoresPermitidos: LectorPermitido | null` (cacheado primero, luego red) y `lectorModo: LectorModo`; `const lectorActivo = resolveLectorMode(lectoresPermitidos, lectorModo)`; `cameraBlocks` solo se renderiza si `lectorActivo === 'camara'`.

- [ ] **Step 1: Estados + carga desde caché en el bootstrap (antes del try)**

Junto a `cantidadPorEscaneo`: leer `lectores_permitidos` y `lector_modo` de `CatalogCache` → `setLectoresPermitidos` / `setLectorModo`.

- [ ] **Step 2: Actualizar desde `/device/info`**

El `get<{tipo_registro, asignaciones}>` del bootstrap pasa a incluir `lectores_permitidos: LectorPermitido` → `setLectoresPermitidos(v)` + `CatalogCache.set('lectores_permitidos', v)`. En la rama `catch` (offline) se conserva lo cacheado (ya cargado en Step 1) — no tocar.

- [ ] **Step 3: Derivar y usar**

`const lectorActivo = resolveLectorMode(lectoresPermitidos, lectorModo)` y envolver el bloque `{cameraBlocks}` con `{lectorActivo === 'camara' && cameraBlocks}`.

- [ ] **Step 4: Gates** — typecheck + tests + lint workforce. Expected: verdes (tests de T4 siguen pasando).

- [ ] **Step 5: Commit**

```bash
git add apps/workforce/app/index.tsx
git commit -m "feat(workforce): permiso de lector desde /device/info con fallback cacheado"
```

---

### Task 6: Workforce — pantalla Configuraciones (⚙), wedge, cerrar sesión, limpiar caché (TDD en servicios)

**Files:**
- Modify: `app_movil_face-main/apps/workforce/src/modules/production/services/catalogCache.ts` (añadir `clear`)
- Modify: `app_movil_face-main/packages/offline-sync/src/employee-cache.ts` (añadir `clear`)
- Modify: `app_movil_face-main/apps/workforce/app/index.tsx` (UI + dispatch)
- Test: `app_movil_face-main/apps/workforce/src/modules/production/services/__tests__/catalogCache.test.ts` (extender)
- Test: `app_movil_face-main/packages/offline-sync/src/__tests__/employee-cache.test.ts` (extender)

**Interfaces:**
- Produces:
  - `CatalogCache.clear(preserve: string[]): Promise<number>` — borra filas de `device_cache` cuyo key NO esté en `preserve`; devuelve cuántas borró. Preserve en uso: `['info', 'lectores_permitidos', 'lector_modo', 'cantidad_por_escaneo']`.
  - `EmployeeCache.clear(): Promise<number>` — `db.delete('employees_cache', {})` (si el driver rechaza `where` vacío, borrar por `id_empleado` listado con `listAll()`).
  - UI: `settingsVisible` + tarjeta "Configuraciones" con (a) selector Tipo de lector filtrado por `lectoresPermitidos`, (b) Cerrar sesión, (c) Limpiar caché con confirmación inline.

- [ ] **Step 1: Tests rojos — `clear`**

`catalogCache.test.ts` (patrón existente): setea keys `'info'`, `'items'`, `'lector_modo'`, `'cantidad_por_escaneo'`; `clear(['info','lector_modo','cantidad_por_escaneo'])` → devuelve `1`; `get('items')` → null; `get('info')` → valor original.
`employee-cache.test.ts`: inserta 2 vías `refreshFromServer`; `clear()` → `count() === 0`.

- [ ] **Step 2: Correr — Expected FAIL** (`pnpm --filter workforce test -- catalogCache` y `pnpm --filter offline-sync test -- employee-cache`)

- [ ] **Step 3: Implementar `clear` en ambos servicios** (mínimo: select keys → delete no preservadas / delete all).

- [ ] **Step 4: Correr — Expected PASS** (ambos + suite completa de cada paquete por si `clear` rompe algo)

- [ ] **Step 5: Extraer `dispatchScan(value)` en index.tsx**

Mover el cuerpo post-provisionado de `handleScan` a `dispatchScan(value: string)`; `handleScan` queda `if (!provisioned) activate else dispatchScan`. `dispatchScan` pasa a ser el único despacho (cámara y wedge).

- [ ] **Step 6: Wedge — Enter en campo Empleado**

Al `TextInput testID="codigo-input"` agregar `onSubmitEditing={() => void dispatchScan(codigo.trim())}` y `returnKeyType="done"`. Despacho resulta: asistencia → auto-marcar; producción scan → `onEscanear(codigo)`; producción manual → `onEnviar()` (agregar esa rama al inicio de `dispatchScan` con `verProduccion && prodModo === 'manual' → onEnviar()`).

- [ ] **Step 7: UI Configuraciones**

Botón `⚙` (testID `settings-toggle`) en el header, a la derecha del título → alterna `settingsVisible`. Tarjeta "Configuraciones" (testID `settings-card`) como primer card del scroll:
- **Tipo de lector:** si permiso `'ambos'` → dos botones Cámara/Colectora (testID `lector-camara`/`lector-colectora`), al elegir `setLectorModo` + `CatalogCache.set('lector_modo', m)`; si `'camara'`/`'colectora'` → texto estático "Solo {X} (asignado por administración)" sin botones.
- **Cerrar sesión** (testID `logout`): confirmación inline (estado `confirmLogout`) → `await getCredentials().clearDeviceKey(); setDeviceKeyCache(null);` (importar de `../src/config/client`) → `provisioned` se pone en false solo y vuelve la pantalla de activación. NO borra caché ni cola.
- **Limpiar caché** (testID `clear-cache`): confirmación inline → `EmployeeCache.clear()` + `CatalogCache.clear(PRESERVE)` → `setMsg({ok, 'Caché limpia — toque Actualizar empleados'})`. La cola (`production_events`) no se toca.

- [ ] **Step 8: Gates completos móvil** — typecheck, tests workforce, tests offline-sync, lint, `npx expo export --platform android`. Expected: verdes.

- [ ] **Step 9: Commit + push**

```bash
git add apps/workforce/app/index.tsx apps/workforce/src/modules/production/services/catalogCache.ts apps/workforce/src/modules/production/services/__tests__/catalogCache.test.ts packages/offline-sync/src/employee-cache.ts packages/offline-sync/src/__tests__/employee-cache.test.ts
git commit -m "feat(workforce): pantalla Configuraciones — lector, cerrar sesión, limpiar caché + wedge"
git push origin main
```

---

### Task 7: Gates finales backend/frontend + ADR + pedir push

**Files:**
- Create: `mezclas/docs/adr/ADR-021-lectores-permitidos-por-dispositivo.md`
- Modify: `mezclas/src/modules/dispositivos/README.md` (endpoint: campo en create/update/get)

**Interfaces:** documenta decisión (permiso por dispositivo, valores, default, flujo offline).

- [ ] **Step 1: Suite backend completa** — unit (con el comando de Global Constraints). Expected: verde.
- [ ] **Step 2: Frontend gates** — lint + tsc. Expected: verde.
- [ ] **Step 3: ADR + README** (cortos: contexto, decisión, consecuencias).
- [ ] **Step 4: Commits backend/frontend con pathspecs.**
- [ ] **Step 5: Pedir confirmación de push a `mezclas` y `frontend-v2` al usuario.**

---

## E2E manual (fuera de los tests — verificar en tablet al final)

1. Admin crea dispositivo con `lectores_permitidos=colectora` → en tablet: sin cámara, wedge teclea+Enter registra asistencia.
2. Admin cambia a `camara` → al recargar app: solo cámara.
3. Cerrar sesión → pantalla de activación; caché intacta (re-activar y ver empleados).
4. Limpiar caché → empleados 0, cola de pendientes conservada.
