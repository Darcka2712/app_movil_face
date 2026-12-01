# Diagnosis: Master module forms not working

## Root Cause

The `useCan()` hook in the frontend checks `if (!manifest?.implemented) return false;` - if the module is not "implemented", ALL actions are denied regardless of user permissions.

The `implemented` field comes from the backend's module catalog (`/master/modulos/catalogo-frontend`), which reads the `frontend_implementado` field from the `modulos` database table.

### How it works:

1. **Backend** (`ModuloFrontendService.getCatalogoFrontend()`, line 106):
   ```js
   const finalImplemented = m.frontend_implementado === 1 || m.frontend_implementado === true
   ```
   - This reads from the `modulos` table's `frontend_implementado` column
   - If `frontend_implementado = 0` or `NULL`, then `implemented = false`

2. **Frontend** (`useCan.ts`, line 9):
   ```js
   if (!manifest?.implemented) return false;  // fail-closed
   ```
   - If `implemented` is `false`, permission is denied for ALL actions
   - This happens BEFORE checking if the user has the grant

### Why user modules work but master modules don't:

- The `usuarios`/`sistema` modules likely have `frontend_implementado = 1` in the DB
- Master modules like `master_corporativos` likely have `frontend_implementado = 0` or `NULL`

### The Fix

Update the `frontend_implementado` field in the `modulos` table to `1` for master modules:

```sql
UPDATE modulos SET frontend_implementado = 1 WHERE clave IN ('master_corporativos', 'sistema', 'modulos', 'dashboard');
```

Or more specifically, check what's currently in the DB and set it appropriately.

## Additional Issue (if the above doesn't fix it)

If the `frontend_implementado` is already `1` for master modules, then the user might be missing permission grants in the `permisos` table. The master routes require:
- `permissionMiddleware('master_corporativos', 'CREATE', permissionService)` for create forms
- `permissionMiddleware('master_corporativos', 'UPDATE', permissionService)` for update forms
- etc.

These permissions must exist in the user's `arbol_permisos` from the backend.