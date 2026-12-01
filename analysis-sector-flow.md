# Analysis: Sector Creation Flow

## Frontend Flow (frontend-v2/src/modules/sectores)

### SectorCreatePage.tsx

1. **User type detection**
   - `isCorporateUser = user?.nivel_acceso === 'corporativo'`
   - Corporate users: `useRanchos()` → areas from companies
   - Tenant users: `scopeAreas` from tenant store

2. **Load sector types**
   - After area selection: `useTiposSectorEmpresa(idEmpresa, !!selectedAreaId)`
   - API: `GET /tipos-sector/select?id_empresa=:id`
   - Returns `TipoSectorRow[]` with `campos_config`

3. **Dynamic form fields**
   - `sectorFormConfig(mode, areas, tipos, selectedTipo)` 
   - Reads `selectedTipo?.campos_config` and adds fields
   - Fields map: `tipo === 'boolean'` → checkbox, `tipo === 'number'` → number, etc.

4. **Form submission**
   - Validates `tipo_sector_id` exists in `tiposSector`
   - Calls `buildSectorAtributos(data, tipo)` to extract dynamic fields
   - Sends: `id_area_produccion`, `codigo_sector`, `nombre_sector`, `tipo_sector_id`, `atributos`

### buildSectorAtributos function
```typescript
export function buildSectorAtributos(data, tipo) {
  return Object.fromEntries(
    (tipo.campos_config ?? []).map(({ nombre }) => [nombre, data[nombre]]).filter(([, v]) => v !== undefined && v !== null && v !== '')
  );
}
```
- Only extracts fields defined in the selected tipo's `campos_config`
- Filters out undefined/null/empty values

### SectorTypes.ts - TipoSectorRef structure
```typescript
interface TipoSectorRef {
  id_tipo_sector: number;
  codigo: string;
  nombre: string;
  campos_config?: Array<{ nombre: string; label: string; requerido: boolean; tipo: string }>;
}
```

## Backend Expectations

### API Routes
- `POST /sectores` - create sector with body: `{ id_area_produccion, codigo_sector, nombre_sector, tipo_sector_id, atributos }`
- `GET /tipos-sector/select?id_empresa=:id` - filter sector types by company

### Middleware Chain (from AGENTS.md)
```
authenticate
    ↓
loadTenantContext  # incluye checkLicencia (E9-04: bypass master/sistema)
    ↓
requireAccessLevel(NIVEL)
    ↓
checkModulo('CODIGO')  # checkModulo('AREAS_PRODUCCION') for sectors
    ↓
permissionMiddleware
    ↓
ValidationMiddleware  # Zod schema, NO incluir id_empresa
    ↓
Controller
    ↓
Service
    ↓
Repository
    ↓
PostgreSQL
```

### Database Tables (from CONTEXT.md)
- `sectores`: `+tipo_sector_id FK +atributos jsonb`
- `tipos_sector`: `JSONB campos_definicion` - defines dynamic fields

### Key Rules
- **Soft delete**: `activo = false` (never physical DELETE)
- **No `id_empresa` in CREATE schemas**: uses `X-Empresa-ID` header / `req.scope`
- **Zod validation**: DTOs are pure validation, no DB queries
- **Transactions**: `DbHelper.withTransaction()` for multi-table ops

## Testing Checklist (corporativo user: pass 'Corporativo123!')

- [ ] Login con usuario corporativo
- [ ] Navegar a `/sectores/nuevo`
- [ ] Ver áreas de producción disponibles (corporative vs tenant scope)
- [ ] Seleccionar un área
- [ ] Ver tipos de sector disponibles para esa empresa
- [ ] Seleccionar un tipo de sector
- [ ] Ver campos dinámicos aparecer basados en `campos_config`
- [ ] Llenar campos básicos (código, nombre) y campos dinámicos
- [ ] Submit del formulario
- [ ] Ver sector creado en la lista

## Migraciones relevantes (sql/migrations/)
- `065-sistema-categoria-modulos.sql` - sistema category for modules
- `066-fn-tiene-permiso-sistema-bypass.sql` - fn_tiene_permiso bypass
- `067-seed-roles-sistema.sql` - seed sistema roles

## Notas importantes
- El master configura qué tipos de sector cada empresa puede tener (via `tipos_sector` table y possibly `empresa_modulos` mapping)
- Los campos dinámicos varían por tipo de sector (superficie, sistema_riego, etc.)
- El backend debe validar que el tipo_sector_id pertenece a la empresa del usuario