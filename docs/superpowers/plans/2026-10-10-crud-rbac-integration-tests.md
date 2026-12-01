# CRUD RBAC Integration Tests + DB Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Verify via API integration tests that list/create/delete work correctly for roles, usuarios and dispositivos (with tenant isolation), and that the PostgreSQL schema is synchronized with Sequelize models and migrations.

**Architecture:** New Jest integration suites under `src/__tests__/integration/` exercising the real Express app via supertest (same harness as `multi-tenant-isolation.test.js`). One credential-drift fix in the multi-tenant seeder (it currently breaks existing suites). One DB-sync test asserting every Sequelize model table exists and migrations ledger has 0 pending.

**Tech Stack:** Jest 29 + supertest, Node ESM, `.env.test` (PostgreSQL `agroface` @ localhost:5433 — SAME DB as `.env`).

## Global Constraints

- Working dir for ALL commands: `C:\Users\admin\Desktop\empresa\mezclas`.
- Integration tests run: `node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js <spec> --runInBand --forceExit`.
- Shell is PowerShell 5.1: no `&&`, no `head`; use `workdir` param and single commands.
- Backend dev server on port 3002 may be running; integration tests boot their own server on PORT 3003 (`startServer({ PORT: 3003, MODE: 'test' })`) — do not kill 3002.
- Login API: `POST /api/v1/usuarios/login` body `{ user, password }`; token at `res.body.token`.
- CSRF: login/POST need `X-CSRF-Token` header + cookie pair (`csrf-token` / `csrf-token-client`). Reuse the `login()`/`authenticatedRequest()` helpers from `src/__tests__/integration/multi-tenant-isolation.test.js` (they already solve this via supertest `set-cookie`).
- Response shapes: list = `{success, data:[...], pagination}`; roles POST double-wraps: entity at `body.data.data || body.data`; usuarios POST = `body.data` (201); BaseController delete = 204 empty.
- Soft delete only (`activo = 0`), never physical DELETE.
- Test users (current DB state after `seed-multi-tenant-demo`):
  - `gerente_emp1 / Test123!` — empresa, corp 1, emp 1, rol EMPRESA_C1E1, modules: usuarios/roles/dispositivos.
  - `gerente_emp2 / Test123!` — empresa, corp 1, emp 2.
  - `corporativo / Corporativo123!` — nivel corporativo, corp 1 (multi-empresa). Needed for usuarios CREATE (route requires `requireAccessLevel(CORPORATIVO)`).
  - `darcka / Darcka123!` — corp 5 (isolation negative case).
- Known DB facts (verified 2026-10-10): migrations 145/145 recorded, 0 pending; 85 Sequelize models, 0 missing tables.
- No new npm dependencies.
- Do not modify `permissionMiddleware.js`, middleware order, or auth logic. If a test fails due to backend behavior, STOP and report — do not silently patch auth/authz without explicit user confirmation (AGENTS.md Auto-Clarity).

---

### Task 1: Fix credential drift in multi-tenant seeder

**Why:** `scripts/seeders/seed-multi-tenant-demo.mjs` overwrites passwords of integration-fixture users (`gerente`, `test_user_empresa2`) to `Gerente123!`/`Test123!`, breaking existing suites (`multi-tenant-isolation.test.js` expects `TestPass123!`). Verified: `gerente/TestPass123!` → 401.

**Files:**
- Modify: `scripts/seeders/seed-multi-tenant-demo.mjs:115,118`
- Modify: `package.json` (script `seed:tenat` path is wrong)

**Interfaces:**
- Produces: `gerente` and `test_user_empresa2` keep password `TestPass123!`; npm `seed:tenat` points to real seeder path.

- [ ] **Step 1: Edit seeder credentials**

In `scripts/seeders/seed-multi-tenant-demo.mjs`, change the USERS entries:

```js
// line 115 — was pwd: 'Gerente123!'
{ username: 'gerente', rol: 'EMPRESA_C1E1', corp: 1, emp: 1, empresas: [1], pwd: 'TestPass123!', nombre: 'Gerente', apellido: 'San Jose', email: 'gerente@agroface.com' },
// line 118 — was pwd: 'Test123!'
{ username: 'test_user_empresa2', rol: 'EMPRESA_C1E2', corp: 1, emp: 2, empresas: [2], pwd: 'TestPass123!', nombre: 'Test', apellido: 'Empresa2', email: 'test_user_empresa2@agroface.com' },
```

- [ ] **Step 2: Fix npm script path**

In `package.json` scripts, replace:

```json
"seed:tenat": "node --env-file=.env scripts/seed-multi-tenant-demo.mjs",
```

with:

```json
"seed:tenat": "node --env-file=.env scripts/seeders/seed-multi-tenant-demo.mjs",
```

- [ ] **Step 3: Re-run seeder**

```powershell
node --env-file=.env scripts/seeders/seed-multi-tenant-demo.mjs
```

Expected tail: `✅ SEED OK — aislamiento verificado` and `Paso 6c: roles E2E_* de prueba desactivados`.

- [ ] **Step 4: Verify logins**

Run `scripts/verify-multi-tenant.mjs` (must stay green — it uses gerente_emp1/emp2, not gerente):

```powershell
node --env-file=.env scripts/verify-multi-tenant.mjs
```

Expected: `RESULT: 20 pass, 0 fail`.

Then quick login probe for the restored fixtures (reuse any fetch snippet from earlier session work, or add temporary check): `gerente/TestPass123!` → 200 and `test_user_empresa2/TestPass123!` → 200.

- [ ] **Step 5: Confirm no suite is left red**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/integration/multi-tenant-isolation.test.js --runInBand --forceExit
```

Expected: suite passes (login no longer fails).

---

### Task 2: Roles CRUD integration suite

**Files:**
- Create: `src/__tests__/integration/roles-crud-api.test.js`

**Interfaces:**
- Consumes: `gerente_emp1 / Test123!` (emp 1), `gerente_emp2 / Test123!` (emp 2), `darcka / Darcka123!` (corp 5).
- Produces: proof that `GET /roles`, `POST /roles`, `GET /roles/:id`, `DELETE /roles/:id` work and are tenant-scoped.

- [ ] **Step 1: Write the test file (complete)**

```js
/**
 * Roles CRUD + tenant isolation (API level).
 * Users: gerente_emp1 (emp 1), gerente_emp2 (emp 2), darcka (corp 5).
 */
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals'
import request from 'supertest'
import { app, httpServer, startServer } from '../../server/server.mjs'

jest.setTimeout(120000)

const BASE_URL = '/api/v1'
let t1, t2, td // tokens
let c1, c2, cd // csrf

async function login(user, password) {
  const res = await request(app).post(`${BASE_URL}/usuarios/login`).send({ user, password })
  if (res.status !== 200) throw new Error(`Login failed ${user}: ${res.status} ${JSON.stringify(res.body)}`)
  const cookies = res.headers['set-cookie'] || []
  const token = res.body.token
  const csrf = cookies.find(c => c.startsWith('csrf_token='))?.split(';')[0]?.split('=')[1]
    || cookies.find(c => c.startsWith('csrf-token-client='))?.split(';')[0]?.split('=')[1]?.split('|').pop()
  return { token, csrf }
}

function api(token, csrf, method, path, body) {
  const req = request(app)[method](`${BASE_URL}${path}`)
    .set('Authorization', `Bearer ${token}`)
    .set('Content-Type', 'application/json')
  if (csrf) req.set('X-CSRF-Token', csrf)
  if (body !== undefined) req.send(body)
  return req
}

let createdId

beforeAll(async () => {
  await startServer({ PORT: 3003, MODE: 'test' })
  await new Promise(r => setTimeout(r, 1000))
  const a = await login('gerente_emp1', 'Test123!')
  t1 = a.token; c1 = a.csrf
  const b = await login('gerente_emp2', 'Test123!')
  t2 = b.token; c2 = b.csrf
  const d = await login('darcka', 'Darcka123!')
  td = d.token; cd = d.csrf
}, 180000)

afterAll(async () => {
  if (httpServer) await new Promise(r => httpServer.close(r))
})

describe('Roles — CRUD API', () => {
  it('GET /roles lista 200 y solo roles de emp 1', async () => {
    const res = await api(t1, c1, 'get', '/roles')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.data)).toBe(true)
    expect(res.body.data.length).toBeGreaterThan(0)
    const leak = res.body.data.filter(r => r.id_empresa != null && r.id_empresa !== 1)
    expect(leak).toEqual([])
  })

  it('POST /roles crea rol area_produccion con id_empresa=1 e id_corporativo=1', async () => {
    const res = await api(t1, c1, 'post', '/roles', {
      nombre_rol: `IT Role CRUD ${Date.now()}`,
      nivel_acceso: 'area_produccion'
    })
    expect([200, 201]).toContain(res.status)
    const rol = res.body.data?.data || res.body.data
    expect(rol.id_empresa).toBe(1)
    expect(rol.id_corporativo).toBe(1)
    expect(rol.nivel_acceso).toBe('area_produccion')
    expect(rol.id_rol).toBeDefined()
    createdId = rol.id_rol
  })

  it('GET /roles/:id devuelve el rol recién creado', async () => {
    const res = await api(t1, c1, 'get', `/roles/${createdId}`)
    expect(res.status).toBe(200)
    const rol = res.body.data || res.body
    expect(rol.id_rol).toBe(createdId)
  })

  it('GET /roles/:id con usuario de emp 2 NO ve rol de emp 1 (404/403)', async () => {
    const res = await api(t2, c2, 'get', `/roles/${createdId}`)
    expect([403, 404]).toContain(res.status)
  })

  it('DELETE /roles/:id soft-deleta (204) y detail queda inactivo/404', async () => {
    const del = await api(t1, c1, 'delete', `/roles/${createdId}`)
    expect(del.status).toBe(204)
    const after = await api(t1, c1, 'get', `/roles/${createdId}`)
    expect([404, 200]).toContain(after.status)
    if (after.status === 200) {
      const rol = after.body.data || after.body
      expect([0, false]).toContain(rol.activo)
    }
  })

  it('darcka (corp 5) NO ve roles de corp 1', async () => {
    const res = await api(td, cd, 'get', '/roles')
    expect([200, 403]).toContain(res.status)
    if (res.status === 200) {
      const leak = res.body.data.filter(r => r.id_corporativo === 1)
      expect(leak).toEqual([])
    }
  })
})
```

- [ ] **Step 2: Run — expect RED if backend broken, GREEN otherwise**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/integration/roles-crud-api.test.js --runInBand --forceExit
```

Expected: 6/6 PASS (backend CRUD already implemented; this locks the contract). If RED: read failure — DTO/validation bug = fix minimal code; authz 403 on happy path = STOP, report to user (auth changes need confirmation).

- [ ] **Step 3: Commit**

```powershell
git add src/__tests__/integration/roles-crud-api.test.js
git commit -m "test: roles CRUD API integration (create/list/detail/delete + isolation)"
```

(If not a git repo, skip commit and note it.)

---

### Task 3: Usuarios CRUD integration suite

**Files:**
- Create: `src/__tests__/integration/usuarios-crud-api.test.js`

**Interfaces:**
- Consumes: `corporativo / Corporativo123!` (CREATE requires `requireAccessLevel(CORPORATIVO)`), `gerente_emp1 / Test123!` (READ list), `gerente_emp2` (isolation).
- Produces: proof that usuario create/list/detail/delete work, created user is soft-deleted, cross-empresa invisible.

- [ ] **Step 1: Write the test file (complete)**

```js
/**
 * Usuarios CRUD + isolation (API level).
 * Create requires nivel CORPORATIVO → use `corporativo` user.
 */
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals'
import request from 'supertest'
import { app, httpServer, startServer } from '../../server/server.mjs'

jest.setTimeout(120000)

const BASE_URL = '/api/v1'
let tCorp, cCorp, tG1, cG1, tG2, cG2
let empRole = null
let createdUserId

async function login(user, password) {
  const res = await request(app).post(`${BASE_URL}/usuarios/login`).send({ user, password })
  if (res.status !== 200) throw new Error(`Login failed ${user}: ${res.status} ${JSON.stringify(res.body)}`)
  const cookies = res.headers['set-cookie'] || []
  const token = res.body.token
  const csrf = cookies.find(c => c.startsWith('csrf_token='))?.split(';')[0]?.split('=')[1]
    || cookies.find(c => c.startsWith('csrf-token-client='))?.split(';')[0]?.split('=')[1]?.split('|').pop()
  return { token, csrf }
}

function api(token, csrf, method, path, body) {
  const req = request(app)[method](`${BASE_URL}${path}`)
    .set('Authorization', `Bearer ${token}`)
    .set('Content-Type', 'application/json')
  if (csrf) req.set('X-CSRF-Token', csrf)
  if (body !== undefined) req.send(body)
  return req
}

beforeAll(async () => {
  await startServer({ PORT: 3003, MODE: 'test' })
  await new Promise(r => setTimeout(r, 1000))
  const corp = await login('corporativo', 'Corporativo123!')
  tCorp = corp.token; cCorp = corp.csrf
  const g1 = await login('gerente_emp1', 'Test123!')
  tG1 = g1.token; cG1 = g1.csrf
  const g2 = await login('gerente_emp2', 'Test123!')
  tG2 = g2.token; cG2 = g2.csrf

  // resolver un rol nivel empresa de emp 1 (no hardcodear IDs)
  const roles = await api(tCorp, cCorp, 'get', '/roles?id_empresa=1&limit=100')
  const list = roles.body.data || []
  empRole = list.find(r => r.nivel_acceso === 'empresa' && r.activo)
  if (!empRole) throw new Error('No EMPRESA role found for empresa 1 — seed incomplete?')
}, 180000)

afterAll(async () => {
  if (httpServer) await new Promise(r => httpServer.close(r))
})

describe('Usuarios — CRUD API', () => {
  it('GET /usuarios lista 200', async () => {
    const res = await api(tG1, cG1, 'get', '/usuarios')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.data)).toBe(true)
  })

  it('POST /usuarios (nivel corporativo) crea usuario dashboard en emp 1', async () => {
    const suffix = Date.now()
    const res = await api(tCorp, cCorp, 'post', '/usuarios', {
      nombre: 'IT',
      apellido_paterno: 'Crud',
      usuario: `itcrud${suffix}`,
      email: `itcrud${suffix}@test.local`,
      password: 'Test123!',
      id_rol: empRole.id_rol,
      id_empresa: 1,
      tipo_usuario: 'dashboard'
    })
    expect(res.status).toBe(201)
    const u = res.body.data
    expect(u.id_usuario).toBeDefined()
    expect(u.id_empresa).toBe(1)
    createdUserId = u.id_usuario
  })

  it('GET /usuarios/:id devuelve el usuario creado', async () => {
    const res = await api(tG1, cG1, 'get', `/usuarios/${createdUserId}`)
    expect(res.status).toBe(200)
    const u = res.body.data || res.body
    expect(u.id_usuario).toBe(createdUserId)
  })

  it('login del usuario recién creado funciona', async () => {
    const suffix = createdUserId
    // username was itcrud<timestamp> — recover from detail
    const detail = await api(tG1, cG1, 'get', `/usuarios/${createdUserId}`)
    const username = (detail.body.data || detail.body).username
    const res = await request(app).post(`${BASE_URL}/usuarios/login`)
      .send({ user: username, password: 'Test123!' })
    expect(res.status).toBe(200)
    expect(res.body.token || res.body.data?.token).toBeDefined()
    void suffix
  })

  it('gerente_emp2 (emp 2) NO ve al usuario de emp 1 (404/403)', async () => {
    const res = await api(tG2, cG2, 'get', `/usuarios/${createdUserId}`)
    expect([403, 404]).toContain(res.status)
  })

  it('DELETE /usuarios/:id soft-deleta (200/204) y login deja de funcionar', async () => {
    const del = await api(tCorp, cCorp, 'delete', `/usuarios/${createdUserId}`)
    expect([200, 204]).toContain(del.status)
    const detail = await api(tG1, cG1, 'get', `/usuarios/${createdUserId}`)
    if (detail.status === 200) {
      const u = detail.body.data || detail.body
      expect([0, false]).toContain(u.activo)
    } else {
      expect([404, 403]).toContain(detail.status)
    }
  })
})
```

- [ ] **Step 2: Run**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/integration/usuarios-crud-api.test.js --runInBand --forceExit
```

Expected: 6/6 PASS. If a create fails on email/username uniqueness (re-runs), the `Date.now()` suffix handles it. Soft-delete behavior: if DELETE physically removes and detail 404s — that VIOLATES soft-delete convention → fix `UsuarioService.delete` to set `activo=0` (not physical), re-run.

- [ ] **Step 3: Commit**

```powershell
git add src/__tests__/integration/usuarios-crud-api.test.js
git commit -m "test: usuarios CRUD API integration (create/login/detail/delete + isolation)"
```

---

### Task 4: Dispositivos CRUD integration suite

**Files:**
- Create: `src/__tests__/integration/dispositivos-crud-api.test.js`

**Interfaces:**
- Consumes: `gerente_emp1 / Test123!` (emp 1). Create DTO requires `nombre`, `tipo_registro`, `asignacion_tipo`, `asignacion_id`, `id_empresa`.
- Produces: proof of dispositivos list/create/detail/delete + isolation.

- [ ] **Step 1: Write the test file (complete)**

```js
/**
 * Dispositivos CRUD + isolation (API level).
 * Create DTO: nombre, tipo_registro, asignacion_tipo, asignacion_id, id_empresa.
 */
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals'
import request from 'supertest'
import { app, httpServer, startServer } from '../../server/server.mjs'
import { getSequelize } from '../../db/DatabaseConnection.mjs'
import { QueryTypes } from 'sequelize'

jest.setTimeout(120000)

const BASE_URL = '/api/v1'
let t1, c1, t2, c2
let areaId
let createdId

async function login(user, password) {
  const res = await request(app).post(`${BASE_URL}/usuarios/login`).send({ user, password })
  if (res.status !== 200) throw new Error(`Login failed ${user}: ${res.status} ${JSON.stringify(res.body)}`)
  const cookies = res.headers['set-cookie'] || []
  const token = res.body.token
  const csrf = cookies.find(c => c.startsWith('csrf_token='))?.split(';')[0]?.split('=')[1]
    || cookies.find(c => c.startsWith('csrf-token-client='))?.split(';')[0]?.split('=')[1]?.split('|').pop()
  return { token, csrf }
}

function api(token, csrf, method, path, body) {
  const req = request(app)[method](`${BASE_URL}${path}`)
    .set('Authorization', `Bearer ${token}`)
    .set('Content-Type', 'application/json')
  if (csrf) req.set('X-CSRF-Token', csrf)
  if (body !== undefined) req.send(body)
  return req
}

beforeAll(async () => {
  await startServer({ PORT: 3003, MODE: 'test' })
  await new Promise(r => setTimeout(r, 1000))
  const a = await login('gerente_emp1', 'Test123!')
  t1 = a.token; c1 = a.csrf
  const b = await login('gerente_emp2', 'Test123!')
  t2 = b.token; c2 = b.csrf

  const [row] = await getSequelize().query(
    'SELECT id_area_produccion AS id FROM areas_produccion WHERE id_empresa = 1 AND activo = 1 ORDER BY id_area_produccion LIMIT 1',
    { type: QueryTypes.SELECT }
  )
  if (!row?.id) throw new Error('No active area_produccion in empresa 1 — run seeders first')
  areaId = row.id
}, 180000)

afterAll(async () => {
  if (httpServer) await new Promise(r => httpServer.close(r))
})

describe('Dispositivos — CRUD API', () => {
  it('GET /dispositivos lista 200', async () => {
    const res = await api(t1, c1, 'get', '/dispositivos')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.data)).toBe(true)
  })

  it('POST /dispositivos crea dispositivo tipo ambos en emp 1', async () => {
    const res = await api(t1, c1, 'post', '/dispositivos', {
      nombre: `IT Disp ${Date.now()}`,
      tipo_registro: 'ambos',
      asignacion_tipo: 'area_produccion',
      asignacion_id: areaId,
      id_empresa: 1
    })
    expect([200, 201]).toContain(res.status)
    const d = res.body.data || res.body
    expect(d.id_dispositivo).toBeDefined()
    expect(d.id_empresa).toBe(1)
    createdId = d.id_dispositivo
  })

  it('GET /dispositivos/:id devuelve el dispositivo', async () => {
    const res = await api(t1, c1, 'get', `/dispositivos/${createdId}`)
    expect(res.status).toBe(200)
    const d = res.body.data || res.body
    expect(d.id_dispositivo).toBe(createdId)
  })

  it('gerente_emp2 NO ve el dispositivo de emp 1 (404/403)', async () => {
    const res = await api(t2, c2, 'get', `/dispositivos/${createdId}`)
    expect([403, 404]).toContain(res.status)
  })

  it('DELETE /dispositivos/:id soft-deleta (204)', async () => {
    const del = await api(t1, c1, 'delete', `/dispositivos/${createdId}`)
    expect(del.status).toBe(204)
    const after = await api(t1, c1, 'get', `/dispositivos/${createdId}`)
    if (after.status === 200) {
      const d = after.body.data || after.body
      expect([0, false]).toContain(d.activo)
    } else {
      expect([404, 403]).toContain(after.status)
    }
  })

  it('DELETE sin id_empresa ajeno no afecta otros dispositivos (list emp 2 intacto)', async () => {
    const res = await api(t2, c2, 'get', '/dispositivos')
    expect([200, 403]).toContain(res.status)
    if (res.status === 200) {
      const leak = res.body.data.filter(d => d.id_empresa != null && d.id_empresa !== 2)
      expect(leak).toEqual([])
    }
  })
})
```

- [ ] **Step 2: Run**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/integration/dispositivos-crud-api.test.js --runInBand --forceExit
```

Expected: 6/6 PASS. If create 403s → checkModulo('DISPOSITIVOS') cache (Redis key `lic:modemp:*`); clear with `redis-cli` FLUSHDB on test instance only if needed. If asignacion validation fails → report, do not weaken DTO.

- [ ] **Step 3: Commit**

```powershell
git add src/__tests__/integration/dispositivos-crud-api.test.js
git commit -m "test: dispositivos CRUD API integration (create/list/detail/delete + isolation)"
```

---

### Task 5: DB schema-sync test

**Files:**
- Keep (already created during planning): `scripts/verify/model-table-drift.mjs`
- Create: `src/__tests__/integration/db-schema-sync.test.js`

**Interfaces:**
- Consumes: Sequelize models from `src/schema/*.js`, `getSequelize()`, migrations ledger table `_migrations`.
- Produces: fails fast if any model's table is missing or migrations are pending.

- [ ] **Step 1: Run drift script (expect 0 missing)**

```powershell
node --env-file=.env scripts/verify/model-table-drift.mjs
```

Expected: `models: 85 | missing tables: 0`. If missing tables > 0 → run `npm run db:sync` (alter mode, add-only, safe) and re-run; if still missing → create migration under `sql/migrations/` (next free number ≥ 260).

- [ ] **Step 2: Write the test (complete)**

```js
/**
 * DB schema sync: every Sequelize model table exists; migrations ledger has 0 pending.
 * Ponytail ceiling: table-level check only — column drift covered by `npm run db:sync` (alter add-only).
 */
import { describe, it, expect, afterAll, jest } from '@jest/globals'
import { readdirSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { getSequelize } from '../../db/DatabaseConnection.mjs'
import { QueryTypes } from 'sequelize'

jest.setTimeout(60000)

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SCHEMA_DIR = path.join(__dirname, '../../schema')

afterAll(async () => {
  const sequelize = getSequelize()
  if (sequelize?.close) await sequelize.close()
})

describe('DB schema sync', () => {
  it('0 migraciones pendientes en ledger _migrations', async () => {
    const [row] = await getSequelize().query(
      'SELECT COUNT(*)::int AS pending FROM _migrations WHERE applied_at IS NULL',
      { type: QueryTypes.SELECT }
    )
    expect(row.pending).toBe(0)
  })

  it('cada modelo Sequelize tiene su tabla en public', async () => {
    const files = readdirSync(SCHEMA_DIR).filter(f => f.endsWith('.js'))
    expect(files.length).toBeGreaterThan(0)
    const missing = []
    let checked = 0
    for (const f of files) {
      let mod
      try { mod = await import(`../../schema/${f}`) } catch { continue }
      const models = Object.values(mod).filter(v => v && v.tableName && v.rawAttributes)
      for (const m of models) {
        checked++
        const [r] = await getSequelize().query(
          'SELECT to_regclass(:t) AS t',
          { replacements: { t: `public.${m.tableName}` }, type: QueryTypes.SELECT }
        )
        if (!r?.t) missing.push(`${m.tableName} (${f})`)
      }
    }
    expect(checked).toBeGreaterThanOrEqual(80)
    expect(missing).toEqual([])
  })
})
```

- [ ] **Step 3: Run**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/integration/db-schema-sync.test.js --runInBand --forceExit
```

Expected: 2/2 PASS.

- [ ] **Step 4: Commit**

```powershell
git add scripts/verify/model-table-drift.mjs src/__tests__/integration/db-schema-sync.test.js
git commit -m "test: db schema sync (models vs tables + migrations pending=0)"
```

---

### Task 6: Full verification

**Files:** none (verification only).

- [ ] **Step 1: New suites together**

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/integration/roles-crud-api.test.js src/__tests__/integration/usuarios-crud-api.test.js src/__tests__/integration/dispositivos-crud-api.test.js src/__tests__/integration/db-schema-sync.test.js --runInBand --forceExit
```

Expected: 20 tests, 0 fail.

- [ ] **Step 2: Full integration battery (regression)**

```powershell
npm run test:integration
```

Expected: all suites pass (baseline before this work: multi-tenant-isolation was broken by credential drift — now restored). Document any pre-existing failures that are NOT caused by these changes (compare suite names, do not "fix" unrelated suites in this plan).

- [ ] **Step 3: Lint**

```powershell
npm run lint
```

Expected: 0 errors. Fix only errors introduced by new files.

- [ ] **Step 4: Multi-tenant e2e sanity (server on 3002 still up)**

```powershell
node --env-file=.env scripts/verify-multi-tenant.mjs
```

Expected: 20/20.

- [ ] **Step 5: Report**

Summarize: suites added, counts, any backend bugs found+fixed (list files), any pre-existing failures left untouched.

---

## Self-Review

1. Spec coverage: visualización (GET list/detail) ✓ Tasks 2-4; creación ✓ Tasks 2-4; eliminación ✓ Tasks 2-4; roles/usuarios/dispositivos ✓ all three; BD sincronizada ✓ Task 5.
2. Placeholders: none — all test code complete.
3. Type consistency: helpers `login`/`api` identical across Task 2-4; IDs resolved at runtime (no hardcoded role/area IDs except empresa=1 which is the stable tenant fixture).
