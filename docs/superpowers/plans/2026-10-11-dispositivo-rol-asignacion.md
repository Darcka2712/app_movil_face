# Asignación de Rol por Dispositivo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que cada dispositivo IoT lleve un rol específico (nivel `area_produccion`/`sector`, misma empresa) en lugar del rol fijo DISPOSITIVO, con validación server-side anti-escalada, UI de selección y arreglo de los formularios crear/editar que hoy están rotos.

**Architecture:** El backend ya es genérico — `checkDevicePermission(id_rol, ...)` valida cualquier `dispositivos.id_rol`. Solo falta: (1) exponer `id_rol` en el DTO, (2) validar nivel + pertenencia de empresa en `DispositivoService`, (3) selector de rol en frontend filtrado por `GET /roles`. La plantilla `DISPOSITIVO` (id_empresa NULL) sigue siendo el default y queda re-seleccionable vía `id_rol: null` (reset).

**Tech Stack:** Node ESM + Zod 4.4.3 + Sequelize 6 (backend), React 19 + TS + TanStack Query (frontend), Jest 29 (unit + integration), supertest.

## Global Constraints

- Windows PowerShell 5.1: NADA de `&&`, `||`, `head`, `||`. Encadenar con `; if ($?) { ... }`.
- Tests backend: `node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js <spec> --runInBand --forceExit` desde `C:\Users\admin\Desktop\empresa\mezclas`.
- Commit con hooks (secret-scan + docs sync + conformity + lint staged). NUNCA `--no-verify`.
- Prohibido: `jsonwebtoken`, `src/models/`, `BaseValidator`, prefijos `mezclas/` en imports. Auth `jose`, errores `CustomError`, DTO Zod.
- Cambios JS backend → reiniciar dev server (step final Task 4).
- Frontend: `npm run build` FALLA por 21 errores pre-existentes (13 en `permisos/`, 8 en `dispositivos/`) — gate es `npx tsc --noEmit`, NO build.
- Validation HTTP = 400 (`ValidationError extends CustomError(400)`).
- YAML/git messages en inglés convencional. Código/commits escritos normal (no caveman).
- Repo trabajo: backend `C:\Users\admin\Desktop\empresa\mezclas`, frontend `C:\Users\admin\Desktop\empresa\frontend-v2`. Planes en `C:\Users\admin\Desktop\empresa\docs\superpowers\plans\`.

## Hechos verificados (no re-investigar)

- `dispositivos.id_rol` FK NOT NULL → `roles.id_rol`, ON DELETE RESTRICT (schema/dispositivos.js).
- Rol plantilla: `id_rol=13, codigo_rol='DISPOSITIVO', nivel_acceso='sector', id_empresa=NULL` — pasa validación de nivel + es "global" (`id_empresa NULL` = permitido).
- Roles emp1 (nivel empresa): id 20; emp2: id 21. Roles área emp1 activos: ids 40+ (E2E). Roles emp2 activos: 22 (area), 24 (sector). Tests usan queries dinámicas, no hardcodean.
- `RolService.findAll` auto-scope `id_empresa = userContext.id_empresa` → el template DISPOSITIVO (id_empresa NULL) NO aparece en `GET /roles` para usuarios empresa → el frontend ofrece "Predeterminado" como opción con `value: ''` sin fetch.
- `RolService.findAll` pisa cualquier `nivel_acceso` de query con `Op.ne: master` → filtrado de nivel = client-side.
- Roles nivel `area/sector` se crean con auto-scope `id_empresa` del creador (RolService.js:105-107), y solo usuarios empresa pueden crearlos (`puedeAsignarNivel(empresa, area/sector)`). Corporativo NO (allowlist corporativo|empresa). → regla "misma empresa" es suficiente; no hace falta match por id_corporativo.
- tsc baseline (21 errores): 8 en dispositivos (CreatePage 48/51/51/52, EditPage 57/62/80/81) — `getAsignacionOptions`/`entidades`/`EntidadesDispositivo` sin importar + `.restriction` inexistente. 13 restantes en `permisos/` (FUERA de scope).
- Bugs reales en páginas: `DispositivoCreatePage` referencia `getAsignacionOptions(entidades,...)` sin importar/definir → submit crashea (ReferenceError) y `entidades` nunca se carga → creación UI rota. `DispositivoEditPage` idem imports. `getAsignacionOptions` mapea `tipo='area'` a `areasProduccion` cuando el backend resuelve `area → tabla areas` → options incorrectas.
- `updateDispositivoSchema` NO incluye `tipo_registro` (Zod lo strip) pero el EditPage lo envía y `DispositivoService.update` lo lee → edición de tipo_registro silenciosamente rota. Fix de 1 línea incluido.
- Estado git: pendiente sin commitear `src/modules/roles/services/RolService.js` + `src/modules/roles/test/RolService.test.js` (allowlist corporativo — trabajo previo ya verificado verde).
- `Shield` ya importado en DetailPage. Hooks `useAreasAdminSelect/useAreasProduccionSelect/useSectoresSelect` ya importados (sin usar) en CreatePage.

## File Structure

```
mezclas/
├── src/modules/dispositivos/
│   ├── dto/DispositivoDTO.js            # +id_rol (create/update), +tipo_registro (update)
│   ├── repositories/DispositivoRepository.js  # +getRolById()
│   ├── services/DispositivoService.js   # +_validateRolDispositivo(); wire create/update
│   ├── test/DispositivoService.test.js  # +9 tests rol
│   └── README.md                        # data model +id_rol
├── src/__tests__/integration/
│   └── dispositivos-crud-api.test.js    # +describe asignación de rol (4 casos)
frontend-v2/src/modules/dispositivos/
├── types/dispositivoTypes.ts            # +id_rol
├── constants/dispositivoConstants.ts    # +EntidadesDispositivo.areasAdmin, fix 'area'→areasAdmin,
│                                        #   +getRolesDispositivoOptions(), +campo id_rol en form
├── pages/DispositivoCreatePage.tsx      # fix imports/entidades (bug roto), +selector rol, -restriction
├── pages/DispositivoEditPage.tsx        # fix imports, +selector rol, flatten/submit id_rol, -restriction
└── pages/DispositivoDetailPage.tsx      # +fila "Rol"
```

Sin cambios: `src/modules/device/**` (consume `dispositivos.id_rol` vía `checkDevicePermission` — ya genérico), `authenticateDevice.js`, `permissionMiddleware.js`, schema, migraciones.

---

### Task 0: Commit del trabajo pendiente (RolService)

**Files:**
- Modify: ninguno (solo git)
- Verify: `src/modules/roles/services/RolService.js`, `src/modules/roles/test/RolService.test.js`

- [ ] **Step 1: Confirmar verde antes de commitear**

Run (workdir `mezclas`):
```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/modules/roles/test/RolService.test.js --runInBand --forceExit
```
Expected: PASS (37 tests).

- [ ] **Step 2: Commit**

```powershell
git add src/modules/roles/services/RolService.js src/modules/roles/test/RolService.test.js
git commit -m "feat(roles): corporativo can create corporativo/empresa level roles"
```
Expected: hook gates pass (secret-scan, docs, conformity, lint). Si falla → arreglar, nunca `--no-verify`.

---

### Task 1: Backend — validación de rol en dispositivo (TDD)

**Files:**
- Modify: `mezclas/src/modules/dispositivos/dto/DispositivoDTO.js`
- Modify: `mezclas/src/modules/dispositivos/repositories/DispositivoRepository.js`
- Modify: `mezclas/src/modules/dispositivos/services/DispositivoService.js`
- Test: `mezclas/src/modules/dispositivos/test/DispositivoService.test.js`

**Interfaces:**
- Consumes: `mockRepository.getDefaultRolId()` (ya existe, resuelve 12), `CustomError.ValidationError` (HTTP 400).
- Produces: `DispositivoRepository.getRolById(id_rol) → {id_rol, nivel_acceso, id_empresa, activo} | null`; `DispositivoService._validateRolDispositivo(idRol, idEmpresa) → void | throws ValidationError`; DTO acepta `id_rol?: number | null`.

- [ ] **Step 1: Escribir tests fallidos (unit)**

En `DispositivoService.test.js`, mockRepository — añadir al objeto literal (junto a `getDefaultRolId`):

```js
  getRolById: jest.fn().mockResolvedValue({ id_rol: 99, nivel_acceso: 'area_produccion', id_empresa: 1, activo: 1 })
```

Dentro de `describe('create')`, después del test cross-tenant (`'debe lanzar empresa fuera del scope...'`), añadir:

```js
    it('debe asignar id_rol validado cuando se envía', async () => {
      mockRepository.create.mockResolvedValue({ id_dispositivo: 1 })

      const result = await service.create({ ...validData, id_rol: 99 }, masterCtx)

      expect(result.success).toBe(true)
      expect(mockRepository.create).toHaveBeenCalledWith(expect.objectContaining({ id_rol: 99 }))
    })

    it('debe usar rol DISPOSITIVO por defecto cuando no se envía id_rol', async () => {
      mockRepository.create.mockResolvedValue({ id_dispositivo: 1 })

      await service.create(validData, masterCtx)

      expect(mockRepository.create).toHaveBeenCalledWith(expect.objectContaining({ id_rol: 12 }))
    })

    it('debe rechazar rol de nivel no permitido (empresa)', async () => {
      mockRepository.getRolById.mockResolvedValueOnce({ id_rol: 20, nivel_acceso: 'empresa', id_empresa: 1, activo: 1 })

      await expect(service.create({ ...validData, id_rol: 20 }, masterCtx)).rejects.toThrow(ValidationError)
    })

    it('debe rechazar rol de otra empresa (cross-tenant)', async () => {
      mockRepository.getRolById.mockResolvedValueOnce({ id_rol: 22, nivel_acceso: 'area_produccion', id_empresa: 2, activo: 1 })

      await expect(service.create({ ...validData, id_rol: 22 }, masterCtx)).rejects.toThrow(ValidationError)
    })

    it('debe rechazar rol inactivo', async () => {
      mockRepository.getRolById.mockResolvedValueOnce({ id_rol: 99, nivel_acceso: 'sector', id_empresa: 1, activo: 0 })

      await expect(service.create({ ...validData, id_rol: 99 }, masterCtx)).rejects.toThrow(ValidationError)
    })

    it('debe rechazar rol inexistente', async () => {
      mockRepository.getRolById.mockResolvedValueOnce(null)

      await expect(service.create({ ...validData, id_rol: 12345 }, masterCtx)).rejects.toThrow(ValidationError)
    })
```

Dentro de `describe('update')`, después de `'debe validar coherencia al reasignar'`, añadir:

```js
    it('debe cambiar id_rol con rol válido', async () => {
      mockRepository.findById.mockResolvedValue({ id_dispositivo: 1, tipo_registro: 'asistencia', asignacion_tipo: 'area_produccion', id_empresa: 1 })
      mockRepository.update.mockResolvedValue(true)

      await service.update(1, { id_rol: 99 }, { userId: 1 })

      expect(mockRepository.update).toHaveBeenCalledWith(1, expect.objectContaining({ id_rol: 99 }))
    })

    it('debe rechazar id_rol de otra empresa en update', async () => {
      mockRepository.findById.mockResolvedValue({ id_dispositivo: 1, tipo_registro: 'asistencia', asignacion_tipo: 'area_produccion', id_empresa: 1 })
      mockRepository.getRolById.mockResolvedValueOnce({ id_rol: 22, nivel_acceso: 'area_produccion', id_empresa: 2, activo: 1 })

      await expect(service.update(1, { id_rol: 22 }, { userId: 1 })).rejects.toThrow(ValidationError)
    })

    it('debe restaurar rol por defecto con id_rol null', async () => {
      mockRepository.findById.mockResolvedValue({ id_dispositivo: 1, tipo_registro: 'asistencia', asignacion_tipo: 'area_produccion', id_empresa: 1 })
      mockRepository.update.mockResolvedValue(true)

      await service.update(1, { id_rol: null }, { userId: 1 })

      expect(mockRepository.update).toHaveBeenCalledWith(1, expect.objectContaining({ id_rol: 12 }))
    })
```

Nota: `jest.clearAllMocks()` en `beforeEach` NO borra implementaciones (`mockResolvedValue`) — por eso los defaults de `getDefaultRolId`/`getRolById` persisten (mismo mecanismo que ya usan `validateAsignacionExiste`).

- [ ] **Step 2: Ejecutar — esperar FAIL**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/modules/dispositivos/test/DispositivoService.test.js --runInBand --forceExit
```
Expected: FAIL — `'debe asignar id_rol validado...'` falla porque `service.create` ignora `id_rol` no validado (lo pasa crudo) y los de rechazo no lanzan. `mockRepository.getRolById is not a function` posible si el mock no se añadió.

- [ ] **Step 3: DTO — exponer id_rol**

`dto/DispositivoDTO.js` — create schema (añadir último campo):

```js
const createDispositivoSchema = z.object({
  nombre: z.string().trim().min(2).max(100),
  tipo_registro: z.enum(['asistencia', 'produccion', 'ambos']),
  asignacion_tipo: z.enum(['area', 'area_produccion', 'sector']),
  asignacion_id: z.coerce.number().int().min(1),
  id_empresa: z.coerce.number().int().min(1),
  id_rol: z.coerce.number().int().min(1).nullable().optional()
})
```

update schema:

```js
const updateDispositivoSchema = z.object({
  nombre: z.string().trim().min(2).max(100).optional(),
  tipo_registro: z.enum(['asistencia', 'produccion', 'ambos']).optional(),
  asignacion_tipo: z.enum(['area', 'area_produccion', 'sector']).optional(),
  asignacion_id: z.coerce.number().int().min(1).optional(),
  id_empresa: z.coerce.number().int().min(1).optional(),
  id_rol: z.coerce.number().int().min(1).nullable().optional()
})
```

(`tipo_registro` en update: fix — EditPage ya lo envía y `DispositivoService.update` lo lee; Zod lo estaba strippando.)

- [ ] **Step 4: Repository — getRolById**

`repositories/DispositivoRepository.js` — añadir método:

```js
  async getRolById(id_rol) {
    const [row] = await this.model.sequelize.query(
      `SELECT id_rol, nivel_acceso, id_empresa, activo FROM roles WHERE id_rol = :id_rol`,
      { replacements: { id_rol }, type: this.model.sequelize.QueryTypes.SELECT }
    )
    return row ?? null
  }
```

- [ ] **Step 5: Service — validación + wiring**

`services/DispositivoService.js` — en `create`, REEMPLAZAR el bloque:

```js
      // Rol del dispositivo (DISPOSITIVO) — permisos vía roles_permisos
      const idRol = data.id_rol || await this.repository.getDefaultRolId()
      if (!idRol) throw new ValidationError('Rol DISPOSITIVO no configurado en la base de datos')
```

por:

```js
      // Rol del dispositivo: id_rol validado (nivel area/sector + misma empresa) o default DISPOSITIVO
      let idRol
      if (data.id_rol != null) {
        await this._validateRolDispositivo(data.id_rol, data.id_empresa)
        idRol = data.id_rol
      } else {
        idRol = await this.repository.getDefaultRolId()
      }
      if (!idRol) throw new ValidationError('Rol DISPOSITIVO no configurado en la base de datos')
```

En `update`, REEMPLAZAR `await this.repository.update(id, { ...data, updated_by: _logContext.userId })` por:

```js
      const payload = { ...data, updated_by: _logContext.userId }
      if (data.id_rol !== undefined) {
        if (data.id_rol === null) {
          const defaultRol = await this.repository.getDefaultRolId()
          if (!defaultRol) throw new ValidationError('Rol DISPOSITIVO no configurado en la base de datos')
          payload.id_rol = defaultRol
        } else {
          await this._validateRolDispositivo(data.id_rol, existing.id_empresa)
        }
      }
      await this.repository.update(id, payload)
```

Añadir el validador (al final de la clase, junto a `_validateAsignacion`):

```js
  async _validateRolDispositivo(idRol, idEmpresa) {
    const rol = await this.repository.getRolById(idRol)
    if (!rol || !rol.activo) {
      throw new ValidationError(`Rol con ID ${idRol} no existe o está inactivo`)
    }
    if (!['area_produccion', 'sector'].includes(rol.nivel_acceso)) {
      throw new ValidationError(
        `El rol del dispositivo debe ser de nivel area_produccion o sector (nivel recibido: ${rol.nivel_acceso})`
      )
    }
    if (rol.id_empresa != null && Number(rol.id_empresa) !== Number(idEmpresa)) {
      throw new ValidationError('El rol asignado pertenece a otra empresa')
    }
  }
```

Notes de diseño (anti-escalada):
- `nivel_acceso ∈ {area_produccion, sector}` → bloquea `corporativo|empresa|sistema|master`.
- `id_empresa NULL` permitido solo así → plantilla DISPOSITIVO (global) funciona; rol de cualquier otra empresa → 400.

- [ ] **Step 6: Ejecutar — esperar PASS**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/modules/dispositivos/test/DispositivoService.test.js --runInBand --forceExit
```
Expected: PASS (los 9 nuevos + los pre-existentes).

- [ ] **Step 7: Commit**

```powershell
git add src/modules/dispositivos/dto/DispositivoDTO.js src/modules/dispositivos/repositories/DispositivoRepository.js src/modules/dispositivos/services/DispositivoService.js src/modules/dispositivos/test/DispositivoService.test.js
git commit -m "feat(dispositivos): validate custom device role (nivel + tenant scope)"
```

---

### Task 2: Integration — API de asignación de rol

**Files:**
- Modify: `mezclas/src/__tests__/integration/dispositivos-crud-api.test.js`

**Interfaces:**
- Consumes: implementación Task 1 (`id_rol` en DTO + service), helper `api(auth, method, path, body)` del propio archivo, `a1` (gerente_emp1), `areaId` (area_produccion emp1) del `beforeAll`.

- [ ] **Step 1: Declarar fixtures de rol en beforeAll**

Añadir junto a `let a1, a2` y `let areaId, createdId`:

```js
let rolAreaEmp1, rolAreaEmp2, rolNivelEmpresa
```

Al final del `beforeAll` (después de la query de `areaId`):

```js
  const [r1] = await getSequelize().query(
    `SELECT id_rol FROM roles WHERE id_empresa = 1 AND nivel_acceso IN ('area_produccion','sector') AND activo = 1 ORDER BY id_rol LIMIT 1`,
    { type: QueryTypes.SELECT }
  )
  if (!r1?.id_rol) throw new Error('No active area/sector role in empresa 1 — run seeders first')
  rolAreaEmp1 = r1.id_rol

  const [r2] = await getSequelize().query(
    `SELECT id_rol FROM roles WHERE id_empresa = 2 AND nivel_acceso IN ('area_produccion','sector') AND activo = 1 ORDER BY id_rol LIMIT 1`,
    { type: QueryTypes.SELECT }
  )
  if (!r2?.id_rol) throw new Error('No active area/sector role in empresa 2 — run seeders first')
  rolAreaEmp2 = r2.id_rol

  const [r3] = await getSequelize().query(
    `SELECT id_rol FROM roles WHERE id_empresa = 1 AND nivel_acceso = 'empresa' AND activo = 1 ORDER BY id_rol LIMIT 1`,
    { type: QueryTypes.SELECT }
  )
  if (!r3?.id_rol) throw new Error('No active empresa-level role in empresa 1 — run seeders first')
  rolNivelEmpresa = r3.id_rol
```

- [ ] **Step 2: Añadir describe de asignación de rol**

Después del `describe('Dispositivos — CRUD API', ...)` (al final del archivo), añadir:

```js
describe('Dispositivos — Asignación de rol', () => {
  const baseBody = (extra = {}) => ({
    nombre: `IT Disp Rol ${Date.now()}`,
    tipo_registro: 'produccion',
    asignacion_tipo: 'area_produccion',
    asignacion_id: areaId,
    id_empresa: 1,
    ...extra,
  })

  it('POST con id_rol de rol area de emp 1 asigna el rol', async () => {
    const res = await api(a1, 'post', '/dispositivos', baseBody({ id_rol: rolAreaEmp1 }))
    expect([200, 201]).toContain(res.status)
    const d = res.body.data || res.body
    expect(d.id_rol).toBe(rolAreaEmp1)
    await api(a1, 'delete', `/dispositivos/${d.id_dispositivo}`)
  })

  it('POST con rol de otra empresa → 400', async () => {
    const res = await api(a1, 'post', '/dispositivos', baseBody({ id_rol: rolAreaEmp2 }))
    expect(res.status).toBe(400)
  })

  it('POST con rol de nivel empresa → 400', async () => {
    const res = await api(a1, 'post', '/dispositivos', baseBody({ id_rol: rolNivelEmpresa }))
    expect(res.status).toBe(400)
  })

  it('PUT cambia id_rol y restaura default con id_rol null', async () => {
    const created = await api(a1, 'post', '/dispositivos', baseBody())
    expect([200, 201]).toContain(created.status)
    const d = created.body.data || created.body

    const change = await api(a1, 'put', `/dispositivos/${d.id_dispositivo}`, { id_rol: rolAreaEmp1 })
    expect(change.status).toBe(200)
    expect((change.body.data || change.body).id_rol).toBe(rolAreaEmp1)

    const reset = await api(a1, 'put', `/dispositivos/${d.id_dispositivo}`, { id_rol: null })
    expect(reset.status).toBe(200)
    const [def] = await getSequelize().query(
      `SELECT id_rol FROM roles WHERE codigo_rol = 'DISPOSITIVO' LIMIT 1`,
      { type: QueryTypes.SELECT }
    )
    expect((reset.body.data || reset.body).id_rol).toBe(def.id_rol)

    await api(a1, 'delete', `/dispositivos/${d.id_dispositivo}`)
  })
})
```

- [ ] **Step 3: Ejecutar suite de integración**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/integration/dispositivos-crud-api.test.js --runInBand --forceExit
```
Expected: PASS (pre-existentes + 4 nuevos). Si FAIL → revisar Task 1 antes de continuar (no parchear el test para que pase).

- [ ] **Step 4: Commit**

```powershell
git add src/__tests__/integration/dispositivos-crud-api.test.js
git commit -m "test(dispositivos): integration coverage for device role assignment"
```

---

### Task 3: Frontend — fix formularios + selector de rol

**Files:**
- Modify: `frontend-v2/src/modules/dispositivos/types/dispositivoTypes.ts`
- Modify: `frontend-v2/src/modules/dispositivos/constants/dispositivoConstants.ts`
- Modify: `frontend-v2/src/modules/dispositivos/pages/DispositivoCreatePage.tsx`
- Modify: `frontend-v2/src/modules/dispositivos/pages/DispositivoEditPage.tsx`
- Modify: `frontend-v2/src/modules/dispositivos/pages/DispositivoDetailPage.tsx`

**Interfaces:**
- Consumes: `useRoles()` de `@/modules/roles/hooks/useRoles` (devuelve `ApiResponseBody<RolRow[]>`, `RolRow = {id_rol, nombre_rol, nivel_acceso, activo, ...}`); `GET /roles` ya auto-scopa por empresa server-side.
- Produces: `getRolesDispositivoOptions(roles) → {value: number|'', label}[]`; `EntidadesDispositivo` ahora con `areasAdmin`; form field `id_rol` (select, no required); payloads create/edit con `id_rol: number | null`.

- [ ] **Step 1: Baseline tsc**

Run (workdir `frontend-v2`):
```powershell
npx tsc --noEmit 2>&1 | Select-String "error TS" | Measure-Object
```
Expected: `Count = 21` (8 en `dispositivos/`, 13 en `permisos/`). Guardar referencia:
```powershell
npx tsc --noEmit 2>&1 | Select-String "dispositivos"
```
Expected: 8 líneas (CreatePage 48,51,51,52 / EditPage 57,62,80,81).

- [ ] **Step 2: types — id_rol**

`types/dispositivoTypes.ts`:

- En `DispositivoBase`, añadir: `id_rol: number | null;`
- En `DispositivoCreateDTO`, añadir: `id_rol?: number | null;`
- En `DispositivoUpdateDTO`, añadir: `id_rol?: number | null;`

- [ ] **Step 3: constants — areasAdmin + helper roles + campo de form**

`constants/dispositivoConstants.ts`:

(a) Reemplazar `EntidadesDispositivo` + `ENTIDADES_VACIAS`:

```ts
export interface EntidadesDispositivo {
  areasAdmin: EntidadAsignacion[];
  areasProduccion: EntidadAsignacion[];
  sectores: EntidadAsignacion[];
}

export const ENTIDADES_VACIAS: EntidadesDispositivo = {
  areasAdmin: [],
  areasProduccion: [],
  sectores: [],
};
```

(b) En `getAsignacionOptions`, corregir la rama `area` (backend resuelve `area → tabla areas`, no areas_produccion):

```ts
  const fuente =
    tipo === 'area'
      ? entidades.areasAdmin
      : tipo === 'area_produccion'
        ? entidades.areasProduccion
        : tipo === 'sector'
          ? entidades.sectores
          : [];
```

(c) Añadir helper (después de `getAsignacionOptions`):

```ts
const NIVEL_ROL_LABEL: Record<string, string> = {
  area_produccion: 'Área de Producción',
  sector: 'Sector',
};

export function getRolesDispositivoOptions(
  roles: { id_rol: number; nombre_rol: string; nivel_acceso: string; activo: boolean }[] = [],
): { value: number | ''; label: string }[] {
  return [
    { value: '', label: 'Predeterminado — Dispositivo IoT' },
    ...roles
      .filter((r) => r.activo && (r.nivel_acceso === 'area_produccion' || r.nivel_acceso === 'sector'))
      .map((r) => ({
        value: r.id_rol,
        label: `${r.nombre_rol} (${NIVEL_ROL_LABEL[r.nivel_acceso] ?? r.nivel_acceso})`,
      })),
  ];
}
```

(d) Import de iconos línea 4: añadir `Shield`:

```ts
import { Tablet, Activity, Building2, MapPin, Layers, Plus, Save, Shield } from 'lucide-react';
```

(e) `dispositivoFormConfig` — firma: añadir 5º parámetro `rolesDispositivo` con default `[]`:

```ts
export function dispositivoFormConfig(
  mode: 'create' | 'edit',
  empresas: { id_empresa: number; nombre_empresa: string }[] = [],
  entidades: EntidadesDispositivo = ENTIDADES_VACIAS,
  nivelAcceso?: string,
  rolesDispositivo: { value: number | ''; label: string }[] = [],
): FormBuilderConfig {
```

Y añadir campo al FINAL del array `fields` (después de `asignacion_id`):

```ts
    {
      name: 'id_rol',
      fieldType: 'select',
      label: 'Rol del Dispositivo',
      icon: Shield,
      required: false,
      options: rolesDispositivo,
      hint: 'Permisos del dispositivo (roles_permisos). "Predeterminado" usa el rol Dispositivo IoT',
    },
```

- [ ] **Step 4: CreatePage — fix bug roto + selector rol**

`pages/DispositivoCreatePage.tsx`:

(a) Reemplazar import de constants (líneas 12-15):

```ts
import {
  dispositivoFormConfig,
  getAsignacionOptions,
  getRolesDispositivoOptions,
  type EntidadesDispositivo,
} from '@/modules/dispositivos/constants/dispositivoConstants';
```

(b) Añadir import de roles (tras el bloque de hooks de useDispositivos):

```ts
import { useRoles } from '@/modules/roles/hooks/useRoles';
```

(c) Reemplazar el bloque `user`/`nivelesOptions`/`config`/`firstOption`/`restrictionMessage` (líneas 40-48) por:

```ts
  const user = useAuthStore((s) => s.user);

  const { data: areasAdmin = [] } = useAreasAdminSelect();
  const { data: areasProduccion = [] } = useAreasProduccionSelect();
  const { data: sectores = [] } = useSectoresSelect();
  const entidades: EntidadesDispositivo = useMemo(
    () => ({ areasAdmin, areasProduccion, sectores }),
    [areasAdmin, areasProduccion, sectores],
  );

  const { data: rolesData } = useRoles();
  const rolOptions = useMemo(
    () => getRolesDispositivoOptions(rolesData?.data ?? []),
    [rolesData],
  );

  const config = useMemo(
    () => dispositivoFormConfig('create', empresas, entidades, user?.nivel_acceso, rolOptions),
    [empresas, entidades, user?.nivel_acceso, rolOptions],
  );
```

(Elimina `getNivelesDisponiblesDispositivo` del import — sus usos `firstOption`/`restrictionMessage` se borran con este bloque; el JSX `{restrictionMessage && ...}` de líneas 93-95 también se elimina.)

(d) `handleSubmit` — payload con id_rol tipado:

```ts
      const result = await createDispositivo.mutateAsync({
        ...data,
        id_empresa: Number(data.id_empresa),
        asignacion_id: Number(data.asignacion_id),
        id_rol: data.id_rol === '' || data.id_rol == null ? null : Number(data.id_rol),
      });
```

- [ ] **Step 5: EditPage — fix imports + selector rol**

`pages/DispositivoEditPage.tsx`:

(a) Reemplazar import de constants (líneas 13-16):

```ts
import {
  dispositivoFormConfig,
  getAsignacionOptions,
  getRolesDispositivoOptions,
  type EntidadesDispositivo,
} from '@/modules/dispositivos/constants/dispositivoConstants';
```

(b) Añadir `import { useRoles } from '@/modules/roles/hooks/useRoles';`

(c) `flattenDispositivoForForm` — añadir: `id_rol: detail.id_rol ?? '',`

(d) Reemplazar bloque `nivelesOptions`/`firstOption`/`restrictionMessage` (líneas 54-57) — quitar esos 3 statements (quedan `user` si se usa en config; ver (e)).

(e) Añadir tras el bloque `entidades` (líneas 59-65):

```ts
  const { data: rolesData } = useRoles();
  const rolOptions = useMemo(
    () => getRolesDispositivoOptions(rolesData?.data ?? []),
    [rolesData],
  );
```

Y config (líneas 69-72):

```ts
  const config = useMemo(
    () => dispositivoFormConfig('edit', empresas, entidades, user?.nivel_acceso, rolOptions),
    [empresas, entidades, user?.nivel_acceso, rolOptions],
  );
```

(el JSX `{restrictionMessage && ...}` líneas 121-123 se elimina)

(f) `handleSubmit` — añadir al payload:

```ts
      const result = await updateDispositivo.mutateAsync({
        nombre: data.nombre,
        tipo_registro: data.tipo_registro,
        asignacion_tipo: data.asignacion_tipo,
        asignacion_id: Number(data.asignacion_id),
        id_rol: data.id_rol === '' || data.id_rol == null ? null : Number(data.id_rol),
      });
```

- [ ] **Step 6: DetailPage — mostrar rol**

`pages/DispositivoDetailPage.tsx`:

(a) Añadir import: `import { useRoles } from '@/modules/roles/hooks/useRoles';`

(b) Tras `const dispositivo = dispositivoData?.data;` (línea 27):

```ts
  const { data: rolesData } = useRoles();
  const rolDispositivo = rolesData?.data?.find((r) => r.id_rol === dispositivo?.id_rol);
```

(c) Dentro de "Información del Dispositivo", después del bloque `Asignación` (líneas 117-122), añadir:

```tsx
            <div className="flex items-center gap-3">
              <Shield size={16} className="text-slate-500" />
              <span className="text-sm text-slate-300">
                Rol:{' '}
                <span className="text-white">
                  {rolDispositivo?.nombre_rol ??
                    (dispositivo.id_rol ? 'Dispositivo IoT (predeterminado)' : '—')}
                </span>
              </span>
            </div>
```

(`Shield` ya está en el import de lucide línea 3.)

- [ ] **Step 7: tsc — esperar 0 errores en dispositivos, 13 restantes**

```powershell
npx tsc --noEmit 2>&1 | Select-String "dispositivos"
```
Expected: vacío (0 errores).

```powershell
npx tsc --noEmit 2>&1 | Select-String "error TS" | Measure-Object
```
Expected: `Count = 13` (solo `permisos/` — pre-existentes, fuera de scope).

Si aparece error en `DynamicFieldConfig` por el tipo `value: number | ''` en options → adaptar: tipar options como `{ value: string | number; label: string }[]` y convertir con `String(...)` solo en el helper; NO tocar el componente compartido `DynamicFields`.

- [ ] **Step 8: Verificación manual (dev server)**

```powershell
# terminal A (frontend)
cd C:\Users\admin\Desktop\empresa\frontend-v2; npm run dev
```
Backend ya corre en :3002. Smoke:
1. Login `gerente_emp1 / Test123!` → `/dispositivos/nuevo`.
2. Form carga sin errores en consola; selector "Rol del Dispositivo" muestra "Predeterminado" + roles area/sector de emp1; asignación tipo `area` ahora lista áreas admin (no áreas de producción).
3. Crear dispositivo con rol específico → modal API key → en detalle aparece "Rol: <nombre>".
4. Editar → cambiar rol → guardar → refrescar detalle refleja cambio; volver a "Predeterminado" → guarda.
5. Submit sin elegir rol (default) → funciona (regresión del fix del ReferenceError).

- [ ] **Step 9: Commit**

```powershell
git add frontend-v2/src/modules/dispositivos
git commit -m "feat(dispositivos): device role selector + fix broken create/edit forms"
```

---

### Task 4: Docs, verificación total, restart

**Files:**
- Modify: `mezclas/src/modules/dispositivos/README.md`

- [ ] **Step 1: README — data model**

En `mezclas/src/modules/dispositivos/README.md`, tabla Data Model, añadir fila:

```markdown
| id_rol | integer | Yes | FK roles — rol del dispositivo (default DISPOSITIVO; solo nivel area_produccion/sector de la misma empresa) |
```

- [ ] **Step 2: Suite unitaria completa**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --forceExit --testPathIgnorePatterns "__tests__/integration" "tests-e2e"
```
Expected: 200/200 suites PASS (2174+ tests — ahora con los 9 nuevos de dispositivos).

- [ ] **Step 3: Suites afectadas — integración + device + roles**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/integration/dispositivos-crud-api.test.js --runInBand --forceExit
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/modules/device/test --runInBand --forceExit
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/modules/roles/test --runInBand --forceExit
```
Expected: PASS en las tres (device module sin cambios — confirma que rutas X-Device-Key siguen verdes con roles variantes; roles asegura Task 0).

- [ ] **Step 4: sync:docs + lint**

```powershell
npm run sync:docs
```
Expected: OK sin errores. (Lint corre en hook de commit sobre staged files.)

- [ ] **Step 5: Reiniciar dev server + smoke API**

```powershell
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -like '*start-dev*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Process -FilePath node -ArgumentList "--env-file=.env","start-dev.mjs" -WorkingDirectory "C:\Users\admin\Desktop\empresa\mezclas" -WindowStyle Hidden
Start-Sleep -Seconds 6
```
Smoke (o solo login por UI):
```powershell
(Invoke-WebRequest -Uri "http://localhost:3002/api/v1/health" -UseBasicParsing).StatusCode
```
Expected: 200 (o el healthcheck canónico del proyecto). Login `gerente_emp1` en UI → OK.

- [ ] **Step 6: Commit docs + checklist final**

```powershell
git add src/modules/dispositivos/README.md docs
git commit -m "docs(dispositivos): document device id_rol assignment rule"
```

Checklist AGENTS (post-commit):
```text
[ ] Rutas canónicas respetadas (src/modules/dispositivos/, sql/ sin tocar)
[ ] Soft delete intacto (DELETE sigue siendo soft)
[ ] CustomError (ValidationError) — sin new Error()
[ ] DTO Zod con validación en Service (uniqueness/nivel en service, no DTO)
[ ] IdParamDTO intacto en routes
[ ] Response format {success, data} intacto
[ ] Tests pasan (unit + integration)
[ ] Lint pasa (hook)
[ ] npm run sync:docs pasa
[ ] Docs reflejan código (README + id_rol)
```

---

## Self-Review (ya ejecutado)

1. **Spec coverage:** rol específico por dispositivo (DTO+service) ✓ · anti-escalada nivel ✓ · anti-cross-tenant ✓ · default DISPOSITIVO ✓ · reset a default ✓ · UI selector ✓ · fix formularios rotos (8 errores tsc) ✓ · fix tipo_registro update ✓ · fix rama `area`→areasAdmin ✓ · DetailPage muestra rol ✓ · módulo `device` verificado sin cambios ✓ · docs ✓.
2. **Placeholders:** ninguno — todo con código exacto, rutas exactas y comandos con salida esperada.
3. **Type consistency:** `getRolById(id_rol)` mismo nombre repo/service/tests ✓ · `getRolesDispositivoOptions` mismo en constants/ambas páginas ✓ · `EntidadesDispositivo.areasAdmin` agregado a interface + ENTIDADES_VACIAS + ambos constructores ✓ · `id_rol: number|null` en types/DTO/payloads ✓ · `payload.id_rol` (update) vs `data.id_rol` — mismatch detectado: el código del Step 5 usa `payload` como variable local; los tests asserting `update` called with `id_rol` validan el resultado final ✓.

## Execution Handoff

Plan completo guardado en `docs/superpowers/plans/2026-10-11-dispositivo-rol-asignacion.md`. Dos opciones:

1. **Subagent-Driven (recomendado)** — subagente fresco por task + review entre tasks.
2. **Inline Execution** — ejecución en esta sesión con checkpoints.

¿Cuál?
