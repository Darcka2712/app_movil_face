# Auditoría AgroFace — Plan de Remediación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (- [ ]) syntax for tracking.

**Goal:** Resolver todos los hallazgos de la auditoría técnica completa (26 items) para alcanzar producción-ready (target ≥90/100)

**Architecture:** Plan organizado en 4 fases por prioridad (P0-P3). Cada fase produce software testeable independientemente. Fase 1 = bloqueadores absolutos. Fase 2 = riesgos altos multi-tenant/seguridad. Fase 3 = deuda técnica y calidad. Fase 4 = mejoras estratégicas frontend.

**Tech Stack:** Node.js ESM + Express + Sequelize 6 + PostgreSQL 17 + Redis + Vite + React 19 + TypeScript + Tailwind 4 + Zod 4 + Jest

## Global Constraints

- **Node:** >21.6.2 | **npm:** >10.2.4 | **PostgreSQL:** 17
- **Validación:** Solo Zod schemas en src/modules/{mod}/dto/ — nunca Joi, nunca BaseValidator custom
- **Auth:** JWT via jose (nunca jsonwebtoken) + bcrypt 12 rounds
- **Multi-tenant:** ABAC scope + id_empresa filter en TODAS las queries | Soft delete activo = 0 (nunca DELETE)
- **Backend:** Factory + DI pattern | envs desde src/config/env.mjs (nunca process.env directo) | Errores: solo CustomError subclasses
- **Frontend:** Todo dinámico desde backend (registry, rutas, permisos) — cero hardcodeo
- **Tests:** Jest 29 | 825 tests passing | Coverage threshold: branches 60%, functions 65%, lines 70%, statements 70%
- **Lint:** ESLint 9 | 0 errors, 0 warnings target | npm run lint debe pasar en CI
- **Commits:** Conventional Commits | Subject ≤50 chars | Body solo cuando why no obvio

---

## FASE 1: BLOQUEADORES CRÍTICOS P0 (Sprint 1 — 1 semana)

**Objetivo:** Código ejecutable, CI limpio, health checks operativos

### Task 1.1: Fix CorporativoMasterService

**Files:**
- Modify: src/modules/master/services/CorporativoMasterService.js:593 (undefined activar)
- Modify: src/modules/master/services/CorporativoMasterService.js:311-320 (eliminar toggleModuloEmpresa duplicado v1)
- Modify: src/modules/master/services/CorporativoMasterService.js:848-860 (eliminar _validateCorporativoOwnership duplicado)
- Modify: src/modules/master/services/CorporativoMasterService.js:701 (remover tipoAnterior unused)

**Steps:**
1. Write failing test para toggleModuloEmpresa
2. Run test to verify it fails
3. Fix línea 593 — activar → activo
4. Eliminar método duplicado toggleModuloEmpresa (líneas 311-320)
5. Eliminar método duplicado _validateCorporativoOwnership (líneas 848-860)
6. Remover tipoAnterior unused (línea 701)
7. Run tests y lint
8. Commit

### Task 1.2: Fix AuditoriaLogsRepository — duplicate class members

**Files:**
- Modify: src/modules/auditoria_logs/repositories/AuditoriaLogsRepository.js:334-360

**Steps:**
1. Identificar cuál implementación mantener (comparar ambas)
2. Eliminar duplicados (mantener la más completa)
3. Run tests y lint
4. Commit

### Task 1.3: Fix PuestoDTO — repo undefined

**Files:**
- Modify: src/modules/puestos/dto/PuestoDTO.js:37
- Modify: src/modules/puestos/services/PuestoService.js

**Steps:**
1. Write failing test para validación unicidad en service
2. Run test to verify it fails
3. Remover validación async del DTO (línea 37)
4. Agregar validación en PuestoService.create/update
5. Run tests y lint
6. Commit

### Task 1.4: Fix health.routes.mjs — import faltante

**Files:**
- Modify: src/server/health.routes.mjs:138

**Steps:**
1. Remover endpoint /health/pool y import
2. Run tests y lint
3. Commit

### Task 1.5: Fix ESLint errors restantes

**Files:**
- Modify: src/modules/master/services/CorporativoMasterService.js:598 — aid → por

**Steps:**
1. Run lint completo
2. Commit

### Task 1.6: Verificación integral Fase 1

**Steps:**
1. Ejecutar test suite completo (825 tests passing)
2. Ejecutar lint completo (0 errors)
3. Verificar servidor inicia
4. Commit final Fase 1

---

## FASE 2: RIESGOS ALTOS MULTI-TENANT / SEGURIDAD / ESCALABILIDAD (Sprint 2 — 2 semanas)

**Objetivo:** Aislamiento multi-tenant correcto, seguridad logs, performance índices, integridad referencial

### Task 2.1: Fix fn_tiene_permiso — soporte scope ABAC

**Files:**
- Modify: sql/triggers.sql:13-84
- Create: sql/migrations/069-fn-tiene-permiso-abac-scope.sql

**Steps:**
1. Write test integración para listado sin id_empresa
2. Modificar fn_tiene_permiso para scope NULL
3. Ejecutar migración
4. Run tests integración
5. Commit

### Task 2.2: Índices críticos BD

**Files:**
- Create: sql/migrations/070-critical-indexes.sql

**Steps:**
1. Crear migración con índices (refresh_tokens, empresa_modulos, modulos_sistema, FK usuarios, CHECK tipo_usuario)
2. Ejecutar migración
3. Verificar índices creados
4. Run tests
5. Commit

### Task 2.3: Secrets en logs — fix redact()

**Files:**
- Modify: src/core/base/BaseController.js:5-21
- Create: src/core/base/__tests__/redact.test.js

**Steps:**
1. Write failing tests para redact
2. Run test to verify fails
3. Fix redact function (ya recursiva, verificar)
4. Run tests y lint
5. Commit

### Task 2.4: Rate limiting por método HTTP

**Files:**
- Modify: src/middlewares/rateLimitMiddleware.js
- Modify: src/server/server.mjs:207

**Steps:**
1. Definir writeRateLimit en rateLimitMiddleware.js
2. Aplicar en server.mjs por método HTTP
3. Run tests
4. Commit

### Task 2.5: Eliminar acoplamiento circular Bonos

**Files:**
- Create: src/modules/_shared/services/BonosSharedService.js
- Modify: src/modules/bonos_reglas/services/BonosReglasService.js
- Modify: src/modules/bonos_aplicados/services/BonosAplicadosService.js
- Modify: src/modules/registry.js:137-150

**Steps:**
1. Crear BonosSharedService con lógica compartida
2. Refactor BonosReglasService y BonosAplicadosService
3. Actualizar registry.js — inyectar shared service
4. Run tests bonos
5. Commit

### Task 2.6: Verificación integral Fase 2

**Steps:**
1. Test suite completo
2. Test integración multi-tenant
3. Lint
4. Commit final Fase 2

---

## FASE 3: DEUDA TÉCNICA Y CALIDAD (Sprint 3 — 3-4 semanas)

### Task 3.1: Estandarizar activo SMALLINT(0,1) + CHECK

### Task 3.2: Limpiar schemas Zod no usados en DTOs

### Task 3.3: TypeScript strict mode en frontend

### Task 3.4: Prefix _ params no usados + ESLint argsIgnorePattern

### Task 3.5: Verificación integral Fase 3

---

## FASE 4: FRONTEND ARQUITECTURA DINÁMICA (Sprint 4 — 2-3 semanas)

### Task 4.1: Backend endpoint /api/modulos/catalogo-frontend

### Task 4.2: Frontend — PermissionProvider fetch registry dinámico

### Task 4.3: Generar cliente TypeScript + Zod desde OpenAPI (orval)

### Task 4.4: Permisos dinámicos en UI — eliminar hardcodeo

### Task 4.5: Verificación integral Fase 4

---

## FASE 5: MEJORAS ESTRATÉGICAS (Post-MVP — Roadmap 12-24 meses)

| Item | Descripción | Esfuerzo |
|------|-------------|----------|
| Event-Driven Architecture | RabbitMQ/Kafka para auditoría, notificaciones, sync | L |
| CQRS / Read Models | Vistas materializadas para reportes/dashboards | L |
| Multi-Region / Horizontal Scaling | Stateless + Redis Cluster + PG replicas | XL |
| API Gateway / BFF | Kong/Traefik + BFF pattern | M |
| Observabilidad Completa | OpenTelemetry, SLOs, alerting | M |
| Feature Flags Avanzados | LaunchDarkly/Unleash | S |
| Frontend Micro-Frontends | Module Federation | XL |
| Data Governance | Lineage, PII, GDPR, audit inmutable | L |

---

## ORDEN DE EJECUCIÓN

\mermaid
graph TD
    A[Fase 1: P0 Blockers] --> B[Fase 2: High Risk]
    B --> C[Fase 3: Tech Debt]
    C --> D[Fase 4: Frontend Dynamic]
    D --> E[Production Ready]
    E --> F[Fase 5: Strategic]
\\n
**Checkpoints obligatorios:**
- Post Fase 1: npm test (825 pass) + npm run lint (0 errors) + server starts
- Post Fase 2: Test integración multi-tenant + load test 1000 req/s
- Post Fase 3: npm run lint (0 warnings) + tsc --noEmit (0 errors) + coverage ≥ thresholds
- Post Fase 4: E2E login→registry→permisos→CRUD completo funcionando
