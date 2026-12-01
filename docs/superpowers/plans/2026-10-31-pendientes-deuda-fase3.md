# Pendientes y deuda conocida — Fase 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar la deuda conocida de la sesión: eliminar el 500 intermitente `ERR_ERL_DOUBLE_COUNT`, que `sync:docs` detecte rutas nuevas sin documentar, entregar la "reaplicación con diff" de paquetes, documentar los hotfixes y dejar operativa la limpieza de residuos E2E, el flood de conexiones idle de la DB y el reindex de codebase-memory.

**Architecture:** Dos capas de rate limiting (global `/api` en `server.mjs` + por ruta) hoy comparten los **mismos singleton instances** de `createLimiter`, lo que dispara la validación `singleCount` de express-rate-limit (500). La solución: instancias propias con `prefix` propio para el wrapper global. El diff de reaplicación se apoya en lo ya construido: `previsualizarAplicacion` (read-only) + `AplicarPaqueteModal` existente; solo falta el listado `empresa → paquete` y su UI. `sync:docs` gana un escaneo de rutas de código contra un baseline commiteado.

**Tech Stack:** Node.js ESM, Express, PostgreSQL 17, Sequelize 6, Zod, React 19, TypeScript, Vite, TanStack Query, Playwright, Jest, express-rate-limit v7 + rate-limit-redis.

**Spec:** este documento (sección Contexto y decisiones) + `docs/superpowers/plans/2026-10-29-paquetes-modulos-fase2.md` (Fase 2, ejecutada) que define el catálogo de paquetes y las reglas de negocio vigentes.

## Contexto y decisiones (Fase 3)

Lista de pendientes acordada en sesión 2026-10-31, con mi decisión para cada uno:

1. **`ERR_ERL_DOUBLE_COUNT`** — causa raíz verificada en código: `server.mjs:312-322` aplica `writeRateLimit`/`readRateLimit` (singletons, `rateLimitMiddleware.js:215/231`) a toda request `/api`, y rutas de módulo vuelven a montar **la misma instancia** (`nomina.routes.js:100,108`, `modulos.routes.js:151,190`, `datos_fiscales`, `_template`). Misma instancia 2× en una request → la validación de express-rate-limit lanza → 500 (clave observada `user:5` = usuario autenticado). `server.mjs:310` ya evitó el caso login/refresh, pero no el de rutas de módulo.
   **Decisión:** instancias nuevas SOLO para el wrapper global (`apiReadRateLimit`/`apiWriteRateLimit`) con `prefix` propio; ni quitar la capa global ni quitar las de ruta.
2. **Docs sin hotfixes** → `CHANGELOG.md` (13/11 no cambian: sin endpoints nuevos en esta tanda).
3. **`NOMINA`** → **non-goal** de este plan: se queda en `PRENOMINA` (Ruling Fase 2) hasta que negocio confirme módulos de entrada.
4. **Reaplicación con diff** → nuevo `GET /paquetes-modulos/:id/empresas` + sección en el detalle con "Ver impacto" (usa `usePreviewPaquete`, read-only) y "Reaplicar" (reutiliza `AplicarPaqueteModal` ya existente). No se duplica UI ni se propaga nada al editar un paquete.
5. **`sync:docs` ciego** → el script solo compara `src/modules/registry.js` (paths base) contra `docs/13-REGLAS-API.md`: una ruta **nueva dentro de un módulo ya montado** nunca se entera. **Decisión:** escanear rutas reales (`src/modules/**/routes/*.routes.js`), compararlas contra `scripts/verify/routes-baseline.json` y contra lo documentado en doc13; una ruta nueva sin documentar ni actualizar baseline → exit 1.
6. **Residuos E2E** → paso operativo con `scripts/maintenance/db/cleanup-dev-data.mjs`. **Requiere confirmación explícita antes de ejecutar** (borra datos).
7. **Flood de conexiones idle (max_connections=100)** → `idle_session_timeout = '30min'` vía `ALTER SYSTEM` + reload. **Decisión:** paso operativo, NO migración (el runner puede envolver el archivo en transacción y `ALTER SYSTEM` no gusta en bloque de transacción; persiste en `postgresql.auto.conf` del volumen del container). Si recreás el container, repetir el paso. Valor 30min = alivia el flood de los ~60 `crystaldba/postgres-mcp` sin tumbar la pool de la app en dev.
8. **codebase-memory desactualizado** → reindex de los dos proyectos (verificación con `index_status`).
9. **Producción** → **non-goal**: no existe; al crearla, `npm run migrate` con el `.env` ya corregido (5433) aplica las 167 migraciones sin overrides.

**Non-goals:** podar/eliminar contenedores `crystaldba/postgres-mcp` (herramienta tuya — queda como oferta aparte, no como task); contenido extra del paquete `NOMINA`; auditoría a11y/responsive (Ruling Fase 2); crear producción.

**Orden recomendado:** Task 1 primero (contamina dev y e2e mientras exista); el resto son independientes entre sí.

## Global Constraints

- No usar `mezclas/`, `src/models/`, `BaseValidator`, `jsonwebtoken`.
- Rutas canónicas: `src/modules/{mod}/`, `src/schema/`, `sql/migrations/`, `frontend-v2/`.
- Auth con `jose`; env con `envs.VAR`; errores con `CustomError` (`ValidationError`, `NotFoundError`, etc.).
- Transacciones con `DbHelper.withTransaction()`; `empresa_modulos` es la única fuente runtime.
- No asignar módulos categoría `SISTEMA` ni RBAC `MASTERS`/`SISTEMA` a tenants; soft delete con `activo = 0`.
- TDD: test rojo antes que código; gates de cierre: `npm test` (unit), `npm run test:integration` (SQL real), `cd frontend-v2 && npx tsc -b && npm run lint`, `npx playwright test`.
- Credenciales DB: `.env` y `.env.test` ya apuntan a `localhost:5433` con el password vigente — **no** imprimir ni editar passwords en el plan ni en commits.

## Review Focus

- **Rate limiting sin pérdida de protección:** tras separar instancias, una escritura autenticada debe seguir contando en la capa global Y en la de ruta (distintos contadores) — Task 1 test: `api*RateLimit` definidas y `not.toBe` sus pares de ruta.
- **Prefix aislado:** si la instancia global compartiera el prefix `:rl:` de ruta, los contadores por usuario se sumarían y los límites de ruta se dispararían con writes ajenos — Task 1: los argumentos copiados deben llevar `prefix: ':rl:api-read:'` / `':rl:api-write:'` (revisado en code review + test de definición).
- **`sync:docs` sin falsos positivos ni silencio:** ruta nueva sin documentar → exit 1; baseline regenerado sobre el árbol actual → exit 0 — Task 2 test con fixtures puras.
- **Reaplicación no expone basura:** `GET /:id/empresas` excluye empresas soft-dead y paquetes inactivos, y la ruta no pisa `GET /:id` (dos segmentos) — Task 3 test de service (paquete inexistente → `NotFoundError`) + revisión de orden de rutas.
- **Impacto read-only:** el modal "Ver impacto" no debe escribir nada ni tragar errores de validación (gobernanza/dependencias del preview) — Task 4 e2e: secciones visibles y error de preview renderizado si el mock responde 400.
- **`idle_session_timeout` solo afecta idle:** conexiones activas no se cortan; se acepta el riesgo de que una pool dormida >30min pueda devolver un socket muerto (el siguiente query falla una vez y el pool lo descarta) — Task 7 lo deja anotado con el comando de reversión.

---

### Task 1: Eliminar ERR_ERL_DOUBLE_COUNT (500 intermitente)

**Files:**
- Modify: `mezclas/src/middlewares/rateLimitMiddleware.js:215-247` (nuevos exports tras `writeRateLimit`)
- Modify: `mezclas/src/server/server.mjs:21` (import) y `:321` (uso)
- Test: `mezclas/src/middlewares/__tests__/rateLimitMiddleware.test.js`

**Interfaces:**
- Produces: `apiReadRateLimit` y `apiWriteRateLimit` (middlewares Express `(req, res, next)`) creados con `createLimiter` **copiando literalmente los argumentos** de `readRateLimit` (líneas 215-230) y `writeRateLimit` (231-247) y añadiendo `prefix: ':rl:api-read:'` y `prefix: ':rl:api-write:'` respectivamente.

- [ ] **Step 1: Escribir el test que falla**

Añade al `describe` existente (sigue el patrón de import con `await import('../rateLimitMiddleware.js')` y los fixtures `req`/`res` que ya usa el archivo):

```js
it('el limiter global del wrapper /api no comparte instancia con el de ruta', async () => {
  const { readRateLimit, writeRateLimit, apiReadRateLimit, apiWriteRateLimit } =
    await import('../rateLimitMiddleware.js')
  expect(apiReadRateLimit).toBeDefined()
  expect(apiWriteRateLimit).toBeDefined()
  expect(apiReadRateLimit).not.toBe(readRateLimit)
  expect(apiWriteRateLimit).not.toBe(writeRateLimit)
})

it('dos instancias distintas atienden la misma request sin ERR_ERL_DOUBLE_COUNT', async () => {
  const { createLimiter } = await import('../rateLimitMiddleware.js')
  const a = createLimiter({ windowMs: 60000, max: 10, message: { error: 'x', code: 'X' } })
  const b = createLimiter({ windowMs: 60000, max: 10, prefix: ':rl:api:', message: { error: 'x', code: 'X' } })
  const nextA = jest.fn()
  const nextB = jest.fn()
  await a(req, res, nextA)   // usa los fixtures req/res del propio archivo
  await b(req, res, nextB)
  expect(nextA).toHaveBeenCalledTimes(1)
  expect(nextB).toHaveBeenCalledTimes(1)
})
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `cd mezclas && node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js --runTestsByPath src/middlewares/__tests__/rateLimitMiddleware.test.js --runInBand`
Expected: FAIL — `apiReadRateLimit`/`apiWriteRateLimit` `undefined`.

- [ ] **Step 3: Implementar los exports nuevos y rewirear el wrapper**

En `rateLimitMiddleware.js`, tras el bloque de `writeRateLimit`:

```js
// Instancias PROPIAS para el wrapper global /api (server.mjs). Reutilizar los
// singletons de ruta hacía pasar la MISMA request dos veces por la MISMA
// instancia → express-rate-limit ERR_ERL_DOUBLE_COUNT → 500.
// Prefix distinto: si compartieran ':rl:' los contadores por usuario se sumarían
// y los límites de ruta se dispararían con escrituras de otros módulos.
export const apiReadRateLimit = createLimiter({ /* copia literal de readRateLimit (215-230) + prefix */ prefix: ':rl:api-read:' })
export const apiWriteRateLimit = createLimiter({ /* copia literal de writeRateLimit (231-247) + prefix */ prefix: ':rl:api-write:' })
```

En `server.mjs`: importar la pareja nueva junto a la línea 21 y cambiar la línea 321 a:

```js
return isWriteMethod ? apiWriteRateLimit(req, res, next) : apiReadRateLimit(req, res, next)
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: mismo comando del Step 2.
Expected: PASS. Luego `cd mezclas && npm run lint` → exit 0.

- [ ] **Step 5: Commit**

```bash
git add mezclas/src/middlewares/rateLimitMiddleware.js mezclas/src/server/server.mjs mezclas/src/middlewares/__tests__/rateLimitMiddleware.test.js
git commit -m "fix(rate-limit): separate global /api limiter instances from route limiters"
```

---

### Task 2: `sync:docs` detecta rutas nuevas sin documentar

**Files:**
- Modify: `mezclas/scripts/verify/sync-docs-registry.mjs`
- Create: `mezclas/scripts/verify/routes-baseline.json` (generado por el flag)
- Test: `mezclas/src/__tests__/unit/sync-docs-routes.test.js`

**Interfaces:**
- Produces: `scanCodeRoutes(root: string): string[]` — rutas como `"POST /api/v1/usuarios/login"`.
- Produces: `compareRoutes({ codeRoutes, baseline, documented }): { missingInDocs: string[], staleInBaseline: string[], ok: boolean }` (pura, testeable con arrays).
- `documented` = misma extracción que ya usa el script sobre `docs/13-REGLAS-API.md` (`/(?:GET|POST|PUT|PATCH|DELETE)\s+(\/api\/v1\/\S+)/` + `normalizePath`), normalizada a `METODO ruta` con un espacio.
- `scanCodeRoutes` = para cada `src/modules/<folder>/routes/*.routes.js`, regex sobre `router.(get|post|put|patch|delete)(?:<[^>]+>)?\(\s*'([^']+)'` y sobre `router.route\('([^']+)'\)`; el mount se resuelve emparejando `registry.js`: `import { create<Nombre> } from './modules/<folder>/index.js'` con `{ path: '<mount>', factory: create<Nombre> }` (por identificador de factory, no por posición).

- [ ] **Step 1: Escribir el test que falla**

```js
import { describe, it, expect } from '@jest/globals'
const { compareRoutes } = await import('../../scripts/verify/sync-docs-registry.mjs')

describe('sync-docs: rutas de código vs baseline vs docs', () => {
  it('ruta nueva ni documentada ni en baseline → no ok', () => {
    const r = compareRoutes({ codeRoutes: ['POST /api/v1/x/nuevo'], baseline: [], documented: [] })
    expect(r.ok).toBe(false)
    expect(r.missingInDocs).toEqual(['POST /api/v1/x/nuevo'])
  })
  it('ruta eliminada del código pero en baseline → stale', () => {
    const r = compareRoutes({ codeRoutes: [], baseline: ['GET /api/v1/x/viejo'], documented: [] })
    expect(r.ok).toBe(false)
    expect(r.staleInBaseline).toEqual(['GET /api/v1/x/viejo'])
  })
  it('ruta documentada en doc13 → ok sin tocar baseline', () => {
    const r = compareRoutes({ codeRoutes: ['POST /api/v1/x/nuevo'], baseline: [], documented: ['POST /api/v1/x/nuevo'] })
    expect(r.ok).toBe(true)
  })
})
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `cd mezclas && node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js --runTestsByPath src/__tests__/unit/sync-docs-routes.test.js --runInBand`
Expected: FAIL — `compareRoutes is not a function` (no está exportada aún).

- [ ] **Step 3: Implementar `scanCodeRoutes` + `compareRoutes` + CLI**

En `sync-docs-registry.mjs`: exportar las dos funciones con la especificación de Interfaces; en el CLI añadir `--update-baseline` (escribe `routes-baseline.json` con las rutas escaneadas) y, sin flag, sumar el resultado nuevo al `exit` (`ok && inSync`). Mantener intacta la validación registry/doc13 existente.

- [ ] **Step 4: Generar baseline y verificar el árbol actual**

Run: `cd mezclas && node scripts/verify/sync-docs-registry.mjs --update-baseline && npm run sync:docs`
Expected: baseline creado; `In sync: true` y exit 0.

- [ ] **Step 5: Ejecutar test y verificar que pasa**

Run: mismo comando del Step 2.
Expected: PASS (3/3). Luego `npm run lint` → 0.

- [ ] **Step 6: Commit**

```bash
git add mezclas/scripts/verify/sync-docs-registry.mjs mezclas/scripts/verify/routes-baseline.json mezclas/src/__tests__/unit/sync-docs-routes.test.js
git commit -m "feat(docs): fail sync:docs on new undocumented routes"
```

---

### Task 3: Reaplicación con diff — backend (`GET /:id/empresas`)

**Files:**
- Modify: `mezclas/src/modules/paquetes-modulos/repositories/PaqueteModuloRepository.js` (tras `historialEmpresa`, línea 343)
- Modify: `mezclas/src/modules/paquetes-modulos/services/PaqueteModuloService.js` (tras `previsualizarAplicacion`)
- Modify: `mezclas/src/modules/paquetes-modulos/controllers/PaqueteModuloController.js`
- Modify: `mezclas/src/modules/paquetes-modulos/routes/paquetes-modulos.routes.js` (junto al bloque `historial`, línea 341)
- Test: `mezclas/src/modules/paquetes-modulos/test/PaqueteModuloService.test.js` y `.../PaqueteModuloController.test.js`

**Interfaces:**
- Produces: `PaqueteModuloRepository.findEmpresasByPaquete(id_paquete: number) → Promise<Array<{ id_empresa, nombre_empresa, tipo_nomina, aplicado_en, aplicado_por }>>`
- Produces: `PaqueteModuloService.empresasConPaquete(id_paquete: number, logContext?: object) → Promise<…misma forma…>` (lanza `NotFoundError('Paquete no encontrado')`)
- Produces: `GET /api/v1/paquetes-modulos/:id/empresas` → `{ success: true, data: [...] }`, permiso `paquetes_modulos READ`.

- [ ] **Step 1: Escribir los tests que fallan**

En `PaqueteModuloService.test.js` (bloque del service, mockeando repository):

```js
describe('empresasConPaquete', () => {
  it('lanza NotFoundError si el paquete no existe', async () => {
    repository.findById.mockResolvedValue(null)
    await expect(service.empresasConPaquete(1, {})).rejects.toThrow(NotFoundError)
  })
  it('devuelve las empresas que aplicaron el paquete', async () => {
    repository.findById.mockResolvedValue({ id_paquete: 1, clave: 'BASE', activo: true })
    repository.findEmpresasByPaquete.mockResolvedValue([{ id_empresa: 44, nombre_empresa: 'E', tipo_nomina: 'PRENOMINA', aplicado_en: '2026-10-31', aplicado_por: 1 }])
    const r = await service.empresasConPaquete(1, {})
    expect(r).toHaveLength(1)
    expect(repository.findEmpresasByPaquete).toHaveBeenCalledWith(1)
  })
})
```

En `PaqueteModuloController.test.js`, mismo estilo que el de `previsualizarAplicacion` (path `id` → primer arg numérico):

```js
it('empresasConPaquete: pasa id_paquete numérico y responde data', async () => {
  const service = { empresasConPaquete: jest.fn().mockResolvedValue([{ id_empresa: 44 }]) }
  const controller = new PaqueteModuloController(service)
  const req = { params: { id: '10' }, user: { id: 1 }, logger: { info: jest.fn(), error: jest.fn() }, correlationId: 'test', scope: {} }
  const res = { json: jest.fn() }
  await controller.empresasConPaquete(req, res)
  expect(service.empresasConPaquete).toHaveBeenCalledWith(10, expect.any(Object))
  expect(res.json).toHaveBeenCalledWith({ success: true, data: [{ id_empresa: 44 }] })
})
```

Añade `findEmpresasByPaquete: jest.fn()` al mock de `repository` (y `.mockResolvedValue([])` en el `beforeEach` que comparte).

- [ ] **Step 2: Ejecutar y verificar que fallan**

Run: `cd mezclas && node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js --runTestsByPath src/modules/paquetes-modulos/test/PaqueteModuloService.test.js src/modules/paquetes-modulos/test/PaqueteModuloController.test.js --runInBand`
Expected: FAIL — `empresasConPaquete is not a function` (service y controller).

- [ ] **Step 3: Implementar repository, service, controller y ruta**

Repository:

```js
async findEmpresasByPaquete(id_paquete) {
  const sql = `
    SELECT e.id_empresa, e.nombre_empresa, e.tipo_nomina, ep.aplicado_en, ep.aplicado_por
    FROM empresa_paquete ep
    JOIN empresas e ON e.id_empresa = ep.id_empresa
    WHERE ep.id_paquete = :pid AND ep.activo = 1 AND e.activo = 1
    ORDER BY ep.aplicado_en DESC
  `
  return await getSequelize().query(sql, { replacements: { pid: id_paquete }, type: QueryTypes.SELECT })
}
```

Service (tras `previsualizarAplicacion`, mismo patrón `withLogging`):

```js
async empresasConPaquete(id_paquete, _logContext = {}) {
  return await this.withLogging('EMPRESAS_CON_PAQUETE', async () => {
    const paquete = await this.repository.findById(id_paquete)
    if (!paquete) throw new NotFoundError('Paquete no encontrado')
    return await this.repository.findEmpresasByPaquete(id_paquete)
  }, _logContext)
}
```

Controller (misma forma de clase-property que `aplicarAEmpresa`):

```js
empresasConPaquete = this.withLogging('EMPRESAS_CON_PAQUETE', async (req, res, _logContext) => {
  const empresas = await this.service.empresasConPaquete(Number(req.params.id), _logContext)
  res.json({ success: true, data: empresas })
})
```

Ruta (antes del bloque `/historial/:id_empresa`; no pisa `GET /:id` porque esa ruta tiene un solo segmento):

```js
router.get('/:id/empresas',
  validateRequest(IdParamDTO),
  permissionMiddleware('paquetes_modulos', 'READ', permissionService),
  asyncHandler(controller.empresasConPaquete.bind(controller))
)
```

- [ ] **Step 4: Ejecutar y verificar que pasan**

Run: mismo comando del Step 2.
Expected: PASS. Luego `cd mezclas && npm run lint` → 0.

- [ ] **Step 5: Commit**

```bash
git add mezclas/src/modules/paquetes-modulos/repositories/PaqueteModuloRepository.js mezclas/src/modules/paquetes-modulos/services/PaqueteModuloService.js mezclas/src/modules/paquetes-modulos/controllers/PaqueteModuloController.js mezclas/src/modules/paquetes-modulos/routes/paquetes-modulos.routes.js mezclas/src/modules/paquetes-modulos/test/PaqueteModuloService.test.js mezclas/src/modules/paquetes-modulos/test/PaqueteModuloController.test.js
git commit -m "feat(paquetes): list companies that applied a package"
```

---

### Task 4: Reaplicación con diff — frontend (impacto + reaplicar)

**Files:**
- Create: `frontend-v2/src/modules/paquetes-modulos/components/PreviewLists.tsx`
- Modify: `frontend-v2/src/modules/paquetes-modulos/types/paqueteModuloTypes.ts`
- Modify: `frontend-v2/src/modules/paquetes-modulos/hooks/usePaquetesModulos.ts`
- Modify: `frontend-v2/src/modules/paquetes-modulos/pages/PaqueteModuloDetailPage.tsx` (sección nueva tras "Historial de Aplicaciones", línea 154)
- Modify: `frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx` (reemplaza su `PreviewList` local por el componente compartido)
- Test: `frontend-v2/tests/e2e/paquetes-modulos.spec.ts`

**Interfaces:**
- Consumes: `GET /paquetes-modulos/:id/empresas` (Task 3) y `usePreviewPaquete()` existente (variables `{ id_paquete, id_empresa }`).
- Produces: `type EmpresaDelPaquete = { id_empresa: number; nombre_empresa: string; tipo_nomina: 'PRENOMINA' | 'NOMINA_FISCAL' | null; aplicado_en: string; aplicado_por: number | null }`
- Produces: `useEmpresasDelPaquete(idPaquete: number, enabled?: boolean)` → `ApiResponseBody<EmpresaDelPaquete[]>`
- Produces: componente `PreviewLists({ preview }: { preview: PreviewAplicacion })` que renderiza las 4 secciones con los **mismos títulos exactos** que hoy: `Se activarán`, `Ya están activos`, `Las reglas desactivarán`, `Bloqueados por reglas` (solo si tiene filas) — el e2e de `empresas-paquetes.spec.ts` depende de esos textos.

- [ ] **Step 1: Escribir el test e2e que falla**

Nuevo test en `tests/e2e/paquetes-modulos.spec.ts` (reutiliza el helper `loginMaster` y el patrón de `page.route` del archivo):

- Mock `GET /api/v1/paquetes-modulos/99` → `{ data: { id_paquete: 99, clave: 'BASICO', nombre: 'Básico', tipo: 'PRODUCCION', activo: true, modulos: [] } }`.
- Mock `GET /api/v1/paquetes-modulos/99/empresas` → `{ data: [{ id_empresa: 44, nombre_empresa: 'Empresa Diff', tipo_nomina: 'PRENOMINA', aplicado_en: '2026-10-31T00:00:00.000Z', aplicado_por: 1 }] }`.
- Mock `POST /api/v1/paquetes-modulos/99/preview` → `{ data: { paquete: 'BASICO', empresa: 44, activos_hoy: ['PRENOMINA'], nuevos: ['DISPOSITIVOS'], ya_activos: ['PRENOMINA'], a_desactivar: [], bloqueados_por_reglas: [] } }`.
- Flujo: login → `page.goto('/paquetes-modulos/99')` → `expect(page.getByText('Empresas con este paquete')).toBeVisible()` → `expect(page.getByText('Empresa Diff')).toBeVisible()` → clic `Ver impacto` → `expect(page.getByText('Se activarán')).toBeVisible()` y `expect(page.getByText('DISPOSITIVOS')).toBeVisible()`.

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `cd frontend-v2 && npx playwright test tests/e2e/paquetes-modulos.spec.ts -g "impacto" --retries=0`
Expected: FAIL — `Empresas con este paquete` no visible (timeout).

- [ ] **Step 3: Implementar type, hook, componente compartido y sección**

1. `paqueteModuloTypes.ts`: exportar `EmpresaDelPaquete` (forma de Interfaces).
2. `usePaquetesModulos.ts`:

```ts
export function useEmpresasDelPaquete(idPaquete: number, enabled = true) {
  return useQuery<ApiResponseBody<EmpresaDelPaquete[]>>({
    queryKey: [...QUERY_KEYS.PAQUETES_MODULOS, 'empresas', idPaquete] as const,
    queryFn: () => api.get<EmpresaDelPaquete[]>(`/paquetes-modulos/${idPaquete}/empresas`),
    enabled: enabled && !!idPaquete,
    staleTime: 30_000,
  });
}
```

3. `components/PreviewLists.tsx`: mover ahí la lógica de las 4 listas que hoy vive en `EmpresasTab.tsx` (función `PreviewList` + la composición de secciones), manteniendo títulos idénticos; `EmpresasTab.tsx` pasa a importarlo y borra su `PreviewList` local (el e2e de sectores/preview debe seguir verde).
4. `PaqueteModuloDetailPage.tsx`: bloque nuevo tras "Historial de Aplicaciones":
   - `const { data } = useEmpresasDelPaquete(paqueteId)` → heading `Empresas con este paquete ({n})`.
   - Por fila: `nombre_empresa`, badge de `tipo_nomina`, `aplicado_en` formateado, y dos botones:
     - **Ver impacto**: `useState<number | null>` + `usePreviewPaquete()` (mutate `{ id_paquete: paqueteId, id_empresa }` en `onError → toast.error(message)`); modal que renderiza `<PreviewLists preview={...} />` y spinner mientras `isPending`.
     - **Reaplicar**: abre el `AplicarPaqueteModal` ya existente (props `{ open, paqueteId, paqueteNombre, onClose }`).

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `cd frontend-v2 && npx playwright test tests/e2e/paquetes-modulos.spec.ts tests/e2e/empresas-paquetes.spec.ts --retries=0 && npx tsc -b && npm run lint`
Expected: todos PASS / exit 0 (los dos specs verdes = la extracción de `PreviewLists` no rompió el modal de EmpresasTab).

- [ ] **Step 5: Commit**

```bash
git add frontend-v2/src/modules/paquetes-modulos/components/PreviewLists.tsx frontend-v2/src/modules/paquetes-modulos/types/paqueteModuloTypes.ts frontend-v2/src/modules/paquetes-modulos/hooks/usePaquetesModulos.ts frontend-v2/src/modules/paquetes-modulos/pages/PaqueteModuloDetailPage.tsx frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx frontend-v2/tests/e2e/paquetes-modulos.spec.ts
git commit -m "feat(paquetes): impact and reapply from package detail"
```

---

### Task 5: CHANGELOG — tanda de hotfixes

**Files:**
- Modify: `mezclas/CHANGELOG.md` (bloque `## [Unreleased]`)

**Interfaces:**
- Consumes: commits ya en origin: `1b6a04a`, `6e43cdd`, `976bd8a`, `ce1313d`, `4e20f97`, `fe33c4e`, `c3d8647`.

- [ ] **Step 1: Añadir la entrada**

Bajo `[Unreleased]`, antes del bloque `Added (2026-10-30 paquetes por área — Fase 2)`, un `### Fixed (2026-10-30/31 — hallazgos de uso real)` con bullets para:

- Preview: `CASE` mezclaba `enum_modulos_sistema_categoria` con `varchar` → cast `::text` (500 en `POST /:id/preview`); ahora también valida paquete activo y dependencias (igual que aplicar).
- Aplicar: fan-out RBAC duplicaba mids en el bulk → `ON CONFLICT DO UPDATE command cannot affect row a second time` → `DISTINCT ON` en `findModulosByPaquete`.
- Alta de empresa: lecturas de `findEmpresaById`/`_getEmpresa`/`_getModulosActivosEmpresa` ahora comparten la transacción externa (antes: `Empresa no encontrada` en toda alta con paquete); el payload del alta omite `ids_paquetes`/`tipos_sector` vacíos (el DTO exige min 1).
- UI: picker de sectores sin recortar (panel inline dentro de la Card), `DELETE /master/corporativos/:id` muestra el motivo real del backend, StatPill de áreas usa el conteo real.
- Config/e2e: `.env` y `.env.test` → `localhost:5433` con credenciales vigentes; specs e2e herméticos.

- [ ] **Step 2: Verificar**

Run: `cd mezclas && grep -c "Fixed (2026-10-30/31" CHANGELOG.md && npm run sync:docs`
Expected: `1` y `In sync: true` (sin endpoints nuevos, el registro no cambia).

- [ ] **Step 3: Commit**

```bash
git add mezclas/CHANGELOG.md
git commit -m "docs: changelog for real-usage hotfix batch"
```

---

### Task 6 (operativo): Limpieza de residuos E2E — **requiere confirmación previa**

**Files:** ninguno (solo BD dev).

- [ ] **Step 1: Contar residuos**

Run: `docker exec agroface-postgres psql -U postgres -d agroface -c "SELECT count(*) FILTER (WHERE nombre_corporativo LIKE 'E2E%') AS corps_e2e, count(*) AS corps_total FROM corporativo;"`
Expected: conteos impresos (guardar para comparar).

- [ ] **Step 2: PARAR y pedir confirmación**

**Este paso borra datos de la BD dev. No ejecutar sin confirmación explícita del humano** (Auto-Clarity: borrado de datos). En el paso de confirmación mostrar los conteos del Step 1.

- [ ] **Step 3: Ejecutar la limpieza (tras la confirmación)**

Run: `cd mezclas && node --env-file=.env scripts/maintenance/db/cleanup-dev-data.mjs`
Expected: salida del script (idempotente; documentado en `saas-flow.spec.ts:8`).

- [ ] **Step 4: Verificar**

Run: repetir el comando del Step 1.
Expected: `corps_e2e` en 0 (o los residuos que el script cubra; si deja alguno, reportarlo y no tocar más).

---

### Task 7 (operativo): `idle_session_timeout = 30min` contra el flood de conexiones

**Files:** ninguno en el repo (configuración de instancia; persiste en `postgresql.auto.conf` del volumen del container).

**Decisión:** 30 minutos. Alivia el flood de los ~60 contenedores `crystaldba/postgres-mcp` (hoy llenan `max_connections=100` con 98 idle) sin cortar la pool de la app en una sesión de trabajo activa. Riesgo aceptado: una pool dormida >30min puede devolver un socket muerto (un query falla una vez y el pool lo descarta).

- [ ] **Step 1: Estado base**

Run: `docker exec agroface-postgres psql -U postgres -tAc "SELECT count(*) FROM pg_stat_activity WHERE state='idle'"`
Expected: número impreso (comparar en Step 4).

- [ ] **Step 2: Aplicar y recargar**

Run: `docker exec agroface-postgres psql -U postgres -c "ALTER SYSTEM SET idle_session_timeout = '30min'" && docker exec agroface-postgres psql -U postgres -c "SELECT pg_reload_conf()"`
Expected: `ALTER SYSTEM` + ` pg_reload_conf` (1 fila).

- [ ] **Step 3: Verificar el setting**

Run: `docker exec agroface-postgres psql -U postgres -tAc "SHOW idle_session_timeout"`
Expected: `30min`.

- [ ] **Step 4: Verificar efecto (mínimo 35 min después, o al final de la sesión)**

Run: repetir el Step 1.
Expected: caída de conexiones idle respecto al baseline (las idle >30min cerradas). Si no baja, reportar sin tocar nada más.

- [ ] **Step 5: Anotar reversión (sin ejecutarla)**

Comando de reversa, por si la app de develop se queja de sockets muertos:
`docker exec agroface-postgres psql -U postgres -c "ALTER SYSTEM RESET idle_session_timeout" && docker exec agroface-postgres psql -U postgres -c "SELECT pg_reload_conf()"`

---

### Task 8 (operativo): Reindex de codebase-memory

**Files:** ninguno en el repo.

- [ ] **Step 1: Encontrar la herramienta de indexado**

Run: `execute → search({ query: 'index reindex project', namespace: 'codebase-memory' })`
Expected: lista de tools; identificar la de indexado/reindexado (hay `index_status` y `list_projects` confirmados).

- [ ] **Step 2: Reindexar los dos proyectos**

Run: la tool de index para `C-Users-admin-Desktop-empresa-mezclas` y `C-Users-admin-Desktop-empresa-frontend-v2`.
Expected: indexado completado sin error.

- [ ] **Step 3: Verificar**

Run: `index_status` para ambos.
Expected: `status: ready` con conteo de nodos coherente (14386 / 8034 o superior por los cambios de Fase 2-3).

---

## Self-Review

- **Cobertura de la lista de pendientes:** 1→Task 1, 2→Task 5, 3→non-goal (decidido), 4→Tasks 3-4, 5→Task 2, 6→Task 6, 7→Task 7, 8→Task 8, 9→non-goal (decidido). 100% de la lista mapeada; poda de containers MCP queda como oferta fuera del plan.
- **Consistencia de tipos/nombres:** `EmpresaDelPaquete` y `useEmpresasDelPaquete` idénticos en Tasks 3-4; `empresasConPaquete(id_paquete, logContext)` idéntico en repository→service→controller→ruta; `apiReadRateLimit`/`apiWriteRateLimit` idénticos en export e import; títulos de `PreviewLists` idénticos a los que ya afirma el e2e existente.
- **TDD:** Tasks 1-4 tienen rojo verificable por import/falta de función (no por lógica dura de reproducir); Tasks 6-8 son operativos con verificación explícita y el de borrado queda puertado con confirmación obligatoria.
- **Proportión:** sin cuerpos de función transcritos de más; solo SQL, firmas, fixtures de test y comandos operativos.
