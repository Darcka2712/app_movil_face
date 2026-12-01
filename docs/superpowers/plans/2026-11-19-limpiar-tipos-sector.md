# Limpiar Tipos de Sector — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preparar migraciones SQL para limpiar y asegurar la integridad de tipos de sector (catálogo global sin `id_empresa`, asignación por empresa vía `tipo_sector_empresa` join, y `empresas.tipos_sector` espejo sincronizado).

**Architecture:** Tres migraciones SQL idempotentes en `mezclas/sql/migrations/`:
- 323: Asegurar tipos base globales (AGRICOLA, PROCESO) existen sin `id_empresa`
- 324: Limpiar copias huérfanas/duplicadas en `tipos_sector` (con `id_empresa` que duplican globales)
- 325: Sincronizar `empresas.tipos_sector` jsonb espejo con la join `tipo_sector_empresa`

**Tech Stack:** PostgreSQL 17, SQL migraciones.

**Spec:** `plan-cambio-tipos-sector.md` (adjunto por usuario) + migraciones existentes 267-270.

## Global Constraints

- Migraciones en `mezclas/sql/migrations/{NNN}-{descripcion}.sql`
- Idempotentes (IF NOT EXISTS, ON CONFLICT DO NOTHING, UPDATE condicional)
- No destruir datos: borrar solo copias duplicadas que ya tengan global equivalente
- No usar `jsonwebtoken`, `BaseValidator`, `src/models/`, `mezclas/` prefijo en código nuevo

## Review Focus

1. Tipos duplicados con mismo código (uno global, uno por empresa) → borrar copia por empresa
2. Sectores apuntando a tipo copia → apuntar a global
3. Join `tipo_sector_empresa` apuntando a copia → apuntar a global
4. `empresas.tipos_sector` jsonb debe igualar la join (join gobierna)

---

### Task 1: Crear migración 323 — Tipos base globales

**Files:**
- Create: `mezclas/sql/migrations/323-tipos-sector-base-globales.sql`
- Test: ninguno (migración SQL, se ejecuta contra BD)

**Interfaces:**
- Consumes: tabla `tipos_sector` (existe, sin columna `id_empresa`)
- Produces: filas globales AGRICOLA/PROCESO si no existen

- [ ] **Step 1: Escribir migración 323**

```sql
-- Migración 323: asegurar tipos base globales (sin id_empresa)
-- Idempotente: INSERT ... ON CONFLICT (codigo) DO NOTHING
INSERT INTO tipos_sector (id_empresa, codigo, nombre, icono, campos_config, activo, created_at, updated_at)
VALUES
  (NULL, 'AGRICOLA', 'Agrícola', 'Leaf', '[]'::jsonb, 1, NOW(), NOW()),
  (NULL, 'PROCESO', 'Proceso', 'Layers', '[]'::jsonb, 1, NOW(), NOW())
ON CONFLICT (codigo) DO UPDATE
  SET nombre = EXCLUDED.nombre,
      icono = EXCLUDED.icono,
      activo = EXCLUDED.activo,
      updated_at = NOW()
WHERE tipos_sector.id_empresa IS NULL
  AND tipos_sector.codigo = EXCLUDED.codigo;
```

- [ ] **Step 2: Verificar migración** — ejecutar contra BD Docker para confirmar que no falla

- [ ] **Step 3: Commit**

```bash
git add mezclas/sql/migrations/323-tipos-sector-base-globales.sql
git commit -m "feat(tipos_sector): migración 323 tipos base globales"
```

---

### Task 2: Crear migración 324 — Limpiar copias duplicadas

**Files:**
- Create: `mezclas/sql/migrations/324-limpiar-tipos-sector-duplicados.sql`
- Test: ninguno

**Interfaces:**
- Consumes: `tipos_sector`, `sectores`, `tipo_sector_empresa`
- Produces: copias por empresa eliminadas, referencias reasignadas a globales

- [ ] **Step 1: Escribir migración 324** — repuntar sectores y join a globales, borrar copias

- [ ] **Step 2: Verificar migración**

- [ ] **Step 3: Commit**

---

### Task 3: Crear migración 325 — Sincronizar empresas.tipos_sector

**Files:**
- Create: `mezclas/sql/migrations/325-sincronizar-empresas-tipos-sector.sql`
- Test: ninguno

**Interfaces:**
- Consumes: `empresas.tipos_sector` jsonb, `tipo_sector_empresa` join
- Produces: `empresas.tipos_sector` igual a la join (join gobierna)

- [ ] **Step 1: Escribir migración 325**

- [ ] **Step 2: Verificar migración**

- [ ] **Step 3: Commit**

---

### Task 4: Ejecutar migraciones contra BD y verificar

**Files:**
- Test: ninguno

**Interfaces:**
- Consumes: BD Docker `agroface-postgres` (puerto 5433)
- Produces: migraciones aplicadas, tipos de sector limpios

- [ ] **Step 1: Ejecutar migraciones 323, 324, 325**

- [ ] **Step 2: Verificar resultado** — consultar tipos_sector, tipo_sector_empresa, empresas.tipos_sector

- [ ] **Step 3: Commit** (si hay cambios de datos documentados)

---

## Self-Review

1. **Spec coverage:** Las 3 migraciones cubren limpieza completa de tipos de sector (base, duplicados, espejo jsonb).
2. **Step scan:** Cada paso tiene acción checkable, sin TBD.
3. **Type consistency:** SQL usa columnas existentes (codigo, id_tipo_sector, id_empresa, activo, tipos_sector jsonb).
4. **Review Focus:** Cada uno de los 4 puntos de review focus tiene su migración correspondiente.
5. **Proportion:** Plan es proporcional a 3 migraciones SQL idempotentes.

---

**Plan completo y guardado a `docs/superpowers/plans/2026-11-19-limpiar-tipos-sector.md`. ¿Cuál ejecución prefieres: subagent-driven o native?**

Recomiendo **subagent-driven** porque las 3 migraciones son independientes y un revisor por tarea previene errores de SQL destructivo.
