# Frontend Módulo Usuarios — Diseño de Alineación

**Fecha:** 2026-10-06
**Módulo:** `usuarios` (tenant-level)
**Destino:** implementación por Qwen sin adivinar nada
**Fuente de verdad:** contrato real del backend `mezclas` (contrato v2), verificado con llamadas API reales — ver §Anexo.

---

## 0. Contexto

### 0.1 Backend — contrato v2 (vigente)

- `nivel_acceso` en CREATE es **opcional**: el service lo **deriva del rol** seleccionado. El frontend NO debe enviarlo.
- UPDATE es **parcial**: todos los campos opcionales. `password` solo aplica si viene (complejidad **estricta**: mayúscula + minúscula + número + especial).
- Unicidad usuario/email se valida en el **service** con `excludeId` (el propio usuario se excluye).
- Asignaciones ABAC: `POST /usuarios/:id/asignar-empresas` body `{ id_empresas: number[] }`; `POST /usuarios/:id/asignar-areas-produccion` body `{ id_areas_produccion: number[] }`. **Arreglo vacío `[]` = limpiar asignaciones** (permitido).
- Reglas de coherencia (create y update, post-estado):
  - `tipo_usuario='dashboard'` → NO puede tener `id_area_produccion`/`id_area`/`id_sector` directos (usar N:M).
  - `tipo_usuario='dispositivo'` → solo niveles `area_produccion` o `sector`.
  - Niveles `empresa`/`area_produccion`/`sector` → **`id_empresa` obligatorio**.
  - Nivel `area_produccion` → **`id_empleado` obligatorio**.
  - Rol legacy `codigo_rol='SISTEMA'` → no asignable.
- Protecciones self (editar tu propio usuario): NO puedes cambiar `id_rol`, `nivel_acceso` ni `activo`. NO puedes eliminarte.

### 0.2 Estado del frontend (verificado en código)

**Ya funciona:** lista (carga), crear (roles no-tenant), activar/desactivar, detalle con lazy tabs (`tabsOpened`), `ScopeAssignmentModal`, hooks de asignación.

**Ya corregido en esta iteración (NO re-hacer, NO revertir):**
1. `UserEditPage` ya no envía `null` en opcionales (envía `''`).
2. `UserEditPage` omite `id_rol` cuando el target es el propio usuario (`isSelf`).
3. Backend: unicidad con `excludeId` real (`id_usuario`) — edit guarda sin cambiar usuario/email.
4. Backend: dato legacy usuario #6 limpiado (`id_area_produccion=NULL`).
5. Seeder `seed-demo-data.mjs` ya no setea `id_area_produccion` directa en usuarios dashboard.
6. Backend: `GET /usuarios/search` ahora devuelve `usuario` (antes `username` raw) — la columna "Usuario" del listado funciona sin cambio de frontend.
7. Backend: `replaceEmpresas`/`replaceAreasProduccion` arreglados (409 UNIQUE en re-asignación; ahora `notIn` + upsert).
8. Frontend: **multi-empresa implementado en CREATE y EDIT** (checkboxes `emp_*`, pre-check en edit, chain `asignar-empresas`).
9. Backend: `/usuarios/me/scope` enriquecido (`empresas`/`areas_produccion` como objetos + ids compat) — arregla modal, selects de dispositivos/asistencia/sectores y switching.

**Pendiente (alcance de este spec):** secciones 1–5 abajo.

---

## 1. TIPOS TYPESCRIPT

**Archivo:** `src/modules/users/types/userTypes.ts` (REEMPLAZAR contenido).

Basado EXACTAMENTE en respuestas reales capturadas (§Anexo A).

```ts
export type NivelAcceso =
  | 'master' | 'sistema' | 'corporativo'
  | 'empresa' | 'area_produccion' | 'sector';

export type TipoUsuario = 'dashboard' | 'dispositivo';

/** Campos comunes lista + detalle */
export interface UserBase {
  id_usuario: number;
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  email: string;
  activo: boolean;                    // backend responde boolean
  id_rol: number;
  created_at: string;
  rol: {
    nombre_rol: string;
    codigo_rol: string;
    nivel_acceso: NivelAcceso;
  } | null;
}

/** Fila de lista — GET /usuarios/search (campo `usuario`, uniforme tras fix backend) */
export interface UserRow extends UserBase {
  usuario: string;
  id_empresa: number | null;
}

/** Detalle — GET /usuarios/:id. OJO: campo `usuario` (aquí sí) */
export interface UserDetail extends UserBase {
  usuario: string;
  telefono: string | null;
  foto_perfil: string | null;
  ultimo_login: string | null;
  updated_at: string;
  id_corporativo: number | null;
  id_empresa: number | null;
  id_area_produccion: number | null;
  id_empleado: number | null;
  tipo_usuario: TipoUsuario;
  empresa: { nombre_empresa: string } | null;
  areaProduccion: { nombre_area: string } | null;
  corporativo: { nombre_corporativo: string } | null;
}

/** POST /usuarios — campos exactos del DTO backend */
export interface UserCreateDTO {
  nombre: string;                // 3..100
  apellido_paterno: string;      // 1..100
  usuario: string;               // 3..50 (backend lo pasa a minúsculas)
  email: string;                 // formato email
  password: string;              // 8..255 · mayúscula + minúscula + dígito
  id_rol: number;                // requerido
  apellido_materno?: string;     // ≤100
  telefono?: string;             // ≤15
  id_empresa?: number;           // REQUERIDO si nivel del rol ∈ empresa|area_produccion|sector
  id_area_produccion?: number;   // solo tipo_usuario=dispositivo
  id_empleado?: number;          // REQUERIDO si nivel del rol = area_produccion
  tipo_usuario?: TipoUsuario;    // default 'dashboard'
  foto_perfil?: string;          // ≤255
  // NO incluir nivel_acceso — el backend lo deriva del rol
}

/** PUT /usuarios/:id — parcial. Completar solo lo que se quiere cambiar */
export interface UserUpdateDTO {
  nombre?: string;               // 3..50
  usuario?: string;              // 3..50
  email?: string;
  password?: string;             // 8..255 · ESTRICTA: + carácter especial
  apellido_paterno?: string;     // 1..100
  apellido_materno?: string;     // ≤100 (usar '' para vaciar; NUNCA null)
  telefono?: string;             // ≤15 (usar '')
  id_rol?: number;               // OMITIR si isSelf
  id_empresa?: number;
  id_area_produccion?: number;
  id_empleado?: number;
  tipo_usuario?: TipoUsuario;
  foto_perfil?: string;          // ≤255 (usar '')
  // activo se maneja SOLO con useToggleUserActivo; OMITIR si isSelf
}

/** GET /usuarios/roles — rol activo */
export interface Role {
  id_rol: number;
  codigo_rol: string;
  nombre_rol: string;
  descripcion: string | null;
  nivel_acceso: NivelAcceso;
  activo: boolean;
}

/** GET /empresas/select */
export interface EmpresaOption {
  id_empresa: number;
  codigo_empresa: string;
  nombre_empresa: string;
  id_corporativo: number;
  activo: boolean;
}

/** GET /empleados/empresa/:id_empresa/select */
export interface EmpleadoOption {
  id_empleado: number;
  codigo_empleado: string;
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  id_area_produccion: number | null;
  id_area: number | null;
  id_empresa: number;
}

/** Paginación real de /usuarios/search */
export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}
```

---

## 2. CONSTANTES

**Archivo:** `src/modules/users/constants/userConstants.ts` (MODIFICAR).

### 2.1 Mantener tal cual (ya alineado con backend)

```ts
// Pesos EXACTOS de utils/hierarchy.js del backend — verificado
export const NIVEL_PESOS = { master: 100, sistema: 80, corporativo: 60, empresa: 40, area_produccion: 20, sector: 10 }

// Mirror de HierarchyValidationService.canAssign: master → true; resto estricto >
export function puedeAsignarNivel(tuNivel, nivelAAsignar): boolean
```

`getRoleVariant` y `USER_FILTERS` se mantienen igual (`search`, `rol`, `activo`).

### 2.2 `userFormConfig(mode: 'create' | 'edit')` — REESCRIBIR

Firma: la página inyecta opciones y recibe el nivel del rol seleccionado para campos condicionales:

```ts
export function userFormConfig(
  mode: 'create' | 'edit',
  opts?: { nivelRol?: NivelAcceso }        // nivel del rol seleccionado (watch de id_rol)
): FormBuilderConfig
```

**Campos base (ambos modos):**

| Campo | fieldType | Requerido | min | max | Nota |
|---|---|---|---|---|---|
| `nombre` | text | ✅ | 3 | create:100 / edit:50 | |
| `apellido_paterno` | text | ✅ | 1 | 100 | |
| `apellido_materno` | text | — | — | 100 | backend update acepta ≤100 — no inventar 50 |
| `email` | email | ✅ | — | — | |
| `telefono` | tel | — | — | 15 | |
| `id_rol` | select | ✅ | — | — | opciones inyectadas (roles asignables) |
| `usuario` | text | ✅ | 3 | 50 | create: editable / edit: `disabled` |
| `password` | password | create: ✅ / edit: — | 8 | 255 | create hint: mayús+minús+número · edit hint: + especial |
| `foto_perfil` | text | — | — | 255 | solo edit |

**Campos condicionales (modo create — depende de `opts.nivelRol` del rol elegido):**

| Campo | Aparece si nivel del rol ∈ | Requerido | fieldType |
|---|---|---|---|
| `id_empresa` | `empresa`, `area_produccion`, `sector` | ✅ | select (EmpresaOption[]) |
| `id_empleado` | `area_produccion` | ✅ | select (EmpleadoOption[] filtrado por id_empresa) |
| `tipo_usuario` | nivel `area_produccion` o `sector` → select completo; resto → fijo `'dashboard'` (oculto o solo lectura) | — | select: dashboard / dispositivo |

**Regla de la página:** al cambiar `id_rol`, recalcular `opts.nivelRol` (desde `useAssignableRoles()` — el rol trae `nivel_acceso`) y regenerar los campos. Si el nivel deja de ser tenant, limpiar `id_empresa`/`id_empleado` del form.

---

## 3. HOOKS (TanStack Query)

**Archivo:** `src/modules/users/hooks/useUsers.ts` (REESCRIBIR/EXTENDER).

```ts
// —— Lista —— GET /usuarios/search
// params: { search?, rol?, activo?, page?, pageSize? }
// ⚠️ El controller del backend lee `pageSize` (NO `limit`) para el tamaño de página.
// Respuesta: { success, data: UserRow[], pagination: PaginationMeta }
useUsers(params?, enabled = true) → useQuery, staleTime 30_000

// —— Detalle —— GET /usuarios/:id → { success, data: UserDetail }
useUser(id) → useEntity<UserDetail>(QUERY_KEYS.USUARIOS, id)   // key: [...USUARIOS,'detail',id]

// —— Roles —— GET /usuarios/roles (solo activos) → { success, data: Role[] }
useUserRoles() → staleTime 30 * 60_000
useAssignableRoles() → filtra con puedeAsignarNivel(nivel, rol.nivel_acceso)

// —— Selects para el form ——
useEmpresasSelect() → GET /empresas/select, staleTime 5 * 60_000     // NUEVO
useEmpleadosSelect(idEmpresa, enabled) → GET /empleados/empresa/${idEmpresa}/select  // NUEVO

// —— Mutaciones ——
useCreateUser()    → POST   /usuarios            → invalida [...USUARIOS,'search']
useUpdateUser(id)  → PUT    /usuarios/:id        → invalida search + detail
useToggleUserActivo(userId, currentActivo) → PUT /usuarios/:id { activo: !current ? 1 : 0 }
                     → NO renderizar para isSelf; invalida search
useDeleteUser(id)  → DELETE /usuarios/:id        → invalida search; NO permitido para isSelf  // NUEVO
useChangePassword(id) → POST /usuarios/:id/change-password { password, confirmPassword }

// —— Asignaciones (contrato post-fix) ——
useUserEmpresas(userId, enabled)         → GET /usuarios/:id/empresas       // { data:{empresas:[...]} }
useUserAreasProduccion(userId, enabled)  → GET /usuarios/:id/areas-produccion
useAssignEmpresas(userId)                → POST { id_empresas: number[] }    // [] = limpiar ✅
useAssignAreasProduccion(userId)         → POST { id_areas_produccion: number[] } // [] = limpiar ✅

// —— Helper self ——
useIsSelf(userId): boolean   // compara con authStore.user (id ?? id_usuario)
```

**ELIMINAR:** aliases legacy `useAssignRanchos` y `useUserRanchos` (nombre heredado prohibido).

**Construcción de payload en `useUpdateUser` (regla fija):**
- Omitir campos `undefined` y **nunca enviar `null`**; strings vacíos → `''`.
- Omitir `id_rol` y `activo` si `isSelf`.

---

## 4. PÁGINAS Y COMPONENTES

Estructura de carpetas **igual a la actual** `src/modules/users/` (páginas ya existen; se modifican, no se recrean).

### 4.1 `UserListPage.tsx` (MODIFICAR)

1. **Columna "Usuario":** ya funciona — backend devuelve `usuario` en search (fix aplicado). Sin cambio requerido; aplica el tipo `UserRow.usuario`.
2. **Migrar a Patrón B (canónico v8.6):**
   ```tsx
   <EnterpriseDataTable
     permissionModulo="usuarios"
     onView={(id) => navigate(`/usuarios/${id}`)}
     onEdit={(id) => navigate(`/usuarios/${id}/editar`)}
     onCreate={() => navigate('/usuarios/nuevo')}
     onExport={() => exportToCSV(rows, columns, 'usuarios')}
     ...
   />
   ```
   Eliminar `rowActions` completo.
3. **Estado (Activar/Desactivar):** columna propia con botón toggle envuelto en `PermissionGate modulo="usuarios" accion="UPDATE"`, oculto si `row.id_usuario === selfId`. Usa `useToggleUserActivo`.
4. **Eliminar (soft delete):** acción con `ConfirmDialog` variant danger → `useDeleteUser`; oculta si `isSelf`.
5. Paginación: seguir enviando `pageSize` (default 25 actual OK); corregir `total` leyendo `pagination.total`.
6. Filtros `rol`: opciones desde `useUserRoles()`.

### 4.2 `UserCreatePage.tsx` (MODIFICAR — multi-empresa YA implementado)

- `FormBuilder` con `userFormConfig('create')`; los campos condicionales usan `visible(values)` del FormBuilder (evaluado contra valores en vivo + `shouldUnregister`).
- Inyectar `options` en selects: `id_rol` (roles), `id_empleado` (`useEmpleadosSelect(idEmpresa, enabled)`).
- **Multi-empresa (IMPLEMENTADO)**: checkbox fields `emp_{id_empresa}` con `visible: (v) => nivel de v.id_rol ∈ {empresa, area_produccion, sector}`; fuente `scope.empresas` (fallback `useEmpresasSelect()` cuando vacío — ej. MASTER); en submit: `id_empresa` = primera marcada (principal), validar ≥1 marcada para roles tenant; post-create `POST /usuarios/:id/asignar-empresas { id_empresas }`.
- Payload (regla §3): números con `Number()`, sin `nivel_acceso`, sin null, sin claves `emp_*`.
- Éxito → `navigate('/usuarios')`; si la asignación falla, el usuario queda creado y se corrige vía modal.

### 4.3 `UserEditPage.tsx` (MODIFICAR — fixes + multi-empresa ya aplicados)

- Mantener: payload sin nulls, `id_rol` omitido si `isSelf`.
- `id_rol` `disabled` cuando `isSelf` (evita cambio silencioso ignorado).
- **Multi-empresa (IMPLEMENTADO)**: checkboxes `emp_{id_empresa}` con pre-check desde `GET /usuarios/:id/empresas`; `visible` solo si el rol seleccionado es tenant y `!isSelf`; submit: `POST /usuarios/:id/asignar-empresas { id_empresas }` **solo si la selección cambió**; si la empresa principal actual queda fuera de la selección, se actualiza `id_empresa` a la primera marcada.
- `defaultValues` desde `flattenUserForForm` (ya existe); `password` siempre vacío al cargar.

### 4.4 `UserDetailPage.tsx` (MANTENER — ya cumple)

- Lazy tabs con `tabsOpened` ✅ (empresas/áreas cargan solo al clic).
- Tab Auditoría: mantener stub.
- Botón Editar ✅; Badge activo ✅; badge rol con `user.rol.nivel_acceso` ✅.

### 4.5 `ScopeAssignmentModal.tsx` (MANTENER)

- Ya usa `id_empresas`/`id_areas_produccion` ✅ y soporta limpiar (arreglo vacío ahora permitido por backend).
- Único ajuste: en `handleSave`, enviar SIEMPRE `selectedIds` (incluido `[]`).

### 4.6 Rutas / Manifest (NO TOCAR)

- `src/core/permissions/moduleManifest.ts` → `usuarios` ya mapeado a las 4 páginas.
- `builder.tsx` genera rutas + guards automáticamente.

---

## 5. ADVERTENCIAS DEL BACKEND (para el frontend)

### 5.1 Errores que el frontend DEBE manejar (mensajes exactos)

| HTTP | Mensaje backend | Cuándo |
|---|---|---|
| 400 | `Errores de validación: ...` | DTO Zod (formato, min/max, complejidad password) |
| 400 | `id_empresa requerido para nivel {nivel}` | create con rol tenant sin empresa |
| 400 | `Usuarios de área deben tener un empleado asociado` | create rol area_produccion sin id_empleado |
| 400 | `Usuario dashboard no puede tener área de producción...` | dashboard con id_area_produccion |
| 400 | `Usuarios dispositivo solo pueden crearse en niveles área de producción o sector` | dispositivo mal nivel |
| 400 | `El rol SISTEMA es legacy y no puede asignarse a usuarios` | rol id=2 |
| 400 | `El usuario o email ya existe` | unicidad (otro usuario) |
| 400 | `No puedes modificar tu propio rol, nivel de acceso o estado de activación` | self + id_rol/nivel/activo |
| 400 | `No puedes eliminar tu propio usuario` | self DELETE |
| 400 | `No tienes permisos para crear usuarios de nivel '{nivel}'` | jerarquía create |
| 403 | `No tienes autoridad para modificar este usuario (jerarquía superior)` | actor de nivel ≤ target |
| 403 | `Empresa objetivo fuera del scope asignado` | id_empresa fuera de scope |
| 403 | `Nivel de acceso insuficiente. Requerido: corporativo` | PUT/DELETE/asignar requieren ≥ corporativo |
| 403 | `Sin permiso para 'UPDATE' en módulo 'usuarios'` | RBAC |
| 403 | LICENCIA_INACTIVA / código de licencia | `loadTenantContext` |
| 429 | rate limit | varios limiters por operación |
| 503 | `Sistema de autenticación degradado` | Redis + BD caídos |

Regla UI: mostrar `message` del backend (el interceptor ya muestra toast). No inventar mensajes propios para estos casos.

### 5.2 Diferencias request ↔ response (críticas)

| Tema | Detalle |
|---|---|
| `activo` | request acepta `0/1/true/false` → response **boolean** |
| Campo usuario | uniforme: **lista y detalle** → `usuario` · **create/update se envía** `usuario` |
| `nivel_acceso` | NO existe en la entidad usuario; viene en `rol.nivel_acceso` (lista y detalle). NUNCA enviarlo |
| `password` | jamás en responses; en update solo si viene (complejidad estricta); en change-password NO exige especial |
| `foto_perfil` | `''` válido; `null` → 400 |
| `apellido_materno`/`telefono` | idem: `''`, no `null` |
| Paginación | controller lee `page` + `pageSize` (el DTO valida `limit` pero NO se usa en paginación); response: `pagination:{page,pageSize,total,totalPages,hasNext,hasPrev}` |
| `created_at` | ISO string (lista y detalle) |
| `id_corporativo`/`id_empresa`/`id_area_produccion`/`id_empleado` | pueden ser `null` en response; en create solo enviar si aplican |
| Assign endpoints | `{ id_empresas: [] }` / `{ id_areas_produccion: [] }` limpian asignaciones (permitido desde backend) |

### 5.3 Comportamientos no obvios

1. **Scope cache 60s** (`redisCache`): tras asignar empresas/áreas, el scope del usuario afectado tarda ≤60s en refrescar (el hook invalida query local, no el cache backend).
2. **Login lockout**: 10 intentos fallidos → bloqueo 1h (`bloqueado_hasta`).
3. **Self-edit**: el form debe deshabilitar rol (y nunca enviar activo en edit).
4. **Usuario plataforma #2 (`sistema`)** — rol SISTEMA legacy: no editable desde UI tenant; excluirlo u ocultar acciones si aparece.
5. **`id_empleado` debe pertenecer a la empresa elegida** (el select se filtra por `id_empresa`).
6. Delete es **soft delete** (campo activo).
7. El listado NO muestra usuarios rol MASTER a actores no-master (filtro backend); no compensar en frontend.

### 5.4 Validaciones a replicar en el form (espejo, UX temprana)

| Campo | Create | Update |
|---|---|---|
| nombre | 3..100 | 3..50 |
| apellido_paterno | 1..100 | 1..100 |
| apellido_materno | ≤100 | ≤100 |
| usuario | 3..50 | 3..50 |
| password | 8..255 mayús+minús+número | 8..255 + especial (solo si se llena) |
| telefono | ≤15 | ≤15 |
| foto_perfil | ≤255 | ≤255 |
| email | email válido | email válido |

(El backend re-valida todo; el form valida para UX. Mensajes de error del backend igual se muestran.)

---

## 6. Tests / verificación para Qwen

- **Unit (backend ya cubierto):** `src/modules/usuarios/test/UsuarioService.test.js` (140 tests módulo).
- **E2E (frontend):** `frontend-v2/tests/e2e/` — agregar/extender caso: crear usuario rol `empresa` (con Empresa), editar sin tocar usuario/email, limpiar asignaciones, self-edit sin cambio de rol.
- **Manual:** list (columna Usuario visible), crear rol `empresa` → 201, editar admin_demo_v → 200.

---

## Anexo A — Evidencia (capturas reales API, 2026-10-07 UTC)

### A.1 `GET /api/v1/usuarios/search?page=1&limit=2`

```json
// pagination
{"page":1,"pageSize":10,"total":13,"totalPages":2,"hasNext":true,"hasPrev":false}
// data[0] — captura post-fix (2026-10-07): campo `usuario`
{"activo":true,"id_usuario":5,"nombre":"Admin","usuario":"master_admin","email":"admin.master@sistema.com","id_rol":1,"apellido_paterno":"Master","apellido_materno":null,"created_at":"2026-10-03T23:02:23.978Z","id_empresa":null,"rol":{"nombre_rol":"Desarrollador Master","codigo_rol":"MASTER","nivel_acceso":"master"}}
```

### A.2 `GET /api/v1/usuarios/6`

```json
{"activo":true,"id_usuario":6,"usuario":"admin_demo_v","email":"admi@agroface.local","nombre":"Admin juan vaca","apellido_paterno":"perez","apellido_materno":"seras","telefono":"3511231232","foto_perfil":"","ultimo_login":"2026-10-06T04:27:03.550Z","id_rol":15,"id_corporativo":5,"id_empresa":7,"id_area_produccion":null,"id_empleado":null,"reset_token_jti":null,"reset_token_used_at":null,"token_version":0,"tipo_usuario":"dashboard","created_at":"2026-10-03T23:02:40.495Z","updated_at":"2026-10-07T05:21:52.453Z","rol":{"nombre_rol":"Administrador de Empresa","codigo_rol":"ADMIN_EMPRESA","nivel_acceso":"empresa"},"empresa":{"nombre_empresa":"AgroFace Demo Principal"},"areaProduccion":null,"corporativo":{"nombre_corporativo":"Grupo Demo AgroFace"}}
```

### A.3 `GET /api/v1/usuarios/roles` (item)

```json
{"activo":true,"id_rol":15,"codigo_rol":"ADMIN_EMPRESA","nombre_rol":"Administrador de Empresa","descripcion":"Administrador con acceso completo a su empresa","nivel_acceso":"empresa","created_by":1,"updated_by":1,"created_at":"...","updated_at":"..."}
```

### A.4 `GET /api/v1/empresas/select` (item)

```json
{"activo":true,"id_empresa":5,"id_corporativo":4,"codigo_empresa":"EMP001","nombre_empresa":"AgroFace Demo Norte","created_at":"...","updated_at":"...","corporativo":{"id_corporativo":4,"nombre_corporativo":"Grupo Agrícola Demo"}}
```

### A.5 `GET /api/v1/empleados/empresa/7/select` (item)

```json
{"id_empleado":5,"codigo_empleado":"EMP-DEMO-001","nombre":"Juan","apellido_paterno":"Pérez","apellido_materno":"López","id_categoria":7,"id_area_produccion":23,"id_area":null,"id_empresa":7,"categoria":{"es_campo":true,"nombre_categoria":"Jornalero"}}
```

### A.6 Pesos de jerarquía (backend `utils/hierarchy.js`)

```js
master:100, sistema:80, corporativo:60, empresa:40, area_produccion:20, sector:10
// canAssign: master→true; resto: peso(actor) > peso(target) estricto
```

---

## Anexo B — Fuera de alcance (no implementar en este pase)

- Regeneración orval (`npm run generate:api`) — congelada por decisión del equipo.
- Auditoría tab real (conectar módulo auditoría).
- Sectores/áreas administrativas ABAC por usuario (backend no expone endpoints de asignación para estos).
- Fix del usuario plataforma #2 en BD (decisión operativa pendiente).
