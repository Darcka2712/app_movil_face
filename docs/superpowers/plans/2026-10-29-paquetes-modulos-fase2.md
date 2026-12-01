# Paquetes de módulos — Fase 2 (catálogo funcional, preview, UI) Implementation Plan

> **Estado (ejecutado):** ejecutado con `superpowers:executing-plans` el 2026-10-30 — 9/9 tasks completas + fix de revisión final. Pruebas: backend 220 suites / 2461 tests / exit 0 · lint backend 0 · `tsc` 0 · lint frontend 0 · e2e `empresas-paquetes.spec.ts` 2/2 · `sync:docs` `In sync: true`. Commits: backend `1d7ac0a, 414404a, b73a333, 117a26f, 633d94a, 1e58009, 78013de`; frontend `ac044af, 237ca17, 0237363`. El ledger se limpió tras la revisión (el historial git es el registro).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sembrar el catálogo de paquetes funcional (`BASE`, `ASISTENCIA`, `PRODUCCION`, `NOMINA`), añadir un endpoint de preview (sin escritura) para "Aplicar paquete", exponer paquetes/áreas por empresa en la lista, y completar la UI diferida de la Fase 1 (badges, aplicar con preview, "Ajustes avanzados").

**Architecture:** `empresa_modulos` sigue siendo la única fuente runtime; `empresa_paquete` es historial (UNIQUE por empresa+paquete, upsert) y ahora también la fuente de los badges. El preview reutiliza `PaqueteModuloService` + `ModuleConfigService.calcularModulosRequeridos` en modo solo-lectura, de modo que "preview" y "aplicar" comparten exactamente las mismas validaciones. La lista de empresas (`CorporativoModuleService.findEmpresasByCorporativo`) devuelve `paquetes` y `areas_produccion` en la misma respuesta.

**Tech Stack:** Node.js ESM, Express, PostgreSQL 17, Sequelize 6, Zod, React 19, TypeScript, Vite, TanStack Query, Playwright, Jest.

**Spec:** `docs/superpowers/plans/2026-10-29-paquetes-modulos-por-area.md` — secciones "Catálogo objetivo", "Decisiones aprobadas" y Task 7. Ese plan (Fase 1) ya está ejecutado y commiteado; este plan implementa su parte restante.

---

## Contexto y decisiones (Fase 2)

Hallazgos de la auditoría de sesión que este plan corrige:

- El "Catálogo objetivo" de la Fase 1 (`BASE`, `ASISTENCIA`, `PRODUCCION`, `NOMINA`) nunca se sembró. Solo existen `BASICO`/`ESTANDAR`/`PREMIUM` (mig 052). El auto-aplicado usa `findPaqueteIdByClave('BASICO')`.
- `GET /api/v1/master/corporativos/:id/empresas` (`CorporativoModuleService.findEmpresasByCorporativo`) **no devuelve `areas_produccion`** → el badge "Sin áreas de producción" y el StatPill "Áreas" siempre muestran 0.
- Ese mismo endpoint no devuelve paquetes → no hay badges de paquete por fila.
- No hay preview de aplicación: "Aplicar paquete" (`POST /:id/aplicar`) es ciego.

### Decisiones

- **Ruling 1:** se siembra `BASE` con la lista del spec y el auto-aplicado se reapunta de `BASICO` a `BASE`. `BASICO`/`ESTANDAR`/`PREMIUM` **no se borran** (legacy, sin destrucción).
- **Ruling 2:** `NOMINA` se siembra solo con `PRENOMINA`. El spec dice "PRENOMINA + módulos de entrada que confirme negocio" (sin lista) y también "Reglas que no se duplican en paquetes": los módulos fiscales los define `tipo_nomina`, no el paquete.
- **Ruling 3:** `tipo` es `VARCHAR(30)` sin CHECK. Los nuevos paquetes usan el set documentado: `BASE`/`ASISTENCIA`/`NOMINA` → `ADMINISTRATIVO`, `PRODUCCION` → `PRODUCCION`. El enum del DTO filtro no se amplía (filtrar por los tipos nuevos queda fuera de alcance).
- **Ruling 4:** preview devuelve 4 listas: `nuevos`, `ya_activos`, `a_desactivar` (las 3 del spec) y `bloqueados_por_reglas` (paquete ∩ forbidden, hoy activo=false). Sin ella el preview afirmaría que un módulo se activa cuando `tipo_nomina` lo prohíbe. La UI muestra la 4ª solo si no está vacía.
- **Ruling 5:** el preview vive en `paquetes-modulos` (junto a `/aplicar`), reutilizando `AplicarPaqueteBodyDTO`; se lee con `permissionMiddleware('paquetes_modulos','READ')`. El bypass MASTER pasa (revisar en Review Focus).

### Datos verificados (antes de escribir el plan)

- Todos los códigos del catálogo existen en `modulos_sistema` (`activo=1`): `USUARIOS`, `ROLES`, `MIS_PERMISOS`, `EMPLEADOS`, `AREAS_ADMIN`, `CATALOGOS`, `REPORTES_BASICOS`, `AUDITORIA_LOGS`, `DISPOSITIVOS`, `ASISTENCIA`, `AREAS_PRODUCCION`, `PRODUCCION`, `PRENOMINA`.
- `empresa_paquete` tiene `UNIQUE (id_empresa, id_paquete)` y `registrarHistoricoEmpresaPaquete` hace upsert → los badges son `WHERE activo = 1`, sin dedupe.
- `LicenciaService.moduleConfigService` existe (línea 21) y delega `recalcularModulosEmpresa` sobre él.

## Global Constraints

- No usar `mezclas/`, `src/models/`, `BaseValidator`, `jsonwebtoken`.
- Rutas canónicas: `src/modules/{mod}/`, `src/schema/`, `sql/migrations/`, `frontend-v2/`.
- Auth con `jose`; env con `envs.VAR`; errores con `CustomError`.
- Transacciones con `DbHelper.withTransaction()`.
- `empresa_modulos` es la única fuente runtime.
- No asignar módulos categoría `SISTEMA` ni RBAC `MASTERS`/`SISTEMA` a tenants.
- Soft delete con `activo = false`/`0`; no DELETE físico.
- Toda aplicación de paquete debe validar: módulos asignables, dependencias duras y requisitos de sector.
- Toda escritura de paquete + recálculo + historial debe compartir una transacción.
- El preview **no escribe**: ni `empresa_modulos`, ni `empresa_paquete`, ni transacción.

## Review Focus

- Preview es solo-lectura: `aplicarAEmpresa` escribe; `previsualizarAplicacion` no debe insertar, recalcular, registrar historial ni abrir transacción.
- Empresa `tipo_nomina=PRENOMINA` con paquete que contiene `NOMINA_FISCAL` y el módulo inactivo: el preview no debe listarlo en `nuevos`; debe salir en `bloqueados_por_reglas`.
- Paquete con `SISTEMA`/`MASTERS`: el preview debe rechazar con el mismo error que `aplicarAEmpresa`, antes de mostrar la UI.
- Lista de empresas: `areas_produccion` debe ser el conteo real (regresión del bug "siempre 0"), y los paquetes deben aparecer una vez aunque se haya aplicado dos veces.
- `a_desactivar` debe excluir módulos que otra regla marca como `required` (required gana sobre forbidden).
- "Ajustes avanzados" debe ocultar los toggles individuales sin ocultar el contador de módulos ni el botón "Recalcular" (spec: "no desaparecen").

---

### Task 1: Sembrar catálogo funcional

**Files:**
- Create: `mezclas/sql/migrations/280-seed-paquetes-funcionales.sql`
- Test: `mezclas/sql/migrations/test/280-seed-paquetes-funcionales.test.js`

**Interfaces:**
- Produces: 4 filas en `paquetes_modulos` con claves `BASE`, `ASISTENCIA`, `PRODUCCION`, `NOMINA` y sus items en `paquetes_modulos_items`. Idempotente (`ON CONFLICT ... DO UPDATE`).

- [ ] **Step 1: Escribir test que falla**

Sigue el patrón estático de `sql/migrations/test/099-audit-sistema-access.test.js` (lee el archivo SQL con `fs.readFileSync` y hace asserts con `toMatch`).

```js
import { describe, it, expect } from '@jest/globals'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

describe('Migración 280 — catálogo funcional de paquetes', () => {
  const sql = fs.readFileSync(
    path.join(__dirname, '..', '280-seed-paquetes-funcionales.sql'),
    'utf8'
  )

  it('crea los 4 paquetes del catálogo objetivo', () => {
    for (const clave of ['BASE', 'ASISTENCIA', 'PRODUCCION', 'NOMINA']) {
      expect(sql).toMatch(new RegExp(`'${clave}'`))
    }
    expect(sql).toMatch(/INSERT INTO paquetes_modulos/)
  })

  it('es idempotente: upsert de paquetes e items', () => {
    expect(sql).toMatch(/ON CONFLICT \(clave\)/)
    expect(sql).toMatch(/ON CONFLICT \(id_paquete, id_modulo_sistema\)/)
  })

  it('BASE trae el set esencial del spec', () => {
    for (const c of ['USUARIOS', 'ROLES', 'MIS_PERMISOS', 'EMPLEADOS', 'AREAS_ADMIN', 'CATALOGOS', 'REPORTES_BASICOS', 'AUDITORIA_LOGS']) {
      expect(sql).toContain(`'${c}'`)
    }
  })

  it('PRODUCCION incluye dependencias duras DISPOSITIVOS+ASISTENCIA', () => {
    expect(sql).toMatch(/'PRODUCCION',\s*'DISPOSITIVOS'/)
    expect(sql).toMatch(/'PRODUCCION',\s*'ASISTENCIA'/)
    expect(sql).toMatch(/'PRODUCCION',\s*'AREAS_PRODUCCION'/)
  })

  it('solo inserta códigos existentes (join modulos_sistema)', () => {
    expect(sql).toMatch(/JOIN modulos_sistema ms ON ms\.codigo = v\.codigo/)
    expect(sql).toMatch(/ms\.activo = 1/)
  })
})
```

- [ ] **Step 2: Ejecutar test y verificar que falla**

Run: `cd mezclas && node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js --runTestsByPath sql/migrations/test/280-seed-paquetes-funcionales.test.js --runInBand`
Expected: FAIL con `ENOENT: ... 280-seed-paquetes-funcionales.sql`.

- [ ] **Step 3: Crear `sql/migrations/280-seed-paquetes-funcionales.sql`**

```sql
SET client_min_messages = NOTICE;

-- Catálogo funcional objetivo (spec Fase 1, sección "Catálogo objetivo")
INSERT INTO paquetes_modulos (clave, nombre, descripcion, tipo, activo) VALUES
  ('BASE',       'Paquete BASE',       'Módulos esenciales de toda empresa', 'ADMINISTRATIVO', 1),
  ('ASISTENCIA', 'Paquete Asistencia', 'Dispositivos y asistencia',           'ADMINISTRATIVO', 1),
  ('PRODUCCION', 'Paquete Producción', 'Producción y áreas de producción',    'PRODUCCION',     1),
  ('NOMINA',     'Paquete Nómina',     'Pre-nómina; lo fiscal lo define tipo_nomina', 'ADMINISTRATIVO', 1)
ON CONFLICT (clave) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  descripcion = EXCLUDED.descripcion,
  tipo = EXCLUDED.tipo,
  activo = 1,
  updated_at = NOW();

INSERT INTO paquetes_modulos_items (id_paquete, id_modulo_sistema, activo)
SELECT p.id_paquete, ms.id_modulo_sistema, 1
FROM (VALUES
  ('BASE', 'USUARIOS'), ('BASE', 'ROLES'), ('BASE', 'MIS_PERMISOS'),
  ('BASE', 'EMPLEADOS'), ('BASE', 'AREAS_ADMIN'), ('BASE', 'CATALOGOS'),
  ('BASE', 'REPORTES_BASICOS'), ('BASE', 'AUDITORIA_LOGS'),
  ('ASISTENCIA', 'DISPOSITIVOS'), ('ASISTENCIA', 'ASISTENCIA'),
  ('PRODUCCION', 'DISPOSITIVOS'), ('PRODUCCION', 'ASISTENCIA'),
  ('PRODUCCION', 'AREAS_PRODUCCION'), ('PRODUCCION', 'PRODUCCION'),
  ('NOMINA', 'PRENOMINA')
) AS v(clave, codigo)
JOIN paquetes_modulos p ON p.clave = v.clave
JOIN modulos_sistema ms ON ms.codigo = v.codigo AND ms.activo = 1
ON CONFLICT (id_paquete, id_modulo_sistema) DO UPDATE SET activo = 1;
```

No `BEGIN`/`COMMIT`: `ON CONFLICT` hace cada sentencia reintentable, igual que la mig 052.

- [ ] **Step 4: Ejecutar test y verificar que pasa**

Run: mismo comando del Step 2.
Expected: PASS (5/5).

- [ ] **Step 5: Commit**

```bash
git add mezclas/sql/migrations/280-seed-paquetes-funcionales.sql mezclas/sql/migrations/test/280-seed-paquetes-funcionales.test.js
git commit -m "feat(paquetes): seed functional catalog BASE/ASISTENCIA/PRODUCCION/NOMINA"
```

---

### Task 2: Auto-aplicar `BASE`

**Files:**
- Modify: `mezclas/src/modules/master/services/CorporativoEmpresaService.js:407`
- Test: `mezclas/src/modules/master/test/CorporativoEmpresaService.test.js:348-374`

**Interfaces:**
- Consumes: `PaqueteModuloRepository.findPaqueteIdByClave(clave) -> number|null` (ya existe).
- Produces: alta de empresa auto-aplica el paquete con clave `BASE`.

- [ ] **Step 1: Escribir test que falla**

En el test existente `'aplica BASE primero y luego cada paquete con la transacción externa'` (línea ~348), añadir el assertion del nombre de clave. El mock ya es `repository: { findPaqueteIdByClave: jest.fn().mockResolvedValue(1) }`.

```js
expect(paqueteModuloService.repository.findPaqueteIdByClave).toHaveBeenCalledWith('BASE')
```

- [ ] **Step 2: Ejecutar test y verificar que falla**

Run: `cd mezclas && node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js --runTestsByPath src/modules/master/test/CorporativoEmpresaService.test.js --runInBand`
Expected: FAIL — se recibió `'BASICO'`, se esperaba `'BASE'`.

- [ ] **Step 3: Cambiar la clave en `aplicarPaquetes`**

```js
const baseId = await this.paqueteModuloService?.repository?.findPaqueteIdByClave?.('BASE')
```

- [ ] **Step 4: Ejecutar test y verificar que pasa**

Run: mismo comando del Step 2.
Expected: PASS (suite completa del archivo).

- [ ] **Step 5: Commit**

```bash
git add mezclas/src/modules/master/services/CorporativoEmpresaService.js mezclas/src/modules/master/test/CorporativoEmpresaService.test.js
git commit -m "feat(master): auto-apply BASE package on company creation"
```

---

### Task 3: Preview de aplicación (lógica)

**Files:**
- Modify: `mezclas/src/modules/licencia/services/LicenciaService.js` (tras `recalcularModulosEmpresa`, línea 157)
- Modify: `mezclas/src/modules/paquetes-modulos/services/PaqueteModuloService.js` (tras `aplicarAEmpresa`)
- Test: `mezclas/src/modules/paquetes-modulos/test/PaqueteModuloService.test.js`

**Interfaces:**
- Consumes: `PaqueteModuloRepository.{findById, findEmpresaById, findModulosByPaquete, getModulosSistemaCodigos, findCodigosActivosEmpresa, validarModulosAsignables}` (todos ya existen).
- Produces:
  - `LicenciaService.calcularConfigModulos(empresaId) -> Promise<{required: string[], forbidden: string[], optional: string[]}>`
  - `PaqueteModuloService.previsualizarAplicacion(id_paquete: number, id_empresa: number, logContext?: object) -> Promise<PreviewAplicacion>`
  - `PreviewAplicacion = { paquete: string, empresa: number, activos_hoy: string[], nuevos: string[], ya_activos: string[], a_desactivar: string[], bloqueados_por_reglas: string[] }`

- [ ] **Step 1: Escribir los tests que fallan**

Añadir `calcularConfigModulos: jest.fn()` al mock de licencia en **ambos** `describe` del archivo (los dos objetos `const licenciaService = { recalcularModulosEmpresa: jest.fn() }`). Luego añadir un `describe`:

```js
describe('PaqueteModuloService.previsualizarAplicacion — solo lectura', () => {
  it('separa nuevos / ya_activos / a_desactivar sin escribir nada', async () => {
    repository.findEmpresaById.mockResolvedValue({ id_empresa: 2, activo: true })
    repository.findModulosByPaquete.mockResolvedValue([{ id_modulo_sistema: 5 }, { id_modulo_sistema: 6 }])
    repository.getModulosSistemaCodigos.mockResolvedValue(new Map([[5, 'DISPOSITIVOS'], [6, 'NOMINA_FISCAL']]))
    repository.findCodigosActivosEmpresa.mockResolvedValue(['PRENOMINA', 'NOMINA_FISCAL'])
    repository.validarModulosAsignables.mockResolvedValue([])
    licenciaService.calcularConfigModulos.mockResolvedValue({ required: ['PRENOMINA'], forbidden: ['NOMINA_FISCAL'], optional: [] })

    const r = await service.previsualizarAplicacion(1, 2, { userId: 77 })

    expect(r.nuevos).toEqual(['DISPOSITIVOS'])
    expect(r.ya_activos).toEqual([])
    expect(r.a_desactivar).toEqual(['NOMINA_FISCAL'])
    expect(r.bloqueados_por_reglas).toEqual([])
    // read-only: ninguna escritura ni transacción
    expect(repository.aplicarModulosAEmpresa).not.toHaveBeenCalled()
    expect(repository.registrarHistoricoEmpresaPaquete).not.toHaveBeenCalled()
    expect(licenciaService.recalcularModulosEmpresa).not.toHaveBeenCalled()
    expect(mockSequelize.transaction).not.toHaveBeenCalled()
  })

  it('módulo del paquete prohibido por config sale como bloqueado, no como nuevo', async () => {
    repository.findEmpresaById.mockResolvedValue({ id_empresa: 2, activo: true })
    repository.findModulosByPaquete.mockResolvedValue([{ id_modulo_sistema: 5 }, { id_modulo_sistema: 6 }])
    repository.getModulosSistemaCodigos.mockResolvedValue(new Map([[5, 'DISPOSITIVOS'], [6, 'NOMINA_FISCAL']]))
    repository.findCodigosActivosEmpresa.mockResolvedValue(['PRENOMINA'])
    repository.validarModulosAsignables.mockResolvedValue([])
    licenciaService.calcularConfigModulos.mockResolvedValue({ required: ['PRENOMINA'], forbidden: ['NOMINA_FISCAL'], optional: [] })

    const r = await service.previsualizarAplicacion(1, 2, {})

    expect(r.nuevos).toEqual(['DISPOSITIVOS'])
    expect(r.bloqueados_por_reglas).toEqual(['NOMINA_FISCAL'])
  })

  it('rechaza paquete de gobernanza igual que aplicarAEmpresa', async () => {
    repository.findEmpresaById.mockResolvedValue({ id_empresa: 2, activo: true })
    repository.findModulosByPaquete.mockResolvedValue([{ id_modulo_sistema: 7 }])
    repository.validarModulosAsignables.mockResolvedValueOnce([
      { id_modulo_sistema: 7, codigo: 'PAQUETES_MODULOS', categoria: 'MASTERS' }
    ])

    await expect(service.previsualizarAplicacion(1, 2, {})).rejects.toThrow(/gobernanza/)
  })
})
```

- [ ] **Step 2: Ejecutar tests y verificar que fallan**

Run: `cd mezclas && node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js --runTestsByPath src/modules/paquetes-modulos/test/PaqueteModuloService.test.js --runInBand`
Expected: FAIL — `previsualizarAplicacion is not a function`.

- [ ] **Step 3: Implementar `calcularConfigModulos` en `LicenciaService.js`**

Junto a `recalcularModulosEmpresa` (mismo patrón de delegación):

```js
async calcularConfigModulos(empresaId) {
  const empresa = await this.moduleConfigService._getEmpresa(empresaId)
  return this.moduleConfigService.calcularModulosRequeridos(empresa)
}
```

- [ ] **Step 4: Implementar `previsualizarAplicacion` en `PaqueteModuloService.js`**

Signature: `async previsualizarAplicacion(id_paquete, id_empresa, _logContext = {})`. Cuerpo, dentro de `this.withLogging('PREVISUALIZAR_PAQUETE', async () => {...}, _logContext)`:

1. `paquete = await this.repository.findById(id_paquete)`; `if (!paquete) throw new NotFoundError('Paquete no encontrado')`.
2. `empresa = await this.repository.findEmpresaById(id_empresa)`; `if (!empresa) throw new NotFoundError('Empresa no encontrada')`; `if (!empresa.activo) throw new ValidationError('La empresa no está activa')`.
3. `modulos = await this.repository.findModulosByPaquete(id_paquete)`; `if (!modulos.length) throw new ValidationError('El paquete no tiene módulos configurados')`.
4. Igual que `aplicarAEmpresa`: `noAsignables = await this.repository.validarModulosAsignables(modulos.map(m => m.id_modulo_sistema))`; si tiene filas, `throw new ValidationError(\`El paquete contiene módulos de gobernanza no asignables: ${detalle}\`)`.
5. `activos = await this.repository.findCodigosActivosEmpresa(id_empresa)` → `Set`.
6. `codigoMap = await this.repository.getModulosSistemaCodigos(modulos.map(m => m.id_modulo_sistema))`; `paqueteCodigos = [...new Set(ids.map(id => codigoMap.get(id)).filter(Boolean))]`.
7. `{ forbidden } = await this.licenciaService.calcularConfigModulos(id_empresa)` → `forbiddenSet`. `requiredSet` solo se usa para depurar (ya está aplicado dentro de `calcularModulosRequeridos`, que borra de `forbidden` lo que esté en `required`).
8. Cálculo de las 4 listas, todas en este orden para que sean disjuntas:
   - `a_desactivar = activos.filter(c => forbiddenSet.has(c))`
   - `paqNoActivos = paqueteCodigos.filter(c => !activosSet.has(c))`
   - `bloqueados_por_reglas = paqNoActivos.filter(c => forbiddenSet.has(c))`
   - `nuevos = paqNoActivos.filter(c => !forbiddenSet.has(c))`
   - `ya_activos = paqueteCodigos.filter(c => activosSet.has(c) && !forbiddenSet.has(c))`
9. Retorna `{ paquete: paquete.clave, empresa: id_empresa, activos_hoy: activos, nuevos, ya_activos, a_desactivar, bloqueados_por_reglas }`.

Sin `DbHelper.withTransaction`, sin `aplicarModulosAEmpresa`, sin `recalcularModulosEmpresa`, sin `registrarHistoricoEmpresaPaquete`.

- [ ] **Step 5: Ejecutar tests y verificar que pasan**

Run: mismo comando del Step 2.
Expected: PASS (suite completa, incl. tests previos de `aplicarAEmpresa`).

- [ ] **Step 6: Commit**

```bash
git add mezclas/src/modules/licencia/services/LicenciaService.js mezclas/src/modules/paquetes-modulos/services/PaqueteModuloService.js mezclas/src/modules/paquetes-modulos/test/PaqueteModuloService.test.js
git commit -m "feat(paquetes): read-only package application preview"
```

---

### Task 4: Ruta `POST /paquetes-modulos/:id/preview`

**Files:**
- Modify: `mezclas/src/modules/paquetes-modulos/controllers/PaqueteModuloController.js`
- Modify: `mezclas/src/modules/paquetes-modulos/routes/paquetes-modulos.routes.js` (junto a `/:id/aplicar`, línea 316)
- Test: `mezclas/src/modules/paquetes-modulos/test/PaqueteModuloController.test.js`

**Interfaces:**
- Consumes: `PaqueteModuloService.previsualizarAplicacion(id_paquete, id_empresa, logContext)` (Task 3).
- Produces: `POST /api/v1/paquetes-modulos/:id/preview` con body `{ id_empresa: number }` → `{ success: true, data: PreviewAplicacion }`.

- [ ] **Step 1: Escribir test que falla**

Mismo estilo que el test `aplicarAEmpresa` del archivo (que ya fija el orden de argumentos):

```js
describe('PaqueteModuloController.previsualizarAplicacion', () => {
  it('pasa id_paquete antes de id_empresa y responde con el preview', async () => {
    const service = { previsualizarAplicacion: jest.fn().mockResolvedValue({ nuevos: ['DISPOSITIVOS'] }) }
    const controller = new PaqueteModuloController(service)
    const req = {
      params: { id: '10' },
      body: { id_empresa: 20 },
      user: { id: 1, nombre: 'Master' },
      logger: { info: jest.fn(), error: jest.fn() },
      correlationId: 'test',
      scope: {}
    }
    const res = { json: jest.fn() }

    await controller.previsualizarAplicacion(req, res)

    expect(service.previsualizarAplicacion).toHaveBeenCalledWith(10, 20, expect.any(Object))
    expect(res.json).toHaveBeenCalledWith({ success: true, data: { nuevos: ['DISPOSITIVOS'] } })
  })
})
```

- [ ] **Step 2: Ejecutar test y verificar que falla**

Run: `cd mezclas && node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js --runTestsByPath src/modules/paquetes-modulos/test/PaqueteModuloController.test.js --runInBand`
Expected: FAIL — `previsualizarAplicacion is not a function`.

- [ ] **Step 3: Implementar controller y ruta**

Controller — copia exacta de la forma de `aplicarAEmpresa` (path `id` → primer arg `Number(req.params.id)`, `req.body.id_empresa` → segundo):

```js
previsualizarAplicacion = this.withLogging('PREVISUALIZAR_PAQUETE', async (req, res, _logContext) => {
  const result = await this.service.previsualizarAplicacion(Number(req.params.id), req.body.id_empresa, _logContext)
  res.json({ success: true, data: result })
})
```

Ruta — inmediatamente antes del bloque de `/:id/aplicar`; reutiliza `AplicarPaqueteBodyDTO` y añade `IdParamDTO`:

```js
router.post('/:id/preview',
  validateRequest(IdParamDTO),
  validateRequest(AplicarPaqueteBodyDTO),
  permissionMiddleware('paquetes_modulos', 'READ', permissionService),
  asyncHandler(controller.previsualizarAplicacion.bind(controller))
)
```

- [ ] **Step 4: Ejecutar test y verificar que pasa**

Run: mismo comando del Step 2.
Expected: PASS (suite completa del archivo).

- [ ] **Step 5: Commit**

```bash
git add mezclas/src/modules/paquetes-modulos/controllers/PaqueteModuloController.js mezclas/src/modules/paquetes-modulos/routes/paquetes-modulos.routes.js mezclas/src/modules/paquetes-modulos/test/PaqueteModuloController.test.js
git commit -m "feat(paquetes): expose POST /:id/preview"
```

---

### Task 5: Lista de empresas con `paquetes` y `areas_produccion`

**Files:**
- Modify: `mezclas/src/modules/master/services/CorporativoModuleService.js:109-187` (`findEmpresasByCorporativo`)
- Test: `mezclas/src/modules/master/test/CorporativoModuleService.test.js`

**Interfaces:**
- Produces: cada fila de `GET /api/v1/master/corporativos/:id/empresas` lleva `areas_produccion: number` y `paquetes: Array<{ id_paquete: number, clave: string, nombre: string }>`.

- [ ] **Step 1: Escribir test que falla**

Añadir un test al `describe` de `findEmpresasByCorporativo` (o crear uno). El `beforeEach` de la suite hace `mockSequelizeQuery.mockImplementation((sql) => {...})`; añadir una rama para la query de paquetes:

```js
it('devuelve areas_produccion real y paquetes distintos por empresa', async () => {
  mockSequelizeQuery.mockImplementation((sql) => {
    if (sql.includes('FROM empresas e') && sql.includes('id_corporativo = :cid')) {
      return Promise.resolve([{ id_empresa: 1, nombre_empresa: 'E1', id_corporativo: 1, tipo_nomina: 'PRENOMINA', tipos_sector: [] }])
    }
    if (sql.includes('FROM empresa_paquete ep')) {
      return Promise.resolve([{ id_empresa: 1, id_paquete: 7, clave: 'BASE', nombre: 'Paquete BASE' }])
    }
    return Promise.resolve([])
  })

  const rows = await service.findEmpresasByCorporativo(1)

  expect(rows[0].areas_produccion).toBe(0)
  expect(rows[0].paquetes).toEqual([{ id_empresa: 1, id_paquete: 7, clave: 'BASE', nombre: 'Paquete BASE' }])
})
```

- [ ] **Step 2: Ejecutar test y verificar que falla**

Run: `cd mezclas && node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js --runTestsByPath src/modules/master/test/CorporativoModuleService.test.js --runInBand`
Expected: FAIL — `areas_produccion`/`paquetes` son `undefined`.

- [ ] **Step 3: Extender `findEmpresasByCorporativo`**

1. En el SELECT de empresas (línea 111) añadir el subquery de conteo, idéntico al de `findEmpresaWithModulos` (líneas 48-49):

```sql
       (SELECT COUNT(*) FROM areas_produccion ap
         WHERE ap.id_empresa = e.id_empresa AND ap.activo = 1)::int AS areas_produccion
```

2. Después del query de `modulos`, añadir un query de paquetes (upsert ⇒ sin dedupe):

```sql
      SELECT ep.id_empresa, ep.id_paquete, pm.clave, pm.nombre
      FROM empresa_paquete ep
      JOIN paquetes_modulos pm ON pm.id_paquete = ep.id_paquete
      WHERE ep.id_empresa IN (:eids) AND ep.activo = 1
      ORDER BY pm.nombre
```

con `replacements: { eids: empresaIds }`, `type: QueryTypes.SELECT`. Agrupar en `Map` por `id_empresa` (mismo patrón que `byEmpresa`).

3. En el `return empresas.map(...)` añadir `areas_produccion: e.areas_produccion ?? 0` y `paquetes: paquetesByEmpresa.get(e.id_empresa) || []`.

- [ ] **Step 4: Ejecutar test y verificar que pasa**

Run: mismo comando del Step 2.
Expected: PASS (suite completa).

- [ ] **Step 5: Commit**

```bash
git add mezclas/src/modules/master/services/CorporativoModuleService.js mezclas/src/modules/master/test/CorporativoModuleService.test.js
git commit -m "feat(master): expose paquetes and areas_produccion in company list"
```

---

### Task 6: Frontend — tipos, normalize y badges de paquete

**Files:**
- Modify: `frontend-v2/src/modules/master-corporativos/types/masterTypes.ts:67-72`
- Modify: `frontend-v2/src/modules/master-corporativos/hooks/useMasterCorporativos.ts:88-96,163-175`
- Modify: `frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx` (header de `EmpresaRow`)

**Interfaces:**
- Consumes: `paquetes` y `areas_produccion` de la fila (Task 5).
- Produces: `EmpresaMasterDetailView.paquetes: Array<{ id_paquete: number; clave: string; nombre: string }>`.

- [ ] **Step 1: Escribir test que falla**

`masterTypes.ts` y el hook no tienen test unitario; el gate es `tsc`. Escribir primero el código que consume el campo nuevo (Step 3 parcial) y comprobar el fallo de tipos en el Step 2. Concretamente, en `EmpresasTab.tsx` añadir el badge (Step 3) y correr `tsc` antes de tocar tipos:

Run: `cd frontend-v2 && npx tsc -b`
Expected: FAIL — `Property 'paquetes' does not exist on type 'EmpresaMasterDetailView'`.

- [ ] **Step 2: Verificar el fallo**

Mismo comando. Confirmar el error de tipos citado arriba.

- [ ] **Step 3: Implementar tipos, normalize y badge**

1. `masterTypes.ts` — en la intersección `EmpresaMasterDetail = EmpresaMasterDetailBase & { ... }` añadir:

```ts
  paquetes?: Array<{ id_paquete: number; clave: string; nombre: string }>;
```

(`useMasterCorporativos.ts` importa `EmpresaMasterDetail as EmpresaMasterDetailOrval` desde `masterTypes`, así que tipa el param de `normalizeEmpresa` con esta intersección ya extendida.)

2. `useMasterCorporativos.ts`:
   - `EmpresaMasterDetailView`: añadir `paquetes: Array<{ id_paquete: number; clave: string; nombre: string }>;`
   - `normalizeEmpresa`: añadir `paquetes: Array.isArray(r.paquetes) ? r.paquetes : [],`

3. `EmpresasTab.tsx`, dentro del bloque de Stats Pills de `EmpresaRow`, tras el StatPill de "Módulos", añadir los badges de paquete:

```tsx
{empresa.paquetes?.map((p) => (
  <Badge key={p.id_paquete} variant="default" size="sm" className="gap-1 bg-indigo-500/10 text-indigo-300 border-indigo-500/20">
    <Package className="w-3 h-3" />
    {p.clave}
  </Badge>
))}
```

Si `empresa.paquetes` está vacío, no renderiza nada (sin "sin paquetes": `BASE` se aplica siempre).

- [ ] **Step 4: Verificar que pasa**

Run: `cd frontend-v2 && npx tsc -b`
Expected: PASS (sin salida).

- [ ] **Step 5: Commit**

```bash
git add frontend-v2/src/modules/master-corporativos/types/masterTypes.ts frontend-v2/src/modules/master-corporativos/hooks/useMasterCorporativos.ts frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx
git commit -m "feat(master): show applied packages as badges on company row"
```

---

### Task 7: Frontend — "Aplicar paquete" con preview

**Files:**
- Modify: `frontend-v2/src/modules/paquetes-modulos/types/paqueteModuloTypes.ts`
- Modify: `frontend-v2/src/modules/paquetes-modulos/hooks/usePaquetesModulos.ts`
- Modify: `frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx`
- Test: `frontend-v2/tests/e2e/empresas-paquetes.spec.ts` (nuevo)

**Interfaces:**
- Consumes: `POST /paquetes-modulos/:id/preview` → `PreviewAplicacion` (Task 4); `useAplicarPaquete(id)` ya existe.
- Produces: `PreviewAplicacion` type + `usePreviewPaquete(idPaquete)`.

- [ ] **Step 1: Escribir test e2e que falla**

Nuevo archivo `frontend-v2/tests/e2e/empresas-paquetes.spec.ts`. Reutiliza el helper `loginMaster` del spec hermano (cópialo, `E2E_MASTER_PASS` de `.env.e2e`) y las mismas rutas mockeadas que el test de alta (`/master/corporativos/1`, `/master/corporativos/1/empresas` con `paquetes` en la fila, `/paquetes-modulos`, `/tipos-sector/select`). Añade:

- `POST /api/v1/paquetes-modulos/2/preview` → captura `previewBody`, devuelve `data: { paquete: 'ESTANDAR', empresa: 1, activos_hoy: ['PRENOMINA'], nuevos: ['DISPOSITIVOS'], ya_activos: ['PRENOMINA'], a_desactivar: ['NOMINA_FISCAL'], bloqueados_por_reglas: [] }`.
- `POST /api/v1/paquetes-modulos/2/aplicar` → captura `applyBody`, devuelve éxito.

Flujo: login → `/master-corporativos/1?tab=empresas` → clic en el botón `Aplicar paquete` de la fila → elegir `Estándar` → esperar que aparezca el preview con las secciones `Se activarán`, `Ya están activos`, `Las reglas desactivarán` → clic `Confirmar aplicación`.

```ts
await expect.poll(() => previewBody).toEqual({ id_empresa: 1 });
await expect(page.getByText('DISPOSITIVOS').first()).toBeVisible();
await expect(page.getByText('NOMINA_FISCAL').first()).toBeVisible();
await expect.poll(() => applyBody).toEqual({ id_empresa: 1 });
```

- [ ] **Step 2: Ejecutar test y verificar que falla**

Run: `cd frontend-v2 && npx playwright test tests/e2e/empresas-paquetes.spec.ts`
Expected: FAIL — no existe el botón `Aplicar paquete`.

- [ ] **Step 3: Implementar type, hook y modal**

1. `paqueteModuloTypes.ts`:

```ts
export interface PreviewAplicacion {
  paquete: string;
  empresa: number;
  activos_hoy: string[];
  nuevos: string[];
  ya_activos: string[];
  a_desactivar: string[];
  bloqueados_por_reglas: string[];
}
```

2. `usePaquetesModulos.ts` — es POST con body ⇒ mutación:

```ts
export function usePreviewPaquete(idPaquete: number) {
  return useMutation<ApiResponseBody<PreviewAplicacion>, ApiRequestError, { id_empresa: number }>({
    mutationFn: (data) => api.post<PreviewAplicacion>(`/paquetes-modulos/${idPaquete}/preview`, data),
  });
}
```

3. `EmpresasTab.tsx` — en la sección de configuración de `EmpresaRow`, junto al botón `Eliminar`, añadir `Aplicar paquete`. Abre un modal (`useState` con `paqueteAplicarSel: number | null`) que lista `paquetes` (ya cargado arriba, pásalo como prop a `EmpresaRow`). Al elegir un paquete llama `usePreviewPaquete(id)` con `{ id_empresa }` y renderiza las listas:
   - `nuevos` → "Se activarán"
   - `ya_activos` → "Ya están activos"
   - `a_desactivar` → "Las reglas desactivarán"
   - `bloqueados_por_reglas` → "Bloqueados por reglas" (solo si tiene filas)
   - Botón `Confirmar aplicación` → `useAplicarPaquete(id)` con `{ id_empresa }`.

4. **Invalidación obligatoria:** `useAplicarPaquete` solo invalida `QUERY_KEYS.PAQUETES_MODULOS`, así que tras el éxito añade `await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MASTER })` para refrescar los badges de la fila. Si no, el badge no cambia.

5. Errores de preview (p. ej. goberanza) → `toast.error` con `err.response.data.message`, sin cerrar el modal.

- [ ] **Step 4: Ejecutar test y verificar que pasa**

Run: `cd frontend-v2 && npx playwright test tests/e2e/empresas-paquetes.spec.ts`
Expected: PASS. Además `cd frontend-v2 && npx tsc -b` → PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-v2/src/modules/paquetes-modulos/types/paqueteModuloTypes.ts frontend-v2/src/modules/paquetes-modulos/hooks/usePaquetesModulos.ts frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx frontend-v2/tests/e2e/empresas-paquetes.spec.ts
git commit -m "feat(master): apply package with preview modal"
```

---

### Task 8: Frontend — toggles en "Ajustes avanzados"

**Files:**
- Modify: `frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx` (sección expandida de `EmpresaRow`)
- Test: `frontend-v2/tests/e2e/empresas-paquetes.spec.ts`

**Interfaces:**
- Consumes: la sección expandida existente (línea ~430: contador + `Recalcular` + `ModuleCategorySection`).
- Produces: los toggles individuales quedan tras un colapsable `Ajustes avanzados`; el contador y `Recalcular` siguen visibles siempre.

- [ ] **Step 1: Escribir test e2e que falla**

Añadir al mismo spec:

```ts
test('los toggles individuales quedan en Ajustes avanzados', async ({ page }) => {
  // mismo setup de mocks que el test anterior, fila con 1 empresa
  await loginMaster(page);
  await page.goto('/master-corporativos/1?tab=empresas');
  await page.getByRole('button', { name: 'Mostrar módulos' }).click();

  await expect(page.getByText('Gestión de Módulos')).toBeVisible();
  await expect(page.getByRole('switch')).toHaveCount(0);          // ocultos por defecto

  await page.getByRole('button', { name: 'Ajustes avanzados' }).click();
  await expect(page.getByRole('switch').first()).toBeVisible();
});
```

- [ ] **Step 2: Ejecutar test y verificar que falla**

Run: `cd frontend-v2 && npx playwright test tests/e2e/empresas-paquetes.spec.ts`
Expected: FAIL — no existe el botón `Ajustes avanzados`.

- [ ] **Step 3: Implementar el colapsable**

En la sección expandida, mantener arriba el header (`Gestión de Módulos`, badge contador, botón `Recalcular`) y envolver SOLO el `div` que itera `modulosPorCategoria` con `ModuleCategorySection`:

```tsx
const [showAdvanced, setShowAdvanced] = useState(false);
...
<button type="button" onClick={() => setShowAdvanced((v) => !v)}
  className="text-xs font-semibold text-slate-400 hover:text-white flex items-center gap-1.5"
  aria-expanded={showAdvanced}>
  Ajustes avanzados <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
</button>

{showAdvanced && (
  <div className="space-y-3">
    {modulosPorCategoria.map(([categoria, items]) => (
      <ModuleCategorySection key={categoria} categoria={categoria} items={items}
        onToggle={onToggleModulo} isPending={isPending}
        modulosLoading={modulosLoading} onSetModulosLoading={setModulosLoading} />
    ))}
  </div>
)}
```

No mover el contador ni `Recalcular` (spec: "no desaparecen").

- [ ] **Step 4: Ejecutar test y verificar que pasa**

Run: `cd frontend-v2 && npx playwright test tests/e2e/empresas-paquetes.spec.ts && npx tsc -b`
Expected: PASS (ambos tests del spec + tsc limpio).

- [ ] **Step 5: Commit**

```bash
git add frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx frontend-v2/tests/e2e/empresas-paquetes.spec.ts
git commit -m "feat(master): move individual module toggles to advanced settings"
```

---

### Task 9: Documentación

**Files:**
- Modify: `docs/13-REGLAS-API.md`
- Modify: `docs/11-REGLAS-DE-NEGOCIO.md`
- Modify: `CHANGELOG.md`

**Interfaces:**
- Consumes: endpoints nuevos/modificados de las Tasks 3-5.

- [ ] **Step 1: Escribir el test de regeneración que falla**

Run: `cd mezclas && npm run generate:endpoints && npm run sync:docs`
Expected: FAIL o `In sync: false` — `POST /api/v1/paquetes-modulos/:id/preview` no está documentado.

- [ ] **Step 2: Verificar el fallo**

Mismo comando. Leer la salida.

- [ ] **Step 3: Actualizar los 3 docs**

- `docs/13-REGLAS-API.md`: documentar `POST /api/v1/paquetes-modulos/:id/preview` (body `{ id_empresa }`, respuesta `PreviewAplicacion`), el `ids_paquetes`/`tipo_nomina`/`tipos_sector` de `POST /api/v1/master/empresas`, y los campos nuevos `paquetes`/`areas_produccion` de `GET /api/v1/master/corporativos/:id/empresas`.
- `docs/11-REGLAS-DE-NEGOCIO.md`: `BASE` se aplica automáticamente a toda empresa nueva; paquetes funcionales `BASE`/`ASISTENCIA`/`PRODUCCION`/`NOMINA`; las reglas de `tipo_sector` solo aplican con `areas_produccion > 0`.
- `CHANGELOG.md`: entrada nueva bajo `[Unreleased]` con los 5 cambios de la Fase 2.

- [ ] **Step 4: Verificar que pasa**

Run: `cd mezclas && npm run generate:endpoints && npm run sync:docs`
Expected: `In sync: true`.

- [ ] **Step 5: Commit**

```bash
git add docs/13-REGLAS-API.md docs/11-REGLAS-DE-NEGOCIO.md CHANGELOG.md
git commit -m "docs: document package preview, functional catalog and company list fields"
```

---

## Self-Review

- **Cobertura del spec:** catálogo objetivo → Task 1; `BASE` automático → Task 2; "preview de módulos nuevos, ya activos y que se desactivarán" (Task 7 del Fase 1) → Tasks 3-4 + 7; "badges de paquetes" → Tasks 5-6; "toggles en Ajustes avanzados" → Task 8; docs/cierre → Task 9. Sin huecos.
- **Orden de tipos/ firmas:** `PreviewAplicacion` se define en Task 7 (frontend) y en la interfaz de Task 3 (backend) con los mismos 7 campos; `previsualizarAplicacion(id_paquete, id_empresa, logContext)` es idéntica en Task 3 (service) y Task 4 (controller). `paquetes`/`areas_produccion` nacen en Task 5 (backend) y se consumen en Task 6 (frontend).
- **Dependencias:** Task 4 consume Task 3; Task 2 consume Task 1 (para que `BASE` exista); Task 6 consume Task 5; Task 7 consume Task 4; Task 9 consume 3-5. Ninguna tarea consume algo que su predecesora no Produce.
- **Review Focus con test:** las 6 líneas tienen dueño — solo-lectura (T3 test 1), bloqueados (T3 test 2), gobernanza (T3 test 3), áreas/paquetes distintos (T5 test), Ajustes avanzados (T8 e2e), y `a_desactivar` disjunto de `ya_activos` (T3 test 1).
- **Proporción:** los bloques de código son SQL de seed, firmas y tests; los cuerpos de `previsualizarAplicacion` y del colapsable quedan descritos por pasos, no transcritos.
