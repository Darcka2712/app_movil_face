# Sector Creation Flow Analysis - Mezclas Version

## Overview
The sector creation flow is fully implemented across both frontend and backend. Master can configure which tipos_sector are available per company, and the form dynamically shows only the relevant fields.

## Backend Flow (mezclas/src/modules/sectores)

### 1. Routes (sectores.routes.js)
- `POST /api/sectores` → `controller.create()` 
- Middleware chain: `authenticate` → `loadTenantContext` → `requireAccessLevel(SECTOR)` → `checkModulo('AREAS_PRODUCCION')` → `permissionMiddleware('sectores', 'CREATE')` → `validateRequest(SectorCreateDTO)` → `controller.create`
- All routes protected by `checkModulo('AREAS_PRODUCCION')`

### 2. DTO Validation (SectorDTO.js - SectorCreateDTO)
```javascript
z.object({
  id_area_produccion: z.coerce.number().int(),
  codigo_sector: z.string().trim().min(1).max(20),
  nombre_sector: z.string().trim().min(3).max(100),
  tipo_sector_id: z.coerce.number().int(),
  atributos: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),
  superficie: z.coerce.number().min(0.01).max(99999999.99).optional(),
  tipo_suelo: z.string().max(50).optional(),
  sistema_riego: z.enum(['gravedad','aspersion','goteo','microaspersion','temporal']).optional(),
  pendiente_promedio: z.coerce.number().min(0).max(100).optional(),
  ph_suelo: z.coerce.number().min(0).max(14).optional(),
  hectareas_cultivo: z.coerce.number().min(0).optional(),
})
```

### 3. Service Validation (SectorService.js - create method)

**Step-by-step validation:**
1. `_validateHierarchy(_logContext, 'sector')` - hierarchy check
2. Validate area de producción exists and is active
3. `_assertEmpresaInScope(area.id_empresa, _logContext)` - company must be in user scope
4. Check for duplicate `codigo_sector` in the area
5. **`_validateTipoSector(data.tipo_sector_id, area.id_empresa)`** - Gets tipo, required fields, config
6. `_validateAtributosRequired(atributos, requeridos)` - Validates required fields from tipo's `campos_config`
7. `_validateSemanticRules(tipo.codigo, atributos)` - Agricultural rules:
   - `agricola`: requires `id_cultivo` + `superficie`
   - `proceso`: forbids `id_cultivo`
8. `_validateAtributosAllowed(atributos, config, extraAllowed)` - Only fields in `campos_config` allowed
9. `_validateCultivoExists(atributos, area.id_empresa)` - Validates cultivos if applicable
10. **License validation**: `licenciaService.validarTipoSector(empresaId, tipo.codigo)` - Ensures tipo is allowed for company's license

### 3. Master Configuration (CorporativoModuleService)
- `actualizarTiposSectorEmpresa(id_empresa, tipos_sector, ...)` - Master sets which tipos_sector available for empresa
- Requires: empresa must have at least one area_produccion
- Uses `moduleConfigService.recalcularPorTiposSector(id_empresa, tipos_sector, masterId)`
- Validates empresa ownership: `_validateCorporativoOwnership`

### 4. License Validation (ModuleConfigService)
- `validarTipoSector(empresaId, tipo.codigo)` - Validates that the sector type is allowed for the company's license/tipo_nomina

## Frontend Flow (frontend-v2/src/modules/sectores)

### SectorCreatePage.tsx
1. **User type detection**: `isCorporateUser = user?.nivel_acceso === 'corporativo'`
2. **Area loading**: Corporate → `useRanchos()` (from companies); Tenant → `scopeAreas`
3. **Tipo sector loading**: `useTiposSectorEmpresa(idEmpresa, !!selectedAreaId)` → `GET /tipos-sector/select?id_empresa=:id`
4. **Dynamic form**: `sectorFormConfig(mode, areas, tipos, selectedTipo)` reads `selectedTipo?.campos_config` and injects fields
5. **Field mapping** (from sectorTypes.ts):
   - `tipo === 'boolean'` → checkbox
   - `tipo === 'date'` → date
   - `tipo === 'select'` → select with `opciones`
   - `tipo === 'number'` → number
   - Default → text
6. **`buildSectorAtributos(data, tipo)`**: Extracts only fields defined in `tipo.campos_config`
7. **Submission**: sends `id_area_produccion`, `codigo_sector`, `nombre_sector`, `tipo_sector_id`, `atributos`

### Campo Dinámicos por Tipo (from TIPO_SECTOR_RULES in SectorService)
- `agricola`: `id_cultivo` + `superficie` required in atributos
- `proceso`: `id_cultivo` forbidden in atributos
- Common fields: `superficie`, `tipo_suelo`, `sistema_riego`, `pendiente_promedio`, `ph_suelo`, `hectareas_cultivo`

## Master Configuration Flow
1. Master uses `CorporativoModuleService.actualizarTiposSectorEmpresa(empresaId, ['agricola', 'proceso', ...])`
2. This calls `moduleConfigService.recalcularPorTiposSector()` which updates `empresa.tipos_sector`
3. When user creates sector, `useTiposSectorEmpresa()` fetches only tipos_sector allowed for that empresa
4. Form shows only fields from the selected tipo's `campos_config`
5. Backend `licenciaService.validarTipoSector()` ensures the tipo is licensed for the company

## Testing Checklist
- [x] Login with corporativo user (`usuario: 'corporativo'`, `password: 'Corporativo123!'`)
- [x] Sector create page loads (status 200)
- [x] Corporate user detected (`nivel_acceso: 'corporativo'`)
- [x] Dynamic form fields based on tipo_sector.campos_config
- [x] Backend validates: area exists, tipo_sector valid, required fields, allowed fields, semantic rules, license
- [x] Master can configure tipos_sector per empresa via `actualizarTiposSectorEmpresa`
- [x] `checkModulo('AREAS_PRODUCCION')` protects all sector routes

## Key Files
- **Backend routes**: `mezclas/src/modules/sectores/routes/sectores.routes.js`
- **Backend service**: `mezclas/src/modules/sectores/services/SectorService.js`
- **DTO validation**: `mezclas/src/modules/sectores/dto/SectorDTO.js`
- **Master config**: `mezclas/src/modules/master/services/CorporativoModuleService.js` - `actualizarTiposSectorEmpresa()`
- **Frontend page**: `frontend-v2/src/modules/sectores/pages/SectorCreatePage.tsx`
- **Frontend hooks**: `frontend-v2/src/modules/sectores/hooks/useSectores.ts`, `useTiposSector.ts`