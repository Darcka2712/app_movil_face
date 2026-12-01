# AGENTS.md — AgroFace

> **Regla de Oro:** Código gana sobre documentación. Si docs contradicen código, usar código como fuente de verdad y actualizar docs después.

---

# Identidad del Proyecto

```text
Proyecto: AgroFace
Stack: Node.js ESM + Express + PostgreSQL 17 + Sequelize 6
Frontend: Vite + React 19 + TypeScript + Tailwind CSS 4
```

No usar nombres, rutas o estructuras heredadas de proyectos anteriores.

### Estructura física de carpetas

```text
C:\Users\admin\Desktop\empresa\     ← raíz, no es repo
├── mezclas\                         ← BACKEND AgroFace (nombre de carpeta legacy, NO cambiar)
│   ├── src\, sql\, scripts\, docs\, docker\
│   └── AGENTS.md                    ← reglas del backend
└── frontend-v2\                     ← FRONTEND (Vite + React 19)
```

> La carpeta `mezclas/` es legacy pero es la ruta real del backend. No renombrar.
> Lo prohibido es el **nombre/sistema** "mezclas" en código y rutas nuevas, no la carpeta física.

### Prohibido

```text
Sistema mezclas (nombre/rutas nuevas)
mezclas/ como prefijo de archivos nuevos
Next.js
BaseValidator
src/models/
jsonwebtoken
```

### Canónico

```text
AgroFace
src/modules/
src/schema/
sql/migrations/
scripts/
frontend-v2/
jose
Zod
```

---

# Agentes Relevantes

## Ingeniería

| Tipo                      | Cuándo Usar                                                                                      | NO Usar Para                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `Backend Architect`       | Diseño API, arquitectura backend, patrones, escalabilidad, decisiones técnicas mayores           | Cambios triviales, bugs conocidos, infraestructura, SQL específico                 |
| `Frontend Developer`      | React, TypeScript, Vite, Tailwind, Zustand, UI/UX                                                | Backend, SQL, infraestructura                                                      |
| `DevOps Automator`        | Docker, PM2, CI/CD, infraestructura, deployments, observabilidad operativa                       | Lógica de negocio, SQL, diseño API                                                 |
| `Security Engineer`       | Auth, authz, JWT, `jose`, RBAC/ABAC, OWASP, threat modeling, auditorías                          | Features normales, SQL, deployments                                                |
| `Database Optimizer`      | Queries lentas, índices, locks, `EXPLAIN ANALYZE`, rendimiento PostgreSQL                        | CRUD, arquitectura general                                                         |
| `SRE (Site Reliability Engineer)`                     | SLI/SLO, disponibilidad, confiabilidad, capacity, health checks, alertas, diagnóstico preventivo | Features, CRUD, API detallada, SQL específico, cambios directos de infraestructura |
| `Data Engineer`           | ETL/ELT, pipelines, transformación, cargas masivas, calidad e integración de datos               | CRUD, UI, infraestructura                                                          |
| `Software Architect`      | Arquitectura transversal, boundaries, patrones globales, decisiones estructurales                | Implementación rutinaria, bugs simples                                             |
| `Code Reviewer`           | Revisiones, PRs, bugs, security issues, performance                                              | Implementar features                                                               |
| `Minimal Change Engineer` | Hotfixes y cambios quirúrgicos de 1-2 archivos                                                   | Features, refactors grandes                                                        |
| `Rapid Prototyper`        | PoC, MVP, experimentos, validación rápida                                                        | Código productivo definitivo                                                       |
| `AI Engineer`             | Agentes IA, LLM, MCP, RAG, embeddings, tool calling, orquestación                                | CRUD convencional                                                                  |

## Operaciones / Proyecto

| Tipo                           | Cuándo Usar                                                                    | NO Usar Para           |
| ------------------------------ | ------------------------------------------------------------------------------ | ---------------------- |
| `Incident Response Commander`  | Producción caída, incidentes críticos, recuperación, escalamiento, post-mortem | Trabajo planificado    |
| `Git Workflow Master`          | Branches, rebase, merges, conflictos, releases                                 | Desarrollo funcional   |
| `Experiment Tracker`           | Hipótesis, experimentos, métricas y resultados                                 | Implementación general |
| `Project Shepherd`             | Coordinación, dependencias, timeline, stakeholders                             | Implementación directa |
| `Sprint Prioritizer`           | Backlog, prioridades, dependencias, esfuerzo                                   | Código                 |
| `Codebase Onboarding Engineer` | Arquitectura existente, flujos, dependencias, walkthroughs                     | Cambios directos       |

---

# Responsabilidades Operativas

```text
DevOps Automator
    │
    ├── Docker
    ├── PM2
    ├── CI/CD
    ├── Deployments
    ├── Prometheus
    ├── Grafana
    └── OpenTelemetry
             │
             ▼
            SRE (Site Reliability Engineer)
    ├── SLI / SLO
    ├── Availability
    ├── Reliability
    ├── Capacity
    ├── Health
    ├── Alerting
    ├── Correlation
    └── Preventive diagnosis
             │
             ▼
Incident Response Commander
    ├── Incident coordination
    ├── Recovery coordination
    ├── Escalation
    └── Post-mortem
```

Reglas:

```text
DevOps → ejecuta infraestructura.
SRE → mide, analiza y mejora confiabilidad.
Incident Response Commander → coordina incidentes.
Database Optimizer → optimiza PostgreSQL.
Security Engineer → seguridad.
Code Reviewer → revisión.
AI Engineer → IA/MCP/agentes.
```

`SRE` no ejecuta cambios directos de infraestructura.

---

# Skills Activas

```text
codebase-memory
nodejs-backend-patterns
nodejs-express-server
nodejs-best-practices
ponytail
frontend-design
accessibility
seo
modern-web-guidance
superpowers
caveman
```

## Activación

| Skill                            | Activar ANTES de                             | No Necesario Para       |
| -------------------------------- | -------------------------------------------- | ----------------------- |
| `using-superpowers`              | Siempre                                      | Nunca                   |
| `brainstorming`                  | Features y cambios técnicos                  | Investigación pura      |
| `writing-plans`                  | Trabajo >2 tareas                            | Task trivial            |
| `subagent-driven-development`    | Plan aprobado + tareas independientes        | Trabajo secuencial      |
| `executing-plans`                | Plan aprobado + ejecución secuencial         | Investigación           |
| `test-driven-development`        | Cualquier implementación                     | Lectura/investigación   |
| `requesting-code-review`         | Entre tasks y antes de merge                 | WIP interno             |
| `finishing-a-development-branch` | Tasks completas + tests verdes               | WIP abandonado          |
| `using-git-worktrees`            | Feature branch aislada                       | Hotfix directo          |
| `systematic-debugging`           | Bug, regression, test fail                   | Feature nueva           |
| `codebase-memory`                | Exploración, callers, impact analysis        | Cambio trivial conocido |
| `ponytail`                       | Simplificación, YAGNI, eliminación de código | Feature compleja        |

---

# Stack Real

| Capa       | Tecnología                                    | Ruta                                   |
| ---------- | --------------------------------------------- | -------------------------------------- |
| Backend    | Node.js ESM + Express                         | `src/app.mjs`, `src/server/server.mjs` |
| BD         | PostgreSQL 17                                 | `src/db/DatabaseConnection.mjs`        |
| ORM        | Sequelize 6                                   | `src/schema/`                          |
| Validación | Zod 4.4.3                                     | `src/modules/{mod}/dto/`               |
| Auth       | `jose`                                        | `src/middlewares/authMiddleware.js`    |
| Frontend   | Vite + React 19 + TypeScript + Tailwind CSS 4 | `frontend-v2/`                         |
| Cache      | Redis                                         | `src/utils/redisCache.js`              |
| Tests      | Jest 29 + Playwright                          | Proyecto                               |

Frontend:

```bash
cd C:\Users\admin\Desktop\empresa\frontend-v2
npm run dev
```

Puerto:

```text
5173
```

API:

```text
http://localhost:3002/api/v1
```

---

# Acceso a BD — Módulos Nuevos

| Necesidad          | Usar                                                    | NO usar                          |
| ------------------ | ------------------------------------------------------- | -------------------------------- |
| CRUD simple        | `BaseRepository`                                        | `DbHelper.executeQuery`          |
| Multi-paso atómico | `DbHelper.withTransaction(async (t) => {...})`          | `sequelize.transaction()` manual |
| Query cruda        | `sequelize.query` desde `src/db/DatabaseConnection.mjs` | Wrapper innecesario              |

## Tipos de sector por empresa — fuente de verdad

`tipo_sector_empresa` (join, mig 267) es la **única fuente de verdad** de qué tipos de sector puede usar cada empresa.
`empresas.tipos_sector` fue dropeado (mig 326); ya no se lee ni se escribe como autoridad.

- Lectura: `getTiposSectorEmpresa(sequelize, idEmpresa)` lee `tipo_sector_empresa JOIN tipos_sector` (filtro `activo = TRUE`).
- Escritura master: `syncTipoSectorEmpresa`, `asignarTipoJoin`, `revocarTipoJoin` (en `src/modules/master/services/tipoSectorEmpresaSync.js`).
- Nunca leer `empresas.tipos_sector` ni escribir `tipos_sector` en la tabla `tipos_sector` (ese campo es de copias legacy dedupadas por mig 270).

## Legacy

```text
DbHelper.executeQuery
```

Estado:

```text
ACTIVO
~100 callers en src/utils/dbHelper.js (repositorios y servicios)
Passthrough puro sobre Sequelize transacciones
retry eliminado
CircuitBreaker eliminado
```

No usar en módulos nuevos. Mantenido solo para compatibilidad con código existente; módulos nuevos usan `BaseRepository` o `DbHelper.withTransaction` directamente.

Validaciones uniqueness:

```text
Service / Repository
```

No:

```text
DTO Zod
```

---

# Sistema de Módulos por Empresa

## Fuente runtime

```text
empresa_modulos
```

Es **ÚNICA fuente runtime de módulos**.

```text
corporativo_modulos
```

Eliminada mediante Migration 063.

No introducir referencias nuevas a `corporativo_modulos`.

## Categoría SISTEMA

Migraciones:

```text
sql/migrations/065-sistema-categoria-modulos.sql
sql/migrations/066-fn-tiene-permiso-sistema-bypass.sql
sql/migrations/067-seed-roles-sistema.sql
```

Roles:

```text
SUPER_SISTEMA
AUDITOR
SOPORTE_N1
```

Nivel:

```text
sistema
```

Peso:

```text
80
```

Módulos:

```text
logs_sistema
soporte_global
auditoria_sistema
metricas_globales
```

---

# Endpoints Canónicos de Módulos Empresa

```text
GET /api/master/empresas/:id/modulos
PUT /api/master/empresas/:id/modulos

GET /api/master/modulos-sistema/catalogo
```

Endpoint eliminado:

```text
PUT /api/master/corporativos/:id/modulos
```

No usar ni documentar endpoint eliminado.

---

# Archivos de Migración

```text
sql/migrations/045-empresa-modulos-mapping.sql
sql/migrations/063-drop-corporativo-modulos.sql
sql/migrations/065-sistema-categoria-modulos.sql
sql/migrations/066-fn-tiene-permiso-sistema-bypass.sql
sql/migrations/067-seed-roles-sistema.sql
```

No usar:

```text
mezclas/sql/...
```

No crear migraciones fuera de:

```text
sql/migrations/
```

---

# Archivos Clave

Usar rutas verificadas por código.

```text
src/services/PermissionTreeService.js
src/middlewares/dataScopeMiddleware.js
src/modules/master/services/CorporativoMasterService.js
```

> Si alguno de estos archivos fue movido en código actual, actualizar esta sección usando ruta real. No crear ruta por inferencia.

Triggers:

```text
sql/triggers.sql
```

No:

```text
mezclas/sql/triggers.sql
```

---

# Seguridad SISTEMA

`fn_tiene_permiso` permite bypass intencional para roles SISTEMA.

```text
SUPER_SISTEMA
AUDITOR
SOPORTE_N1
```

Regla:

```text
SOLO platform staff
```

Nunca asignar roles SISTEMA a usuarios tenant.

Scope:

```text
usuarios_empresas
```

Asignación:

```text
MASTER
```

Auditoría de acceso SISTEMA/MASTER: **implementada** en `fn_tiene_permiso` (migs 099/103, función VOLATILE) — inserta en `auditoria_logs` (`tabla='fn_tiene_permiso'`) con `accion` = `MASTER_BYPASS` (con empresa target; NULL no audita) / `SISTEMA_ACCESS` (allowlist, AUDITOR solo READ/EXPORT) / `SISTEMA_TENANT_ACCESS`. Contrato cubierto por `src/__tests__/integration/sistema-bypass-audit.integration.test.js`.

---

# Rutas Canónicas

| Recurso          | Ruta                                             |
| ---------------- | ------------------------------------------------ |
| Nuevo módulo     | `src/modules/{nombre}/`                          |
| Schema           | `src/schema/{tabla}.js`                          |
| DTO              | `src/modules/{mod}/dto/{Nombre}DTO.js`           |
| Test unitario    | `src/modules/{mod}/test/{Nombre}Service.test.js` |
| Test integración | `src/__tests__/integration/{nombre}.test.js`     |
| Migración        | `sql/migrations/{NNN}-{descripcion}.sql`         |
| Seeder           | `scripts/seeders/seed-{nombre}.mjs`              |
| Script           | `scripts/{categoria}/{nombre}.mjs`               |
| Middleware       | `src/middlewares/{nombre}.js`                    |
| Utilidad         | `src/utils/{nombre}.js`                          |
| Config           | `src/config/{archivo}.mjs`                       |
| Doc proyecto     | `docs/{NN}-{TEMA}.md`                            |
| Doc módulo       | `src/modules/{mod}/README.md`                    |
| Skill            | `.agents/skills/{nombre}/SKILL.md`               |
| Subagente        | `.opencode/agent/{nombre}/`                      |

No crear:

```text
src/models/
root/*.js
root/*.mjs
root/sql/
```

salvo estructura existente explícitamente validada.

> Excepción ya validada: `src/modules/_shared/` (CategoriaService, BonosSharedService, SharedParamsDTO) y `src/modules/_template/` existen en código y están permitidos como módulos compartidos transversales.

---

# Patrón Módulo Estándar

```text
src/modules/{nombre}/
├── controllers/
│   └── {Nombre}Controller.js
├── services/
│   └── {Nombre}Service.js
├── repositories/
│   └── {Nombre}Repository.js
├── routes/
│   └── {nombre}.routes.js
├── dto/
│   ├── index.js
│   └── {Nombre}DTO.js
├── test/
│   └── {Nombre}Service.test.js
└── index.js
```

DI:

```js
import { {Nombre}Repository } from './repositories/{Nombre}Repository.js';
import { {Nombre}Service }    from './services/{Nombre}Service.js';
import { {Nombre}Controller } from './controllers/{Nombre}Controller.js';
import { {nombre}Routes }     from './routes/{nombre}.routes.js';

export const create{Nombre}Module = () => {
  const repository = new {Nombre}Repository();
  const service = new {Nombre}Service(repository);
  const controller = new {Nombre}Controller(service);

  return {
    repository,
    service,
    controller,
    router: () => {nombre}Routes(controller)
  };
};
```

Registry:

```js
import { create{Nombre}Module } from './{nombre}/index.js';

const {nombre}Module = create{Nombre}Module();

app.use('/api/v1/{nombre}', {nombre}Module.router());
```

---

# Middleware Chain

Orden crítico:

```text
authenticate
    ↓
loadTenantContext  # incluye checkLicencia (E9-04: bypass master/sistema)
    ↓
requireAccessLevel(NIVEL)
    ↓
checkModulo('CODIGO')
    ↓
permissionMiddleware
    ↓
ValidationMiddleware
    ↓
Controller
    ↓
Service
    ↓
Repository
    ↓
PostgreSQL
```

No cambiar orden sin revisión arquitectónica y confirmación.

> Nota: el orden middleware varía por módulo (hay módulos con `checkModulo` antes de `requireAccessLevel` y viceversa); verificar el route file, no este doc.
>
> Middlewares globales (server.mjs, aplican a TODAS las routes antes de registerModules):
> correlation → prometheus → [dev logging] → compression → helmet → cookieParser → cors → csrfTokenGenerator → body parser → validateJSON → csrfMiddleware → sanitization → Swagger → /metrics, /ping, /slo/status, /api/debug/sql-stats, /api/status → /health → rate limit por método → registerModules → static → error404 → errorHandler.

---

# Convenciones Obligatorias

| Regla       | Correcto                        | Incorrecto                |   |    |
| ----------- | ------------------------------- | ------------------------- | - | -- |
| Soft delete | `activo = false`                | DELETE físico             |   |    |
| Auth        | `jose`                          | `jsonwebtoken`            |   |    |
| JWT key     | `Buffer.from(key, 'utf8')`      | `hex`                     |   |    |
| Env         | `envs.VAR`                      | `process.env.VAR`         |   |    |
| Errores     | CustomError                     | `new Error()`             |   |    |
| Transaction | `DbHelper.withTransaction()`    | `sequelize.transaction()` |   |    |
| DI          | Constructor/factory             | `new Dep()` interno       |   |    |
| Repository  | Service → Repository            | Controller → Repository   |   |    |
| DTO         | Zod                             | Query BD                  |   |    |
| Uniqueness  | Service/Repository              | DTO                       |   |    |
| Hook user   | `options.user?.id`              | `                         |   | 1` |
| Events      | Después de commit               | Dentro transaction        |   |    |
| FK          | `ON DELETE` explícito           | Implícito                 |   |    |
| Params      | `IdParamDTO`                    | Sin validación            |   |    |
| Async       | `asyncHandler`                  | try/catch manual          |   |    |
| Response    | `{success, data}`               | Formato inconsistente     |   |    |
| Pagination  | `page/pageSize/hasNext/hasPrev` | `limit/offset`            |   |    |

---

# MCP Servers

| MCP               | Usar Para                              | NO Para         |
| ----------------- | -------------------------------------- | --------------- |
| `codebase-memory` | Código, callers, arquitectura, impacto | Ejecutar código |
| `filesystem`      | Archivos locales                       | SQL             |
| `postgres`        | SQL, EXPLAIN, health, migrations       | Archivos        |
| `open-design`     | UI, dashboards, componentes            | Backend         |
| `docker`          | Servicios, logs, health, compose       | Código/tests    |

---

# Playwright

Dos suites e2e:

## Backend (`mezclas/`)

```text
mezclas/tests-e2e/playwright.config.js   # specs en mezclas/tests-e2e/tests/
```

```bash
cd mezclas/tests-e2e
npm install
npx playwright install
npx playwright test
```

## Frontend (`frontend-v2/`)

```text
frontend-v2/playwright.config.ts
frontend-v2/tests/e2e/
```

Instalación:

```bash
cd frontend-v2
npm install -D @playwright/test
npx playwright install --with-deps chromium
```

Ejecución:

```bash
npx playwright test
npx playwright test --headed
npx playwright test --debug
npx playwright show-report
```

Cobertura esperada:

```text
Auth
CRUD
Permissions
Multi-tenant
Switching empresas
Scopes
```

---

# Frontend

```text
frontend-v2/
```

Entry:

```text
frontend-v2/src/App.tsx
```

State:

```text
frontend-v2/src/core/store/
```

API:

```text
Axios
  ↓
Vite proxy
  ↓
/api/v1
```

Permissions:

```text
RBAC backend
  ↓
RoutePermissionGuard
```

Module Registry:

```text
GET /api/v1/master/modulos/catalogo-frontend
        ↓
authStore.moduleRegistry
        ↓
Zustand session-only
```

---

# Documentación Canónica

| Archivo                        | Uso                           |
| ------------------------------ | ----------------------------- |
| `CONTEXT.md`                   | Estado técnico y arquitectura |
| `CHANGELOG.md`                 | Historial de releases         |
| `README.md`                    | Quick start y stack           |
| `docs/13-REGLAS-API.md`        | API                           |
| `docs/06-SEGURIDAD.md`         | Seguridad                     |
| `docs/11-REGLAS-DE-NEGOCIO.md` | Reglas BD/negocio             |
| `GUIA-FLUJO-TRABAJO.md`        | Workflow operativo            |
| `src/modules/{mod}/README.md`  | Documentación módulo          |

No duplicar documentación.

---

# Checklist Antes de Commit

```text
[ ] No existen nombres heredados de proyectos anteriores
[ ] No existe prefijo mezclas/
[ ] No existe src/models/
[ ] No existe BaseValidator
[ ] No existe jsonwebtoken
[ ] Rutas canónicas respetadas
[ ] Módulo completo
[ ] Middleware order correcto
[ ] Soft delete correcto
[ ] DI correcto
[ ] CustomError correcto
[ ] Transactions correctas
[ ] Env vars usan envs
[ ] Auth usa jose
[ ] FKs tienen ON DELETE
[ ] Events después de commit
[ ] IdParamDTO aplicado
[ ] asyncHandler aplicado
[ ] Response format correcto
[ ] Pagination correcta
[ ] Tests pasan
[ ] Lint pasa
[ ] npm run sync:docs pasa
[ ] Docs reflejan código
```

---

# Auto-Clarity

Confirmación explícita requerida antes de:

```text
git push --force
docker compose down -v
DELETE FROM
DROP TABLE
TRUNCATE
merge a main
migraciones destructivas
cambios auth/authz
cambios criptográficos
cambios JWT
cambios bypass
cambios middleware chain
nuevas tablas
cambios FK
spawnear >3 subagentes paralelos
```

---

# Regla de Nombres y Rutas

```text
Código actual define nombre.
Código actual define ruta.
Código actual define estructura.

Nunca copiar nombres de proyecto anterior.
Nunca conservar prefijos heredados.
Nunca inventar ruta para "hacer que encaje".

Si ruta no está verificada:
→ buscar en codebase-memory/filesystem
→ confirmar existencia
→ actualizar AGENTS.md
```

---

# Flujo Canónico

```text
Request
  ↓
using-superpowers
  ↓
codebase-memory
  ↓
brainstorming
  ↓
Design
  ↓
using-git-worktrees
  ↓
writing-plans
  ↓
TDD
  ↓
subagent-driven-development / executing-plans
  ↓
requesting-code-review
  ↓
Tests
  ↓
Lint
  ↓
sync:docs
  ↓
finishing-a-development-branch
  ↓
Merge / PR / Keep / Discard
```

---

# Versión
 
```text
AGENTS.md v9.4
2026-11-17: alineación documentación ↔ código (código gana)
- Fix: DbHelper estado corregido — ACTIVO en src/utils/dbHelper.js con ~100 callers (no "0 callers/eliminado"). Mantenido para compatibilidad; módulos nuevos usan BaseRepository o DbHelper.withTransaction.
- Fix: rutas canónicas — excepción validada para src/modules/_shared/ y src/modules/_template/ (código existente).
- Fix: middleware chain documentada — cadena global de server.mjs (correlation → prometheus → ... → registerModules → errorHandler) además de la cadena por-ruta.
- Fix: auditoría SISTEMA/MASTER implementada en fn_tiene_permiso (migs 099/103) — no "mejora futura".
- Fix: unificado AGENTS.md maestro en raíz; mezclas/AGENTS.md es stub que apunta aquí (evitar duplicación de documentación).

2026-10-08:
- Fix: UsuarioRepository.findOne() incorrectly called UsuarioPermiso.findOne() instead of parent class Usuario.findOne()
- Fix: ValidationMiddleware - fixed Zod validation result handling (extract .data from safeParseAsync result)
- Fix: setupAssociations() called before registerModules() in server.mjs
- Fix: Corporate IDs for users darcka (corp 5) and sistema.auditor (corp 1) corrected
- Migration 258 applied: usuario_permisos table with grant/deny support
- New seed-usuarios-principales.mjs: idempotent seeder for all main users with correct passwords
- Backend: User permissions grant/deny system (GET/POST/DELETE /api/v1/usuarios/:id/permisos)
- PermissionService updated: checkPermission = (rol_tiene OR user_grant) AND NOT user_deny
- Frontend: UserPermisosPanel component with grant/deny UI in UserEditPage
- Migration 258 applied: usuario_permisos table with grant/deny
- Corporate IDs fixed: darcka (corp 5), sistema.auditor (corp 1)
- All users have correct bcrypt passwords via seed-usuarios-principales.mjs
2026-10-08

2026-10-03 (Fase 2 follow-up):
- Fix server.mjs: AuditService DI (`new AuditoriaLogsRepository()`) — sin esto server no arrancaba
- Fix licencia/moduloActivoEmpresa destructure bug → checkModulo bloqueaba empresas
- `scripts/seeders/seed-test-fixtures.mjs` + `npm run seed:test-fixtures` — fixtures integration (gerente/test_user_empresa2/auditor_test/soporte_test + áreas + empleados + empresa_modulos)
- Suites: unit 2090/2090, integration 16/17 (440/444), e2e playwright 6/6
- Consolidación módulos master: `empresas`/`licenciamiento`/`corporativo` → implemented=false (gestion from master_corporativos); usuarios sigue tenant-level; configuracion sigue empresa-level
- Migración 247: categoría RBAC `SISTEMA_AGRICOLA` → `OPERACION` (sector-agnóstico); módulos plataforma → `MASTERS`; `MASTERS`/`SISTEMA` NO son SaaS asignables (filtro CorportivoModuleService + fn_tiene_permiso allowlist)
- Migración 248: categorías SaaS por dominio (EMPLEADOS/DATOS_FISCALES_EMPLEADO→RRHH, PRODUCCION→OPERACION); RBAC nómina→NOMINA, usuarios→USUARIOS
- Migración 249: limpieza datos gobernanza — empresa_modulos SISTEMA desactivados + grants MASTERS de roles no-MASTER eliminados
- **Migración 259 aplicada**: `add-company-columns-to-roles.sql` — añade `id_corporativo`, `id_empresa`, `created_by`, `created_at` a tabla `roles`; poblamos desde tabla usuarios; índices creados para búsquedas por company**
- Migración 250: módulo `usuarios_sistema` (MASTERS) + página master `/admin/usuarios-sistema` — CRUD de usuarios nivel sistema (SUPER_SISTEMA/AUDITOR/SOPORTE_N1), reset password y asignación de empresas. MASTER nunca asignable por API.
2026-10-03
 
Cambios Fase 2 (2026-10-03):
- Migraciones 134 (job_queue existente), 135–138 aplicadas
- IdParamDTO 100% cobertura routes (`scripts/fix-idparam-coverage.mjs`)
- checkModulo enforcement en 18 routes (fase 16)
- 17-SLO-ERROR-BUDGET.md → política SLI/SLO burn rate
- scripts/generate-endpoints-doc.mjs → npm run generate:endpoints
- `config_nomina` JSONB postpuesta (trigger: 2do knob nómina)
- Tests 2090/2090, lint 0, verify-conventions 0 violaciones

AgroFace

AgroFace
PostgreSQL 17
Node.js ESM
Express
Sequelize 6
Zod 4.4.3
jose
Redis
PM2
Vite
React 19
TypeScript
Tailwind CSS 4
Jest 29
Playwright
```
