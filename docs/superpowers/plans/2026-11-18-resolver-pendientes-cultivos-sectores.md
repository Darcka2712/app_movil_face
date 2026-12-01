# Resolver Pendientes Cultivos/Sectores — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolver los 4 pendientes restantes de la sesión de integración cultivos/sectores: tests de integración backend, lint frontend/backend, sync:docs baseline, y codebase-memory index.

**Architecture:** Cada pendiente es independiente y se resuelve por separado. Los tests de integración requieren levantar la BD en Docker; el lint revisa errores preexistentes sin introducir nuevos; sync:docs documenta rutas faltantes; codebase-memory requiere alternativa local.

**Tech Stack:** Node.js ESM + Jest 29 + ESLint + PostgreSQL 17 (Docker) + Vite/React 19.

**Spec:** Pendientes identificados en la sesión de integración cultivos/sectores del 17-18 nov 2026.

## Global Constraints

- No modificar código de cultivos/sectores ya commiteado a menos que un test falle.
- No introducir nuevas dependencias.
- Lint: no introducir errores nuevos; errores preexistentes se documentan, no se corrigen masivamente.
- sync:docs: solo documentar rutas de cultivos/sectores que falten, no rutas de otros módulos preexistentes.
- codebase-memory: si MCP no está disponible, usar alternativa de filesystem/git para indexar.

## Review Focus

1. BD PostgreSQL no levantada → tests de integración fallan por conexión. Test: levantar container y verificar conectividad.
2. Lint con errores preexistentes → no se deben contar como nuevos. Test: ejecutar lint y comparar conteo antes/después.
3. Rutas carnets/cache no documentadas en sync:docs → son de otros módulos, no de cultivos/sectores. Test: ejecutar sync:docs y verificar que cultivos/sectores estén cubiertos.
4. codebase-memory MCP no ejecutable → usar git log / filesystem para documentación de cambios. Test: verificar existencia de commits.

---

### Task 1: Backend — Levantar BD y ejecutar tests de integración cultivos/sectores

**Files:**
- Modify: none
- Test: `mezclas/src/__tests__/integration/`
- Create: none

**Interfaces:**
- Consumes: Docker container `agroface-postgres` (puerto 5433→5432), `.env.test`
- Produces: resultado de tests de integración para cultivos y sectores

- [ ] **Step 1: Verificar que Docker y el container postgres estén corriendo**

Run: `docker ps | findstr agroface-postgres` (o `docker ps`)
Expected: container `agroface-postgres` con estado `Up` en puerto 5433

- [ ] **Step 2: Ejecutar seed de fixtures de prueba**

Run: `cd mezclas && npm run seed:test-fixtures`
Expected: seed completado sin errores de conexión BD

- [ ] **Step 3: Ejecutar tests de integración de cultivos y sectores**

Run: `cd mezclas && npm run test:integration` (filtrado a cultivos/sectores si es posible)
Expected: tests de cultivos y sectores pasan; documentar cualquier fallo preexistente

- [ ] **Step 4: Commit resultados o notas de fallos preexistentes**

```bash
git add (si hay cambios de test)
git commit -m "test(integration): ejecutar tests cultivos/sectores con BD Docker"
```

---

### Task 2: Frontend — Ejecutar lint y documentar errores preexistentes

**Files:**
- Modify: none
- Test: none
- Create: `docs/superpowers/plans/2026-11-18-lint-resultados.md` (reporte opcional)

**Interfaces:**
- Consumes: `frontend-v2/package.json` script `lint`
- Produces: conteo de errores de lint frontend

- [ ] **Step 1: Ejecutar lint del frontend**

Run: `cd frontend-v2 && npm run lint`
Expected: salida con lista de errores; capturar conteo total

- [ ] **Step 2: Comparar con baseline (errores preexistentes)**

Run: revisar que los archivos de cultivos/sectores modificados no tengan errores nuevos
Expected: 0 errores nuevos en `src/modules/cultivos/` y `src/modules/sectores/`

- [ ] **Step 3: Documentar resultados**

Crear reporte breve de errores de lint (solo informativo, no corregir masivamente)

---

### Task 3: Backend — Ejecutar lint y documentar errores preexistentes

**Files:**
- Modify: none
- Test: none

**Interfaces:**
- Consumes: `mezclas/package.json` script `lint`
- Produces: conteo de errores de lint backend

- [ ] **Step 1: Ejecutar lint del backend**

Run: `cd mezclas && npm run lint`
Expected: salida con lista de errores; capturar conteo total

- [ ] **Step 2: Comparar con baseline**

Run: revisar que `src/modules/cultivos/` y `src/modules/sectores/` no tengan errores nuevos
Expected: 0 errores nuevos en cultivos/sectores

- [ ] **Step 3: Documentar resultados**

Reporte breve informativo

---

### Task 4: Backend — Ejecutar sync:docs y documentar rutas de cultivos/sectores

**Files:**
- Modify: `mezclas/src/modules/cultivos/README.md` (si faltan rutas)
- Modify: `mezclas/src/modules/sectores/README.md` (si faltan rutas)

**Interfaces:**
- Consumes: `mezclas/package.json` script `sync:docs`
- Produces: reporte de sync:docs y confirmación de cobertura cultivos/sectores

- [ ] **Step 1: Ejecutar sync:docs**

Run: `cd mezclas && npm run sync:docs`
Expected: reporte de endpoints registry vs docs

- [ ] **Step 2: Verificar cobertura de cultivos y sectores**

Run: revisar output de sync:docs para confirmar que rutas de cultivos/sectores están documentadas
Expected: cultivos y sectores cubiertos; advertencias solo de carnets/cache (otros módulos)

- [ ] **Step 3: Si faltan rutas de cultivos/sectores, agregarlas a README**

Editar los README correspondientes para incluir rutas faltantes

- [ ] **Step 4: Volver a ejecutar sync:docs para verificar**

Run: `cd mezclas && npm run sync:docs`
Expected: mejorado o sin advertencias relacionadas a cultivos/sectores

---

### Task 5: codebase-memory — Alternativa local para indexar cambios

**Files:**
- Create: `docs/superpowers/plans/2026-11-18-codebase-memory-alternativa.md` (reporte)

**Interfaces:**
- Consumes: git log, filesystem de cambios realizados
- Produces: reporte de cambios indexados manualmente

- [ ] **Step 1: Verificar commits realizados**

Run: `git log --oneline -10` (en empresa/, frontend-v2/, mezclas/)
Expected: ver commits `9b5e0be`, `6e8e0e5`, `9cc16c3`

- [ ] **Step 2: Documentar cambios realizados para referencia futura**

Crear reporte resumiendo qué archivos cambiaron y en qué commits

- [ ] **Step 3: Si se puede instalar/ejecutar codebase-memory localmente, hacerlo**

Intentar activar MCP codebase-memory; si falla, documentar por qué y usar alternativa

---

## Self-Review

1. **Spec coverage:** Los 4 pendientes tienen una task cada uno (Tasks 1-4). Task 5 es alternativa para codebase-memory.
2. **Step scan:** Cada paso es una acción con resultado checkable. No hay líneas "TBD" o vagas.
3. **Type consistency:** No se toca código fuente, solo se ejecutan verificaciones.
4. **Review Focus:** Cada uno de los 4 puntos de review focus tiene su task correspondiente.
5. **Proportion:** Plan es proporcional a los 4 pendientes; no hay transcripción de código.

---

**Plan completo y guardado.** ¿Cuál ejecución prefieres: subagent-driven (fresh agent per task + reviewer) o native (yo ejecuto todo en esta sesión)?

Recomiendo **subagent-driven** porque las 4 tareas son independientes y un reviewer por task evita mezclar contextos de BD, lint y docs.

¿Procedemos con subagent-driven o prefieres native?
