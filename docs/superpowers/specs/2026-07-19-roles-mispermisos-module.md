# Roles + Mis Permisos Module — Design Spec

## Context

The USUARIOS system in the ERP has 5 modules:
- `usuarios` — ✅ Implemented (UserListPage)
- `roles` — ❌ Missing frontend (backend complete)
- `permisos` — ✅ Implemented (moved to MASTER menu)
- `acciones` — ✅ Implemented (MASTER menu)
- `mis_permisos` — ❌ Missing (read-only tree)

This spec covers building Roles and Mis Permisos frontend modules.

## Architecture

- NIST RBAC Level 2: Sistema → Módulo → Acción → Permiso → Rol → Usuario
- `nivel_acceso` provides hierarchical clearance (master > sistema > corporativo > empresa > area_produccion > sector)
- Permission assignment via tree selector (Sistema→Módulo→Acción with checkboxes)

## Key Constraints

- MASTER role: invisible in lists, immutable, non-cloneable, non-deletable
- Permission sync: uses flat `{ id_permisos: number[] }` format
- Rol create/edit: `nivel_acceso` options filtered by current user's level via `puedeAsignarNivel`
- Self-role-change triggers `fetchArbolPermisos()` post-save
- `checkModulo('EMPLEADOS')` in backend → fixed to proper module

## Component Architecture

### PermissionTreeSelector (core component)
- Hierarchical checkboxes with tri-state propagation
- Sistema → Módulo → Acción with expand/collapse
- State: `Map<number, boolean>` (id_permiso → checked)
- Computed: modulo/sistema state derived from children
- Dirty tracking against original snapshot
- Search/filter, bulk actions (Grant READ, Expand All, Collapse All)

### PermissionTreeViewer (shared read-only)
- Same tree structure, no checkboxes
- Used by MisPermisosPage
- Data source: `useAuthStore().arbolPermisos`

### Rol pages
- ListPage: EnterpriseDataTable with columns ID, Código, Nombre, Nivel Acceso, Estado, Creado
- CreatePage: Form with codigo_rol, nombre_rol, descripcion, nivel_acceso (dynamic options)
- EditPage: Same form, prefilled
- DetailPage: Info + permission tree tab + clone button

### MisPermisosPage
- Read-only tree from auth store
- Empty state: "Sin permisos asignados. Contacta al administrador."

## Security Considerations

- URLs for non-existent/deleted roles return opaque 404 (not 403)
- Clone button only visible for roles ≤ current user's level
- Permission sync requires confirmation: "Reemplazará TODOS los permisos existentes"
- After self-role-modification, auto-refresh permissions

## Phases

### Phase 1 (Foundation)
- Fix `checkModulo('EMPLEADOS')` in backend
- PermissionTreeSelector + PermissionTreeViewer
- Rol CRUD pages (list, create, edit, detail)
- MisPermisosPage
- Module registry + routes

### Phase 2 (Security)
- MASTER role protection at URL level
- Self-role-change → fetchArbolPermisos()
- ConfirmDialog for sync
- Clone button in detail page

### Phase 3 (UX)
- Search/filter in tree
- Dirty count indicator
- Bulk toolbar
- Empty states

### Phase 4 (Optimization)
- Virtualization for 200+ permissions
- Diff visual (what changed)
- Impact analysis
- Templates
