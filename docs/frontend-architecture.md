# FRONTEND ARCHITECTURE — Sistema Corporativo Agrícola

> **Version**: 2.1
> **Last Updated**: 2026-08-19
> **Stack**: Vite 8 + React 19 + React Router 7 + TanStack Query 5 + Zustand 5 + Axios + Tailwind 4

---

## 1. LAYER ARCHITECTURE (top-down dependency)

```
┌─────────────────────────────────────────────┐
│ APP SHELL                                   │
│ main.jsx → QueryClient → Router → Toaster   │
├─────────────────────────────────────────────┤
│ CORE (no imports from shared or modules)    │
│ api/   client.js  endpoints.js              │
│ store/ authStore  tenantStore  uiStore      │
│ auth/  AuthGuard                            │
│ perms/ PermissionGuard  usePermission        │
├─────────────────────────────────────────────┤
│ SHARED (imports from core only)             │
│ components/ui/   12 atomic components        │
│ components/layout/ AppLayout AuthLayout      │
│                    Sidebar Header            │
│ hooks/  useDebounce  usePagination          │
│ utils/  formatters constants errorHandler   │
├─────────────────────────────────────────────┤
│ MODULES (lazy, imports from core + shared)  │
│ modules/auth/       LoginPage               │
│ modules/dashboard/  DashboardPage           │
│ modules/usuarios/   ... CRUD + ABAC         │
│ modules/empleados/  ... Wizard 6 steps      │
│ ... 12 more modules                         │
└─────────────────────────────────────────────┘
```

**Rule**: A layer can only import from layers BELOW it. Core imports nothing from Shared. Shared imports nothing from Modules. Modules never import from other Modules.

---

## 2. ABSOLUTE RULES

| Rule | Reason |
|------|--------|
| **NO** `fetch()` manual — usar `api` de `@/core/api/client` | Único interceptor, manejo de errores, 401, refresh token |
| **NO** lógica de permisos en componentes — usar `PermissionGuard` o `usePermission()` | Centralizado en authStore.can() |
| **NO** estado de servidor en Zustand — usar TanStack Query | Separación clara: server state vs client state |
| **NO** prop drilling > 2 niveles — levantar a hook o store | Evitar cascadas de re-renders |
| **NO** importar entre módulos — compartir via query key, no via imports | Desacoplamiento total |
| **TODO módulo** debe tener estructura: `api/ hooks/ pages/ components/` | Consistencia, previsibilidad |
| **TODA tabla** usa `EnterpriseDataTable` | Paginación, sort, skeleton, empty state unificados |
| **TODA mutación** invalida queries relacionadas en `onSuccess` | Cache consistency |
| **Zustand SOLO** para: auth session, tenant context, UI state | No mezclar server state con client state |

---

## 3. CORE LAYER — Especificaciones

### 3.1 API Client (`core/api/client.js`)

**Status**: ✅ Built + network error handling (B8 fixed).

```js
import axios from 'axios';
import { toast } from 'sonner';

const api = axios.create({
  baseURL: '/api',                    // Uses Vite proxy in dev
  withCredentials: true,             // Sends httpOnly cookie
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});
```

**Interceptor Contract**:

| Status | Backend Code | Frontend Action |
|--------|-------------|-----------------|
| 401 | UNAUTHORIZED | Dispatch `auth:logout` event → clear store → redirect `/login` |
| 403 | FORBIDDEN | Toast: "No tienes permisos" |
| 422 | TRIGGER_VALIDATION_ERROR | Toast with PostgreSQL trigger message |
| 429 | RATE_LIMIT | Toast: "Demasiadas solicitudes" |
| 400 | (with `errors[]`) | Reject with `fieldErrors` for react-hook-form `setError` |
| 500+ | INTERNAL | Generic toast |
| 0 | (no response) | Toast: "No se puede conectar con el servidor" |
| Success | — | Unwrap `response.data` (backend returns `{ success, data, pagination }`) |

**Interceptor Rules**:
- Never hardcode redirect with `window.location` except 401
- Never show toast for errors manageable by form (400 with fieldErrors)
- Always reject promise with error metadata

### 3.2 Endpoints (`core/api/endpoints.js`)

**Status**: ✅ Built. 34 routes documented. 1:1 with backend registry.

**Every module MUST use these constants, never hardcoded strings**:
```js
import { ENDPOINTS } from '@/core/api/endpoints';
api.get(`${ENDPOINTS.EMPLEADOS}/${id}/datos-fiscales`);
```

---

### 3.3 React Query Setup (`main.jsx`)

**Status**: ✅ Built.

```js
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,         // 30s — most CRUD data
      gcTime: 5 * 60_000,        // 5min — garbage collection
      retry: 1,                  // 1 retry
      refetchOnWindowFocus: true,
    },
    mutations: { retry: 0 },
  },
});
```

**Query Key Convention** (hierarchical):

```
['auth', 'me']                          → Current user + permissions
['auth', 'scope']                       → ABAC scope (empresas, ranchos)
['empresas', 'select']                  → Catalog for dropdowns
['empresas', 'list', { page, filters }] → Paginated list with filters
['empleados', 'list', { page, filters, id_empresa }]
['empleados', 'detail', id]
['asistencia', 'resumen-diario', { fecha, id_empresa }]
['dashboard', 'kpis', { id_empresa }]
```

**Cache Strategy by Data Type**:

| Type | staleTime | gcTime | Refetch Trigger |
|------|-----------|--------|-----------------|
| Auth (`/me`, `/scope`) | 5 min | 30 min | Window focus |
| Catalogs (selects) | 10 min | 30 min | Manual (login, tenant switch) |
| CRUD lists | 30 sec | 5 min | Window focus, mutation |
| Dashboard KPIs | 2 min | 10 min | Background interval |
| Audit | 0 sec | 5 min | Always fresh |

**Invalidation Rules**:
- `onSuccess` of CREATE/UPDATE/DELETE → `queryClient.invalidateQueries({ queryKey: ['entity', 'list'] })`
- `onSuccess` of any mutation → `queryClient.invalidateQueries({ queryKey: ['dashboard'] })`
- Tenant switch → `queryClient.invalidateQueries()` (everything)

---

### 3.4 Auth Store (`core/store/authStore.js`)

**Status**: ✅ Built + session persistence.

**Session Persistence**:
- Uses `sessionStorage` key `session:v1` (NOT localStorage — clears on tab close)
- `initialize()`: reads sessionStorage → hydrates immediately → validates with `/me` in background
- `login()`: persists user + permisos to sessionStorage after successful login
- `logout()`: clears sessionStorage
- No JWT token stored — auth is cookie-based (httpOnly)

**Store Contract**:

```js
useAuthStore = {
  // ─── STATE ───
  user: null,              // { id_usuario, nombre, username, email, rol, nivel_acceso }
  permisos: [],            // [{ modulo, accion }] — from backend /me
  isAuthenticated: false,
  isInitializing: true,    // true while /me is in flight

  // ─── ACTIONS ───
  initialize(): Promise,   // GET /usuarios/me → set user + permisos
  login(creds): Promise,   // POST /usuarios/login → set user + permisos
  logout(): Promise,       // POST /usuarios/logout → clear state

  // ─── COMPUTED ───
  can(modulo, accion): boolean,  // master → true; else search in permisos[]
}
```

**Initialization Flow**:
1. Read `sessionStorage` `session:v1`
2. If exists → hydrate store immediately (no spinner)
3. In background → GET `/usuarios/me` → update store + sessionStorage
4. If `/me` fails → clear sessionStorage + store → user sees login

---

### 3.5 Tenant Store (`core/store/tenantStore.js`)

**Status**: ✅ Built + tenant persistence.

**Tenant Persistence**:
- Uses `localStorage` key `tenant:v1` (persists across sessions)
- `loadScope()`: checks localStorage → validates saved tenant is still in scope → selects
- `switchEmpresa()`: persists to localStorage
- `switchRancho()`: persists to localStorage

**Store Contract**:

```js
useTenantStore = {
  // ─── STATE ───
  currentEmpresa: null,     // { id_empresa, nombre_empresa }
  currentRancho: null,      // { id_rancho, nombre_rancho }
  scope: null,              // { empresas: [...], ranchos: [...] }

  // ─── ACTIONS ───
  loadScope(): Promise,     // GET /usuarios/me/scope
  switchEmpresa(empresa),
  switchRancho(rancho),
}
```

**Tenant Flow**:
1. `loadScope()` → auto-selects first empresa if only 1
2. If `scope.empresas.length > 1` → show `TenantSwitcher` in Header
3. `switchEmpresa()` → persists selection to localStorage `tenant:v1`
4. On rehydrate, validate saved tenant is still in scope
5. All query hooks include `currentEmpresa?.id_empresa` in queryKey

---

### 3.6 UI Store (`core/store/uiStore.js`)

**Status**: ✅ Built. Complete.

```js
useUIStore = {
  sidebarCollapsed: false,
  toggleSidebar(): void,
  setSidebarCollapsed(bool): void,
}
```

---

### 3.7 Permission Engine (`core/permissions/`)

**Status**: ✅ Built + B1 fixed.

**Contract of `authStore.can(modulo, accion)`**:
```
MASTER → always true
else   → permisos.find(p => p.modulo === modulo && p.accion === accion)
```

**Contract of `PermissionGuard`**:
```jsx
<PermissionGuard modulo="empleados" accion="READ" fallback={null}>
  <ProtectedContent />
</PermissionGuard>
// If NO permission → renders fallback (default: null)
// If HAS permission → renders children
```

**Contract of `usePermission()`**:
```js
const { can, isMaster, nivel, permisos } = usePermission();
// can('empleados', 'CREATE') → boolean
// isMaster → boolean
// nivel → 'master' | 'sistema' | 'corporativo' | 'empresa' | 'rancho' | 'sector'
// permisos → [{ modulo, accion }]
```

---

### 3.8 Route Guards (`core/auth/`, `core/permissions/`)

**AuthGuard** — Protects routes:
```
- isInitializing? → Full-screen spinner
- !isAuthenticated? → Navigate('/login', { state: { from: location } })
- isAuthenticated? → children
```

**PermissionGuard** — Protects components/routes:
```
- can(modulo, accion)? → children
- !can? → fallback (default null)
```

**Guard Composition in Routes**:
```jsx
<Route element={<AuthGuard><AppLayout /></AuthGuard>}>           // Layer 1: auth
  <Route path="dashboard" lazy={DashboardPage} />                // Always accessible
  <Route path="rrhh/empleados"
    element={<PermissionGuard modulo="empleados" accion="READ"   // Layer 2: permission
      fallback={<Navigate to="/dashboard" />}>
        <Outlet />
    </PermissionGuard>}>
    <Route index lazy={EmployeesPage} />
  </Route>
</Route>
```

---

### 3.9 Error Boundary

**Status**: ✅ Built. Complete.

- Class component that catches render errors
- Shows fallback UI with buttons: Reset / Back to Dashboard
- In DEV: shows stack trace
- Uses `useNavigate` for react-router navigation
- Wraps entire `<Routes>` in `App.jsx`

---

## 4. SHARED LAYER — Specifications

### 4.1 UI Components (atomic)

**Status**: ✅ 12 components built.

| Component | Key Props | Usage |
|-----------|-----------|-------|
| `Button` | variant, size, loading, icon | All actions |
| `InputField` | label, error, icon, ...rest | react-hook-form register |
| `SelectField` | label, options, error, onChange | Catalog dropdowns |
| `Modal` | isOpen, onClose, title, size, children | All modals |
| `Badge` | variant, dot, uppercase, children | States, labels |
| `Card` | children, hover | Premium containers |
| `ErrorBoundary` | children | Route wrapper |
| `Skeleton` | — | Table/KPI/Modal/Dashboard/Pagination |
| `PageHeader` | title, subtitle, actionLabel, permissionModulo | Page header with action |
| `ConfirmDialog` | isOpen, onConfirm, message, variant | Delete confirmations |
| `EmptyState` | icon, title, description | Empty tables |
| `KPICard` | title, value, icon, trend, isLoading | Dashboard metrics |

**Rule**: Atomic components do NOT import from `core/`, do NOT fetch, do NOT have business logic. Only props + styles.

### 4.2 Layout Components

**Status**: ✅ 4 components built.

| Component | Responsibility |
|-----------|---------------|
| `AppLayout` | Sidebar + Header + `<Outlet />`. Mobile overlay, desktop collapsible. |
| `AuthLayout` | For public routes. Redirects to `/dashboard` if already authenticated. |
| `Sidebar` | Dynamic menu filtered by permissions. 5 groups, collapsible. |
| `Header` | User menu, logout, sidebar toggle, mobile menu trigger. |

### 4.3 Future: EnterpriseDataTable

```
Props:
  columns:        [{ key, header, sortable?, render(value, row)? }]
  data:           T[]
  pagination?:    { page, pageSize, total, totalPages, hasNext, hasPrev }
  isLoading?:     boolean
  onPageChange?:  (page: number) => void
  onSort?:        (key: string, direction: 'asc'|'desc') => void
  onRowClick?:    (row: T) => void
  actions?:       (row: T) => ReactNode       // Action buttons per row
  emptyState?:    ReactNode                   // Default: <EmptyState />
  selectable?:    boolean                     // Selection checkboxes

Behavior:
  - isLoading → renders <TableSkeleton rows={pageSize} cols={columns.length} />
  - !data.length → renders emptyState
  - columns[].sortable → clickable header with sort icon
  - actions → fixed right column, always visible
  - pagination → prev/next + page numbers
  - responsive → horizontal scroll on mobile
```

---

## 5. MODULE PATTERN (template for all modules)

```
src/modules/{name}/
├── pages/
│   └── {Name}Page.jsx        ← Orchestrator: hook + components + local UI state
├── components/
│   ├── {Name}Table.jsx        ← React.memo. Props only.
│   ├── {Name}FormModal.jsx    ← react-hook-form + zod + service
│   └── {Name}DeleteModal.jsx  ← ConfirmDialog wrapper
├── hooks/
│   └── use{Name}.js           ← SINGLE hook. useQuery + useMutation + catalogs
├── services/
│   └── {name}Service.js       ← Thin layer: api.get/post/put/delete
└── validators/
    └── {name}Schema.js        ← Zod schemas (1:1 with backend DTOs)
```

**Canonical Hook Example**:
```js
// hooks/use{Name}.js
export function use{Name}(filters = {}) {
  const idEmpresa = useTenantStore(s => s.currentEmpresa?.id_empresa);

  const listQuery = useQuery({
    queryKey: ['entity', 'list', { ...filters, id_empresa: idEmpresa }],
    queryFn: () => service.getAll({ ...filters, id_empresa: idEmpresa }),
    placeholderData: keepPreviousData,
    enabled: !!idEmpresa,
  });

  const createMutation = useMutation({
    mutationFn: service.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['entity', 'list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
  // updateMutation, deleteMutation same pattern

  return {
    data: listQuery.data?.data ?? [],
    pagination: listQuery.data?.pagination,
    isLoading: listQuery.isLoading,
    create: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    // ...
  };
}
```

---

## 6. DATA FLOW (complete diagram)

```
BROWSER
  │
  ├─► App mount
  │     ├─► authStore.initialize()
  │     │     ├─► Read sessionStorage 'session:v1'
  │     │     ├─► If exists → hydrate store immediately (no spinner)
  │     │     ├─► GET /usuarios/me (background validation)
  │     │     ├─► { user, permisos } → authStore + sessionStorage
  │     │     └─► isAuthenticated = true
  │     │
  │     └─► tenantStore.loadScope()
  │           ├─► Read localStorage 'tenant:v1'
  │           ├─► GET /usuarios/me/scope
  │           ├─► Validate saved tenant in scope
  │           ├─► { empresas, ranchos } → tenantStore
  │           └─► auto-select first empresa or saved preference
  │
  ├─► User navigates to /dashboard/rrhh/empleados
  │     ├─► AuthGuard: isAuthenticated? → yes
  │     ├─► PermissionGuard('empleados','READ'): can? → yes
  │     └─► EmployeesPage (lazy loaded chunk)
  │           │
  │           └─► useEmployees(filters)
  │                 ├─► useQuery(['empleados','list', { filters, id_empresa }])
  │                 │     └─► GET /empleados?search=&id_empresa=1&page=1&pageSize=10
  │                 │           └─► { data: [...], pagination: {...} }
  │                 │
  │                 ├─► useQuery(['empresas','select'])
  │                 │     └─► GET /empresas/select
  │                 │           └─► Cache hit (prefetched by AppLayout or another module)
  │                 │
  │                 ├─► useQuery(['categorias','select'])
  │                 └─► useQuery(['puestos','select'])
  │
  ├─► User clicks "Nuevo Empleado" → EmployeeWizard
  │     └─► createMutation.mutate(data)
  │           ├─► POST /empleados/multi-table
  │           └─► onSuccess:
  │                 ├─► invalidateQueries(['empleados','list'])
  │                 ├─► invalidateQueries(['dashboard'])
  │                 └─► toast.success('Empleado creado')
  │
  └─► User switches empresa (Header/TenantSwitcher)
        └─► tenantStore.switchEmpresa(empresa2)
              ├─► localStorage.setItem('tenant:v1', { id_empresa: 2 })
              └─► queryClient.invalidateQueries() (all cache changes id_empresa)
                    └─► Automatic refetch of ALL active queries
```

---

## 7. DIRECTORY STRUCTURE (complete at end of Phase 4)

```
src/
├── main.jsx                           # ✅ Providers + AppWrapper + bootstrap
├── App.jsx                            # ⚠️ Expand routes with PermissionGuards
├── styles/
│   └── globals.css                    # ✅ Tailwind + dark theme + animations
│
├── core/                              # LAYER WITH NO EXTERNAL DEPS
│   ├── api/
│   │   ├── client.js                  # ✅ Axios + interceptors (network err fixed)
│   │   └── endpoints.js               # ✅ 34 constants = backend registry
│   ├── store/
│   │   ├── authStore.js               # ✅ user, permisos, can(), login/logout + sessionStorage
│   │   ├── tenantStore.js             # ✅ scope, empresa, rancho, switch + localStorage
│   │   └── uiStore.js                 # ✅ sidebar
│   ├── auth/
│   │   └── AuthGuard.jsx              # ✅ Protect routes, redirect to /login
│   └── permissions/
│       ├── PermissionGuard.jsx        # ✅ Conditional render by permission
│       └── usePermission.js           # ✅ Fixed B1 (permisos from store root)
│
├── shared/                            # LAYER DEPENDS ON core/
│   ├── components/
│   │   ├── ui/                        # 12 atomic components
│   │   │   ├── Button.jsx             # ✅
│   │   │   ├── InputField.jsx         # ✅
│   │   │   ├── SelectField.jsx        # ✅ Fixed B9 (type coercion)
│   │   │   ├── Modal.jsx              # ✅ framer-motion
│   │   │   ├── Badge.jsx              # ✅
│   │   │   ├── Card.jsx               # ✅
│   │   │   ├── ErrorBoundary.jsx      # ✅ class component
│   │   │   ├── Skeleton.jsx           # ✅ Table/KPI/Modal/Dashboard
│   │   │   ├── PageHeader.jsx         # ✅ title + action with permission
│   │   │   ├── ConfirmDialog.jsx      # ✅
│   │   │   ├── EmptyState.jsx         # ✅
│   │   │   ├── KPICard.jsx            # ✅
│   │   │   └── EnterpriseDataTable.jsx # 🆕 PENDING Phase 2
│   │   └── layout/
│   │       ├── AppLayout.jsx          # ✅ Sidebar+Header+Outlet
│   │       ├── AuthLayout.jsx         # ✅ Redirects if auth
│   │       ├── Sidebar.jsx            # ✅ Dynamic menu by permissions
│   │       ├── Header.jsx             # ✅ Fixed B3 (dead buttons)
│   │       └── TenantSwitcher.jsx     # 🆕 PENDING Phase 4
│   ├── hooks/
│   │   ├── useDebounce.js             # 🆕 PENDING
│   │   └── usePagination.js           # 🆕 PENDING
│   └── utils/
│       ├── formatters.js              # 🆕 PENDING: date, currency, number
│       └── constants.js               # 🆕 PENDING: access levels, types
│
└── modules/                           # EACH MODULE IS LAZY + ISOLATED
    ├── auth/                          # ✅ Phase 1
    │   ├── pages/LoginPage.jsx        # ✅ Fixed B2 (import schema), B5 (post-login redirect)
    │   ├── services/authService.js    # ✅ (reference pattern)
    │   └── validators/loginSchema.js  # ✅ Now used by LoginPage
    ├── dashboard/                     # ✅ Phase 1 (placeholder)
    │   ├── pages/DashboardPage.jsx
    │   └── services/dashboardService.js
    │
    ├── usuarios/                      # 🆕 Phase 2
    ├── organizacion/                  # 🆕 Phase 2
    ├── catalogos/                     # 🆕 Phase 2
    ├── rrhh/                          # 🆕 Phase 2
    ├── empleados/                     # 🆕 Phase 3
    ├── asistencia/                    # 🆕 Phase 3
    ├── produccion/                    # 🆕 Phase 3
    ├── nomina/                        # 🆕 Phase 3
    ├── bonos/                         # 🆕 Phase 3
    ├── rbac/                          # 🆕 Phase 4
    └── auditoria/                     # 🆕 Phase 4
```

---

## 8. TECH STACK (exact versions)

| Package | Version | Purpose |
|---------|---------|-----------|
| react | ^19.2 | UI runtime |
| react-dom | ^19.2 | DOM rendering |
| react-router-dom | ^7.15 | SPA routing |
| @tanstack/react-query | ^5.100 | Server state, cache, mutations |
| zustand | ^5.0 | Client state (auth, tenant, ui) |
| axios | ^1.16 | HTTP client (single) |
| react-hook-form | ^7.76 | Form state management |
| @hookform/resolvers | ^5.4 | Zod integration |
| zod | ^4.4 | Schema validation |
| framer-motion | ^12.40 | Animations |
| lucide-react | ^0.577 | Icons |
| sonner | ^2.0 | Toast notifications |
| date-fns | ^4.3 | Date formatting |
| tailwindcss | ^4.3 | Utility CSS |
| @tailwindcss/vite | ^4.3 | Vite plugin |
| vite | ^8.0 | Build tool |
| @vitejs/plugin-react | ^6.0 | React Fast Refresh |

---

## 8.1 Lazy Loading Pattern (v2.1+)

### React.lazy Estándar (Reemplaza createCustomLazy)

```typescript
// src/core/utils/customLazy.ts
import { lazy, type ComponentType } from 'react';

export function createLazy<T extends ComponentType<any>>(
  importFn: () => Promise<{ default: T }>
) {
  return lazy(importFn);
}
```

### lazyImportsMap - Import Functions + getLazyImports()

```typescript
// src/core/permissions/lazyImportsMap.ts
type LazyImport = () => Promise<{ default: ComponentType<any> }>;

const importMap: Record<string, { list?: LazyImport; create?: LazyImport; ... }> = {
  reportes: {
    list: () => import('@/modules/reportes/pages/ReportesDashboardPage'),
  },
  // ...
};

export function getLazyImports(clave: string) {
  const imports = importMap[clave];
  if (!imports) return { list: stub };

  return {
    list: imports.list ? lazy(imports.list) : stub,
    create: imports.create ? lazy(imports.create) : undefined,
    // ...
  };
}
```

### ModuleManifest - Tipos Compatibles

```typescript
// src/core/permissions/types.ts
type LazyComponent = LazyExoticComponent<any> | (() => Promise<{ default: ComponentType<any> }>);

export interface ModuleManifest {
  lazy: LazyComponent;
  lazyCreate?: LazyComponent;
  lazyDetail?: LazyComponent;
  lazyEdit?: LazyComponent;
}
```

### builder.tsx - Cast para JSX

```typescript
const Component = manifest.lazy as React.ComponentType;
return <Component />;
```

---

## 8.2 Módulo Reportes (v2.1+)

### Estructura
```
src/modules/reportes/
├── types/reportesTypes.ts       # KPIs + reportes types
├── hooks/useReportes.ts         # 10 hooks React Query
├── constants/reportesConstants.ts # 6 filtros + 6 menú items
└── pages/ReportesDashboardPage.tsx # Dashboard + 6 sub-pestañas
```

### Sub-vistas (pestañas)
| Key | Label | Hooks | Endpoints |
|-----|-------|-------|-----------|
| dashboard | Dashboard | useReportesDashboard | `/reportes/dashboard` |
| nomina | Nómina | useNominaResumen, useNominaDetalle | `/reportes/nomina` |
| asistencia | Asistencia | useAsistenciaResumen, useAsistenciaPorEmpleado | `/reportes/asistencia` |
| produccion | Producción | useProduccionResumen, useProduccionPorEmpleado | `/reportes/produccion` |
| costos | Costos | useCostosResumen | `/reportes/costos` |
| ranking | Ranking | useRankingEmpleados | `/reportes/ranking` |

### SaaS Modules Mapeados
| SaaS Code | Categoría | Endpoints Backend |
|-----------|-----------|-------------------|
| REPORTES_BASICOS | REPORTES | `/dashboard`, `/asistencia`, `/produccion`, `/export` |
| REPORTES_AVANZADOS | REPORTES | `/nomina`, `/costos`, `/ranking`, `/kpis/:id`, `/export` |

### FilterConfig Extendido
```typescript
// src/shared/components/ui/DataTableFilters.tsx
export interface FilterConfig {
  key: string;
  label: string;
  type: 'text' | 'select' | 'date-range' | 'number' | 'date';
  options?: { value: string; label: string }[];
  placeholder?: string;
  optionsEndpoint?: string;  // NUEVO: fetch dinámico de opciones
  icon?: React.ComponentType<{ size?: number }>;  // NUEVO: icono en filtro
}
```

---

## 9. AUTH FLOW

### Login Flow
1. User enters credentials on `/login`
2. `POST /usuarios/login` with `{ user, password }`
3. Backend sets httpOnly cookie (JWT, 24h expiry)
4. Response: `{ success, data: { user, permisos } }`
5. `authStore.login()` → persist to sessionStorage → set state
6. `navigate(from, { replace: true })` → redirect to original destination or `/dashboard`

### Session Validation Flow
1. App mounts → `authStore.initialize()`
2. Read sessionStorage → hydrate immediately (instant UI, no spinner)
3. Background: `GET /usuarios/me` → validate cookie is still valid
4. If valid → update store + sessionStorage
5. If invalid (401) → clear sessionStorage → redirect to `/login`

### Logout Flow
1. User clicks "Cerrar Sesión" in Header
2. `POST /usuarios/logout` → invalidate cookie on backend
3. `authStore.logout()` → clear state + sessionStorage
4. `navigate('/login')`

### Session Expiry Flow
1. JWT expires (24h) → backend returns 401
2. Axios interceptor catches 401 → dispatches `auth:logout` event
3. `authStore` listener calls `logout()` → clears state + sessionStorage
4. `window.location.href = '/login'` (hard redirect — no React state)

### Refresh Token (Future Design)
```
Backend currently has NO refresh endpoint.
When POST /usuarios/refresh is implemented:

  Interceptor:
    if (status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        queue.push(originalRequest);  // Wait for active refresh
        return;
      }
      isRefreshing = true;
      try {
        await api.post('/usuarios/refresh');  // Renew JWT
        processQueue(null, api);              // Retry queued requests
        return api(originalRequest);
      } catch {
        processQueue(refreshError);
        authStore.logout();                   // Refresh failed → logout
        throw refreshError;
      }
    }

  Request queue:
    let isRefreshing = false;
    let failedQueue = [];
    function processQueue(error, api) {
      failedQueue.forEach(({ resolve, reject }) => error ? reject(error) : resolve());
      failedQueue = [];
    }
```

---

## 10. MULTI-TENANT STRATEGY

### Tenant Scope
- `GET /usuarios/me/scope` returns `{ empresas: [...], ranchos: [...] }`
- Single-tenant users get 1 empresa → auto-selected
- Multi-tenant users get N empresas → `TenantSwitcher` in Header

### Tenant in Queries
- Every query key includes `id_empresa` in params
- Switching empresa → `queryClient.invalidateQueries()` → all queries refetch
- Query key example: `['empleados', 'list', { page: 1, id_empresa: 2 }]`

### Tenant Persistence
- Saved in `localStorage` key `tenant:v1`
- On load: validate saved tenant is still in scope
- If not in scope → fallback to first empresa

---

## 11. ARCHITECTURE CHECKS (automated validation)

```
[ ] No file in core/ imports from shared/ or modules/
[ ] No file in shared/ imports from modules/
[ ] No module imports from another module (modules/usuarios → modules/empleados ❌)
[ ] All api imports use @/core/api/client, not native fetch()
[ ] All table components use EnterpriseDataTable
[ ] No component has inline permission logic (only PermissionGuard/usePermission)
[ ] All server state is in TanStack Query, not Zustand
[ ] All mutations have onSuccess with invalidateQueries
[ ] All queryKeys follow convention ['entity', 'operation', params]
[ ] All forms use react-hook-form + zod (external schema)
[ ] No JWT token in localStorage or sessionStorage
```

---

## 12. BUG FIX LOG (Phase 1)

| Bug | File | Issue | Fix | Status |
|-----|------|-------|-----|--------|
| B1 | `usePermission.js:10` | Read `user?.permisos` (always undefined) | Read `useAuthStore(s => s.permisos)` | ✅ Fixed |
| B2 | `LoginPage.jsx` | Inline zod schema | Import from `validators/loginSchema.js` | ✅ Fixed |
| B3 | `Header.jsx` | Dead buttons (Mi Perfil, Configuración) | Added `onClick` with `toast.info('Próximamente')` | ✅ Fixed |
| B4 | — | Reserved for future | — | — |
| B5 | `LoginPage.jsx:32` | No post-login redirect | `navigate(location.state?.from?.pathname)` | ✅ Fixed |
| B6 | `public/icons.svg` | Template file irrelevant | Removed | ✅ Fixed |
| B7 | `.env.development` | `VITE_API_BASE_URL` causes dual mechanism | Removed (use Vite proxy) | ✅ Fixed |
| B8 | `client.js` | No network error handling | Added `!error.response` check | ✅ Fixed |
| B9 | `SelectField.jsx:13` | Coerces all values to string | Preserves original type from options | ✅ Fixed |
| B10 | `EmpresasTab.tsx` | Missing auto-config UI | Added loading states, auto/manual badges, recalc button | ✅ Fixed |

---

## 14. EMPRESAS TAB — AUTO-CONFIG UI (2026-08-23)

El componente `EmpresasTab` (`src/modules/master-corporativos/components/EmpresasTab.tsx`) implementa la UI completa para la configuración automática de módulos.

### Estados de Carga

| Estado | Variable | Uso |
|--------|----------|-----|
| Tipo nómina | `nominaLoading` | Spinner en botones PRENOMINA/NOMINA_FISCAL |
| Tipos sector | `sectoresLoading` | Spinner en chips + chevron dropdown |
| Módulos | `modulosLoading` (string) | Spinner per-module en toggle |

```typescript
// En EmpresaRow:
const [nominaLoading, setNominaLoading] = useState(false);
const [sectoresLoading, setSectoresLoading] = useState(false);
const [modulosLoading, setModulosLoading] = useState<string | null>(null);

// Tipo nómina
const handleChangeNomina = async (tipo: 'PRENOMINA' | 'NOMINA_FISCAL') => {
  if (tipo === localNomina) return;
  setNominaLoading(true);
  try {
    await onChangeNomina(tipo);  // llama hook mutateAsync
  } finally {
    setNominaLoading(false);
  }
};

// Tipos sector
const handleSectoresChange = async (newTipos: string[]) => {
  setLocalSectores(newTipos);
  setSectoresLoading(true);
  try {
    await onUpdateSectores(newTipos);
  } finally {
    setSectoresLoading(false);
  }
};

// Toggle módulos
<ModuleToggle
  checked={m.asignado}
  onChange={(activo) => {
    setModulosLoading(m.codigo);
    onToggle(m.codigo, activo).finally(() => setModulosLoading(null));
  }}
  disabled={isPending || m.heredado || modulosLoading === m.codigo}
  loading={modulosLoading === m.codigo}
/>
```

### Badges Auto / Manual / Heredado

```typescript
// En module list render:
const moduloActual = empresa.modulos?.find(m => m.codigo === m.codigo);
const esAuto = moduloActual?.origen === 'auto';

// En module row render:
<div className="flex items-center gap-2">
  <ModuleToggle ... />
  {esAuto && (
    <Badge variant="default" size="sm" className="bg-indigo-500/10 text-indigo-400 border-indigo-500/20 px-1.5 py-0 text-[9px]">
      Auto
    </Badge>
  )}
  {m.heredado && (
    <Badge variant="default" size="sm" className="bg-amber-500/10 text-amber-400 border-amber-500/20 px-1.5 py-0 text-[9px]">
      Heredado
    </Badge>
  )}
</div>
```

### Hook `useRecalcularModulosEmpresa`

```typescript
// En useMasterCorporativos.ts:
export function useRecalcularModulosEmpresa() {
  const queryClient = useQueryClient();
  return useMutation<ApiResponseBody, unknown, number>({
    mutationFn: (id) => api.post(`/master/empresas/${id}/recalcular-modulos`),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MASTER });
      await queryClient.invalidateQueries({ queryKey: [...QUERY_KEYS.MASTER, 'corporativos'] });
      toast.success(data?.message || 'Módulos recalculados correctamente');
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Error al recalcular módulos');
    },
  });
}
```

### Botón "Recalcular Módulos"

```tsx
// En EmpresaRow expanded section header:
<div className="flex items-center justify-between">
  <h4 className="text-sm font-semibold text-white">Gestión de Módulos</h4>
  <div className="flex items-center gap-2">
    <Badge variant="default" size="sm" className="bg-indigo-500/10 text-indigo-400 border-indigo-500/20">
      {modulosAsignadosCount} de {modulosTotalCount} asignados
    </Badge>
    <Button 
      variant="ghost" 
      size="xs" 
      icon={RotateCcw}
      onClick={() => recalcularModulosEmpresa.mutate(empresa.id_empresa)}
      loading={recalcularModulosEmpresa.isPending}
      className="text-slate-400 hover:text-white"
      title="Recalcular módulos automáticamente"
    />
  </div>
</div>
```

### Flujo de Datos Frontend

```
Click tipo_nomina/sector/module
       │
       ▼
setLoading(true)
       │
       ▼
await onChangeNomina(tipo) / onUpdateSectores(tipos) / onToggle(codigo, activo)
       │
       ▼
Backend: ModuleConfigService.recalcularPorX()
       │
       ├── tipo_nomina → recalcularPorTipoNomina()
       ├── tipos_sector → recalcularPorTiposSector()
       ├── areas_produccion → recalcularPorAreasProduccion()
       └── manual → recalcularModulosEmpresa()
       │
       ▼
Toast success/error (via hook onSuccess/onError)
       │
       ▼
queryClient.invalidateQueries() → refetch EmpresasTab
       │
       ▼
setLoading(false)
```

### Tipos TypeScript Actualizados

```typescript
// types/masterTypes.ts
interface EmpresaModulo {
  codigo: string;
  nombre: string;
  categoria: string;
  asignado: boolean;
  heredado: boolean;
  activado_en?: string;
  origen?: 'auto' | 'manual';  // ← NUEVO: tracking origen
  rbac_sistema_ids?: number[];
}
```

---

## 14. BACKEND CONTEXT UPDATES (for frontend developers)

### New Endpoints

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `PUT /api/master/empresas/:id/tipo-nomina` | `PUT` | Cambia tipo nómina + recalcula módulos auto |
| `PUT /api/master/empresas/:id/tipos-sector` | `PUT` | Actualiza tipos sector + recalcula módulos auto |
| `POST /api/master/empresas/:id/recalcular-modulos` | `POST` | Recalculo manual completo de módulos |

### Module Origen Field

```json
{
  "id_empresa_modulo": 1,
  "id_empresa": 5,
  "id_modulo_sistema": 12,
  "activo": true,
  "origen": "auto",        // "auto" | "manual"
  "activado_por": 1,
  "activado_en": "2026-08-23T10:30:00.000Z"
}
```

El campo `origen` permite a la UI distinguir módulos configurados automáticamente vs manualmente.

### New Module Codes

| Código | Nombre | Categoría | Disponible en |
|--------|--------|-----------|---------------|
| `CULTIVOS` | Gestión de Cultivos | OPERACION | AGRICOLA |
| `VARIEDADES` | Gestión de Variedades | OPERACION | AGRICOLA |
| `ITEM_DESTAJO` | Items de Destajo | OPERACION | PROCESO |
| `PRECIO_DESTAJO` | Precios de Destajo | OPERACION | PROCESO |
| `REPORTES_AVANZADOS` | Reportes Configurables | REPORTES | NOMINA_FISCAL (opcional) |
| `NOMINA_EXPORTACIONES` | Exportaciones Nómina | NOMINA | NOMINA_FISCAL (opcional) |

---

**Fin del documento**

| Fix | Files | Issue | Solution | Status |
|-----|-------|-------|----------|--------|
| #1 | `customLazy.ts` | 41 líneas custom component | `React.lazy` nativo (6 líneas) | ✅ |
| #2 | `lazyImportsMap.ts` | 90+ errores TS2322 | Import functions + `lazy()` wrapper | ✅ |
| #3 | `types.ts`, `authStore.ts` | 4 errores TS2322/TS2339 | `LazyComponent` union type | ✅ |
| #4 | `builder.tsx` | 7 errores TS2786 | Cast `as React.ComponentType` | ✅ |
| #5 | `DataTableFilters.tsx` | 20 errores TS2353 | `optionsEndpoint`, `icon` en `FilterConfig` | ✅ |
| #6 | `queryKeys.ts` | Falta `REPORTES` | Agregado | ✅ |
| #7 | `useReportes.ts` | 10 errores TS2339 | Usa `QUERY_KEYS.REPORTES` | ✅ |
| #8 | `reportesConstants.ts` | 20 errores TS2353 | Compatible con Fix #5 | ✅ |
| #9 | `ReportesDashboardPage.tsx` | 25 errores | Imports, `CardHeader` sin `icon`, `FilterValues` tipado | ✅ |

**Total: ~169 errores TypeScript → 0**

---

## 13. BACKEND CONTEXT (for frontend developers)

### Auth Endpoints
- `POST /usuarios/login` → `{ user, permisos }` + httpOnly cookie
- `GET /usuarios/me` → `{ user, permisos }` (session validation)
- `GET /usuarios/me/scope` → `{ empresas, ranchos }` (multi-tenant)
- `POST /usuarios/logout` → invalidate cookie
- **NO** `POST /usuarios/refresh` (future)

### API Response Format
```json
{
  "success": true,
  "data": { ... },
  "pagination": { "page": 1, "pageSize": 10, "total": 50, "totalPages": 5 }
}
```

### Error Format
```json
{
  "success": false,
  "error": "TRIGGER_VALIDATION_ERROR",
  "message": "Description of the validation error"
}
```

### Rate Limits
- 5 login attempts / 15 min
- 3 user creates / hour
- 200 GET / min
- 50 POST / min

### Critical Backend Rules
- Soft delete: DELETE → UPDATE `activo = false`; all lists filter `WHERE activo = true`
- `production.total` calculated by DB trigger — NEVER sent from frontend
- Users with `es_sistema = true` are never exposed in UI
- MASTER role never shown in UI selects
- MASTER bypasses all permission checks
