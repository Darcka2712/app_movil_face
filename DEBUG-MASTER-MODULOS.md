# Debug: MASTER Panel Modules Creation Issue

## Problem Summary
"En los demas modulos de la categoria MASTER, al ingresar a crear un nuevo modulo, manda al link nuevo y redirige a dashboard" — When trying to create a new module in most MASTER category modules, it redirects to dashboard instead of creating.

## Root Cause Analysis

### 1. Module Category System (PostgreSQL `fn_tiene_permiso`)

The function `fn_tiene_permiso` has categories:
- **SISTEMA** (weight 80): `logs_sistema`, `soporte_global`, `auditoria_sistema`, `metricas_globales` — bypass for SUPER_SISTEMA, AUDITOR, SOPORTE_N1
- **MASTERS** (from migration 247): Changed `SISTEMA_AGRICOLA` → `OPERACION`, modules plataforma → `MASTERS`
- **OPERACION** (from migration 248): Categories by domain

Migration 249 **deactivated** all `SISTEMA` category modules in `empresa_modulos`:
```sql
UPDATE empresa_modulos em
SET activo = 0
FROM modulos_sistema ms
WHERE ms.id_modulo_sistema = em.id_modulo_sistema
  AND ms.categoria = 'SISTEMA'
  AND em.activo = 1;
```

### 2. Frontend Module Creation Patterns

Looking at the create flows:

**A. `modulos` module** (`src/modules/modulos/pages/ModuloCreatePage.tsx`):
- Uses `useCreateModulo()` → `api.post('/modulos', data)`
- On success: `navigate('/admin/modulos')` ✅ Correct

**B. `master-corporativos` modules** — use `useToggleModuloEmpresa()` → `api.put('/master/empresas/:id/modulos', data)`
- This is for toggling modules ON/OFF for an existing empresa, NOT creating new modules

**C. `paquetes-modulos`** — separate system for package management

### 3. The Actual Bug

The issue is that **most modules don't have a proper "create new module" flow in the MASTER panel**. Looking at the code:

- `master-corporativos` has `MasterCorporativoCreatePage` but that creates a **corporativo**, not a module
- The `toggleModuloEmpresa` mutation toggles existing modules on/off for an empresa
- There's no `useCreateModulo` or equivalent for most modules in the master context

When users try to create a new module:
1. They navigate to a "new module" path
2. The form submits via some mutation
3. **The mutation likely fails** due to permission checks (`fn_tiene_permiso`) 
4. On error, there's likely a fallback redirect to dashboard
5. User sees: "created" but gets redirected to dashboard, or error silently

### 4. Why `usuarios_sistema` Works

The `UsuariosSistemaPage` in `master-corporativos` works because:
- It's a special list page for system users
- Has explicit permission checks via `useUsuariosSistema` hook
- The `fn_tiene_permiso` function returns TRUE for `MASTER` role (line 340-342 in agroface.sql):
  ```sql
  IF v_rol_codigo = 'MASTER' THEN
    RETURN TRUE;
  END IF;
  ```

### 5. Fix Strategy

**Option A: Add proper module creation flows**
- Create `useCreateModuloMaster` hooks for each module type
- Add proper API endpoints `/master/empresas/:id/modulos` with POST for creation
- Add create pages with proper navigation

**Option B: Fix the permission/redirect issue**
- Ensure create mutations handle errors properly (don't redirect on failure)
- Add toast errors on failure instead of silent redirect

**Option C: Use existing toggle flow**
- The `useToggleModuloEmpresa` already exists at `useMasterCorporativos.ts:334-347`
- This toggles modules ON/OFF for existing empresas
- Could be repurposed or documented as the "create" flow (assigning existing modules)

### Recommended Fix

The simplest fix is **Error handling in create mutations** — ensure that when module creation fails (likely due to `fn_tiene_permiso` returning FALSE for non-SISTEMA modules), the user sees a toast error instead of being redirected to dashboard.

Check all create mutations in master-corporativos and other modules to ensure `onError` handlers are present and show proper errors.

Looking at `useCreateMasterCorporativo` (useMasterCorporativos.ts:224-238):
- Has `onError` that shows toast ✅
- But navigation on success goes to `/admin/corporativos/${newId}` or `/admin/corporativos`

The issue is likely that **many modules don't have a create mutation at all**, and when users try to create, they hit some default/fallback behavior that redirects to dashboard.

**Quick fix**: Add `onError` handlers to all create mutations that currently lack them, and ensure navigation only happens on `onSuccess`.