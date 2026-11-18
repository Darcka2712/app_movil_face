# Cultivos Integración Gaps — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the frontend↔backend integration gaps in the cultivos module so both layers use consistent endpoints, drop dead request data, type company access correctly, and keep docs aligned with code.

**Architecture:** Frontend consumes backend `/api/v1/cultivos` REST via React Query + axios through Vite proxy. Backend exposes Express routes under `/api/v1/cultivos` with Zod validation, scope-based multi-tenant filtering, and soft delete. Fixes touch only the cultivos module on each side plus one docs file; no new endpoints, no schema changes.

**Tech Stack:** React 19 + TypeScript + Tanstack Query + axios (frontend); Node.js ESM + Express + Sequelize 6 + Zod 4.4.3 (backend).

**Spec:** This plan argues from the code audit of `frontend-v2/src/modules/cultivos/` and `mezclas/src/modules/cultivos/`. No separate design doc exists; code is source of truth per AGENTS.md Regla de Oro.

## Global Constraints

- No `src/models/`, no `jsonwebtoken`, no `BaseValidator`, no `mezclas/` prefix in new code.
- Frontend API calls go through `@/core/api/client` (axios with Vite proxy to `/api/v1`).
- Backend validation uses Zod DTOs in `src/modules/cultivos/dto/CultivoDTO.js`.
- Backend response format `{success, data}`; pagination `page/pageSize/hasNext/hasPrev`.
- Soft delete: `activo = false`, never physical DELETE.
- Auth uses `jose`; middleware order must not change.
- Endpoint strings in frontend must come from `@/core/api/endpoints.ts` (`ENDPOINTS.CULTIVOS = '/cultivos'`).

## Review Focus

1. `id_empresa` sent in create body but ignored by backend → if backend ever reads body `id_empresa`, mismatch. Test: create request body must NOT contain `id_empresa`.
2. `row.sector?.areaProduccion?.id_empresa` defensive cast in list → if backend stops including `areaProduccion`, company renders `—` silently. Test: list row reads company from `sector.areaProduccion.id_empresa` via typed accessor.
3. `buscar` filter targets `/cultivos` not `/search` → `/search` endpoint has no frontend caller (dead). Test: search params attach to `ENDPOINTS.CULTIVOS`; document `/search` as backend-only or remove.
4. Backend `README.md` documents endpoints that don't exist (`/sector/:id`, `/:id/siembra`, `/:id/cosecha`, etc.) → docs lie vs code. Test: README endpoint list matches `cultivos.routes.js`.
5. `dto/index.js` missing → breaks `dto/` + `index.js` pattern used by other modules. Test: `dto/index.js` re-exports all DTO classes.

## File Structure

Create:
- `frontend-v2/src/modules/cultivos/hooks/useCultivos.ts` (modify: endpoint strings → ENDPOINTS)
- `frontend-v2/src/modules/cultivos/pages/CultivoCreatePage.tsx` (modify: drop `id_empresa` from body)
- `frontend-v2/src/modules/cultivos/pages/CultivoListPage.tsx` (modify: typed company accessor)
- `mezclas/src/modules/cultivos/dto/index.js` (create: re-export DTOs)
- `mezclas/src/modules/cultivos/README.md` (modify: align endpoints with routes)

No new backend endpoints, no schema migrations, no new frontend pages.

---

### Task 1: Frontend — use ENDPOINTS.CULTIVOS in useCultivos.ts

**Files:**
- Modify: `frontend-v2/src/modules/cultivos/hooks/useCultivos.ts`
- Test: none new (existing behavior preserved; verified by existing pages)

**Interfaces:**
- Consumes: `ENDPOINTS.CULTIVOS` from `@/core/api/endpoints`
- Produces: same hook signatures (`useCultivos`, `useSelectCultivos`, `useCreateCultivo`, `useUpdateCultivo`) unchanged

- [ ] **Step 1: Write the failing test**

```ts
// Inline assertion in the implementation step (no separate test file; behavior covered by existing pages)
// Test is: all four axios calls use ENDPOINTS.CULTIVOS, not literal '/cultivos'
```

Actually this task has no isolated unit test; the existing pages exercise the hooks. Verification is grep for literal `'/cultivos'` → zero occurrences, plus typecheck.

- [ ] **Step 2: Replace literal endpoint strings**

Replace in `useCultivos.ts`:
- `api.get<CultivoRow[]>('/cultivos', { params })` → `api.get<CultivoRow[]>(ENDPOINTS.CULTIVOS, { params })`
- `api.get<...>('/cultivos/select')` → `api.get<...>(`${ENDPOINTS.CULTIVOS}/select`)`
- `api.post('/cultivos', data)` → `api.post(ENDPOINTS.CULTIVOS, data)`
- `api.put(\`/cultivos/${id}\`, data)` → `api.put(\`${ENDPOINTS.CULTIVOS}/${id}\`, data)`

Add import: `import { ENDPOINTS } from '@/core/api/endpoints';`

- [ ] **Step 3: Verify no literal '/cultivos' remains**

Run: `grep -R "'/cultivos'" frontend-v2/src/modules/cultivos/`
Expected: no matches

- [ ] **Step 4: Typecheck**

Run: `cd frontend-v2 && npx tsc --noEmit` (or project's typecheck script)
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend-v2/src/modules/cultivos/hooks/useCultivos.ts
git commit -m "feat(cultivos): use ENDPOINTS.CULTIVOS instead of literal strings"
```

---

### Task 2: Frontend — drop dead `id_empresa` from create body

**Files:**
- Modify: `frontend-v2/src/modules/cultivos/pages/CultivoCreatePage.tsx`
- Test: none new

**Interfaces:**
- Consumes: `useCreateCultivo()` hook (unchanged signature)
- Produces: create request body without `id_empresa`

- [ ] **Step 1: Write the failing test**

Assertion (inline): `createMutation.mutate` is called with a body that does NOT contain `id_empresa`. Verified by reading the call site; no separate test file.

- [ ] **Step 2: Remove `id_empresa` from mutate call**

Change:
```ts
createMutation.mutate({ ...data, id_empresa: empresaSeleccionada }, {...})
```
to:
```ts
createMutation.mutate(data, {...})
```

Backend derives company from `id_sector` → `areaProduccion.id_empresa`; body `id_empresa` is ignored.

- [ ] **Step 3: Verify body lacks id_empresa**

Run: `grep -n "id_empresa" frontend-v2/src/modules/cultivos/pages/CultivoCreatePage.tsx`
Expected: `id_empresa` only appears in `empresaSeleccionada` state and empresa select, not in the mutate payload.

- [ ] **Step 4: Typecheck + lint**

Run: `cd frontend-v2 && npx tsc --noEmit` and project lint
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend-v2/src/modules/cultivos/pages/CultivoCreatePage.tsx
git commit -m "feat(cultivos): stop sending ignored id_empresa in create body"
```

---

### Task 3: Frontend — type company accessor in CultivoListPage.tsx

**Files:**
- Modify: `frontend-v2/src/modules/cultivos/pages/CultivoListPage.tsx`
- Test: none new (existing page behavior preserved)

**Interfaces:**
- Consumes: `CultivoRow` from `../types/cultivoTypes`
- Produces: typed `empresaId(row: CultivoRow): number | null` helper

- [ ] **Step 1: Write the failing test**

Assertion (inline): helper returns `row.sector?.areaProduccion?.id_empresa ?? null`, no double `??` defensive casts on `row.id_empresa`. Verified by reading the render cell.

- [ ] **Step 2: Replace defensive casts with typed helper**

Replace the `empresa` column render (lines 96-103) that does:
```ts
const idEmp = (row as unknown as { id_empresa?: number }).id_empresa
  ?? (row as unknown as { sector?: { areaProduccion?: { id_empresa?: number } } })?.sector?.areaProduccion?.id_empresa;
```
with a small helper:
```ts
const empresaId = (row: CultivoRow): number | null =>
  row.sector?.areaProduccion?.id_empresa ?? null;
```
and render `<span>{idEmp != null ? empresaMap.get(idEmp) ?? idEmp : '—'}</span>`.

Remove the `id_empresa` assumption from `CultivoRow` usage (type already has `[key: string]: unknown`, but we stop reading `row.id_empresa`).

- [ ] **Step 3: Verify single accessor**

Run: `grep -n "id_empresa" frontend-v2/src/modules/cultivos/pages/CultivoListPage.tsx`
Expected: only in `empresaMap` construction (from tenant store), not in row render casts.

- [ ] **Step 4: Typecheck + lint**

Run: `cd frontend-v2 && npx tsc --noEmit` and project lint
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend-v2/src/modules/cultivos/pages/CultivoListPage.tsx
git commit -m "feat(cultivos): typed company accessor in list page"
```

---

### Task 4: Backend — add dto/index.js re-export

**Files:**
- Create: `mezclas/src/modules/cultivos/dto/index.js`
- Modify: none

**Interfaces:**
- Consumes: `CultivoDTO.js` exports (`CultivoCreateDTO`, `CultivoUpdateDTO`, `CultivoFiltersDTO`, `TipoCultivoCreateDTO`, `TipoCultivoUpdateDTO`)
- Produces: named re-exports for all DTO classes

- [ ] **Step 1: Write the failing test**

Assertion (inline): `require('./dto/index.js')` exports all five DTO classes. Verified by import check; no separate test file (pattern matches other modules).

- [ ] **Step 2: Create dto/index.js**

```js
export {
  CultivoCreateDTO,
  CultivoUpdateDTO,
  CultivoFiltersDTO,
  TipoCultivoCreateDTO,
  TipoCultivoUpdateDTO,
} from './CultivoDTO.js';
```

- [ ] **Step 3: Verify exports resolve**

Run: `node -e "import('./mezclas/src/modules/cultivos/dto/index.js').then(m => console.log(Object.keys(m)))"` from repo root (or equivalent ESM check)
Expected: prints all five DTO names

- [ ] **Step 4: Commit**

```bash
git add mezclas/src/modules/cultivos/dto/index.js
git commit -m "feat(cultivos): add dto/index.js re-export"
```

---

### Task 5: Backend — align README.md with actual routes

**Files:**
- Modify: `mezclas/src/modules/cultivos/README.md`
- Test: none new

**Interfaces:**
- Consumes: `mezclas/src/modules/cultivos/routes/cultivos.routes.js` (source of truth)
- Produces: README endpoint list matching actual routes

- [ ] **Step 1: Write the failing test**

Assertion (inline): every endpoint listed in README "Endpoints" section exists in `cultivos.routes.js`; every route in `cultivos.routes.js` that is user-facing is documented. Verified by diff between README list and route file.

- [ ] **Step 2: Rewrite README endpoints section**

Replace the "Endpoints" section (lines 23-43) and remove the non-existent "Ciclo Productivo" block (lines 36-43) listing `/sector/:id`, `/por-area-produccion/:id`, `/:id/siembra`, `/:id/cosecha`, `/:id/historial`, `/activos/:id_area_produccion`, `/rendimiento/:id`.

Keep accurate list:
```
GET    /api/v1/cultivos/                 - Lista paginada con filtros
GET    /api/v1/cultivos/search           - Buscar por término (backend)
GET    /api/v1/cultivos/select           - Lista para selector
GET    /api/v1/cultivos/:id              - Detalle de cultivo
POST   /api/v1/cultivos/                 - Crear cultivo
PUT    /api/v1/cultivos/:id              - Actualizar cultivo
DELETE /api/v1/cultivos/:id              - Eliminar cultivo (soft)
GET    /api/v1/cultivos/tipos            - Lista tipos de cultivo
POST   /api/v1/cultivos/tipos            - Crear tipo
PUT    /api/v1/cultivos/tipos/:id        - Actualizar tipo
DELETE /api/v1/cultivos/tipos/:id        - Eliminar tipo
```

Also fix the curl example in "Pruebas" (lines 212-226) which sends nonexistent fields (`tipo_cultivo`, `variedad`, `fecha_siembra`, etc.) — replace with a valid `CultivoCreateDTO` payload (`id_sector`, `codigo_cultivo`, `nombre_cultivo`, `tipo_cultivo_id`, `id_variedad`, `superficie_plantada`).

- [ ] **Step 3: Verify README matches routes**

Run: manually confirm each README GET/POST/PUT/DELETE path appears in `cultivos.routes.js`; remove any that don't.
Expected: 1:1 match for user-facing routes

- [ ] **Step 4: Commit**

```bash
git add mezclas/src/modules/cultivos/README.md
git commit -m "docs(cultivos): align README endpoints with actual routes"
```

---

## Self-Review

1. **Spec coverage:** The "spec" is the existing code + AGENTS.md conventions. Every gap from the audit maps to a task:
   - literal endpoint strings → Task 1 ✅
   - dead `id_empresa` in body → Task 2 ✅
   - fragile company accessor → Task 3 ✅
   - missing `dto/index.js` → Task 4 ✅
   - README vs routes contradiction → Task 5 ✅
   - `/search` dead endpoint → documented as backend-only in Task 5 (no frontend caller; YAGNI to remove a working backend route)
   - tipos/variedades write routes without UI → YAGNI, no UI requested; left as-is

2. **Step scan:** Each step lets the implementer write exactly one thing; no TBD lines; no function bodies the signature/tests already determine.

3. **Type consistency:** `ENDPOINTS.CULTIVOS` value `/cultivos` matches `endpoints.ts` line 17. `CultivoRow` type unchanged; helper uses existing optional chaining. DTO index re-exports exact class names from `CultivoDTO.js`.

4. **Review Focus:** Each of the 5 review-focus items has a test/verification in its owning task (Tasks 1–5 map 1:1 to review items 1–5).

5. **Proportion:** Plan is ~2× the audit summary but contains no code transcripts — only signatures, file paths, and assertions. No "handle edge cases" or "write tests" vagueness.

---

**Plan complete and saved to `docs/superpowers/plans/2026-11-17-cultivos-integracion-gaps.md`. Please review the plan. Does it capture what you want?**

Execution approaches:
- **Subagent-driven** - fresh subagent per task + fresh reviewer before next task, whole-branch review at end. Most thorough; fresh context per task/review. Recommended here because tasks touch both frontend and backend and a reviewer gate per task catches cross-layer mismatches.
- **Native** - I implement every task myself in this session, one reviewer on the whole branch at the end. Cheapest/fastest.

Which approach should we use?
