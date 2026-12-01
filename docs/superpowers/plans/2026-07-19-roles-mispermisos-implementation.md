# Roles + Mis Permisos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Roles CRUD + permission tree selector + Mis Permisos read-only tree for USUARIOS system.

**Architecture:** Standard module pattern (types → hooks → constants → pages → registry). Backend already complete. PermissionTreeSelector is hierarchical checkbox tree with tri-state propagation using `Map<number, boolean>` state.

**Tech Stack:** React + TypeScript + TanStack Query + EnterpriseDataTable + FormBuilder + custom tree component.

## Global Constraints

- MASTER role: never visible in lists, no edit/delete/clone UI
- Permission sync uses flat format `{ id_permisos: number[] }` only
- `nivel_acceso` options in Role form filtered by `puedeAsignarNivel()`
- Self-role-modification triggers `fetchArbolPermisos()`
- Backend `checkModulo('EMPLEADOS')` must be fixed first
- All existing patterns (types, hooks, constants, pages) must be followed
- `activo` field in backend is SMALLINT (0/1), frontend handles as boolean

---
