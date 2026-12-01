# RRHH Modules Implementation Design

## Overview
Implement 10 RRHH modules with frontend CRUD pages following the established pattern (EnterpriseDataTable + FormBuilder + Detail cards). Backend is complete for all modules.

## Modules (Sequential Order)

| Module | Key | Frontend Folder | API Base | Complexity |
|--------|-----|-----------------|----------|------------|
| 1 | empleados | empleados | /api/empleados | High (multi-table) |
| 2 | contratos | contratos | /api/contratos | Medium |
| 3 | asistencia | asistencia | /api/asistencia | Medium |
| 4 | historico_empleados | historico-empleados | /api/historico-empleados | Low |
| 5 | bonos_reglas | bonos-reglas | /api/bonos-reglas | Low |
| 6 | bonos_aplicados | bonos-aplicados | /api/bonos-aplicados | Low |
| 7 | datos_emergencia | datos-emergencia | /api/datos-emergencia | Low |
| 8 | datos_fiscales | datos-fiscales | /api/datos-fiscales | Low |
| 9 | datos_fiscales_empleado | datos-fiscales-empleado | /api/datos-fiscales-empleado | Low |
| 10 | empleado_banco | empleado-banco | /api/empleado-banco | Low |

## Architecture Pattern (Per Module)

```
frontend-v2/src/modules/<module>/
├── types/<module>Types.ts        # Row, Detail interfaces
├── hooks/use<Module>.ts          # useQuery + useMutation hooks
├── constants/<module>Constants.ts # FilterConfig + FormBuilderConfig
├── pages/<Module>ListPage.tsx    # EnterpriseDataTable + filters
├── pages/<Module>CreatePage.tsx  # FormBuilder
├── pages/<Module>DetailPage.tsx  # InfoItem cards
└── pages/<Module>EditPage.tsx    # FormBuilder + defaultValues
```

## Exceptions

### empleados (Module 1)
- Multi-table create: POST `/api/empleados/multi-table` creates empleado + datos_fiscales + datos_banco + datos_emergencia + contrato
- Form needs sections for each sub-table
- `EmpleadoBajaDTO` for soft delete with reason
- Search endpoint `/search` with query `q`

### contratos (Module 2)
- `/search` endpoint with filters
- `/estadisticas` endpoint for dashboard stats

### asistencia (Module 3)
- `/empleado-periodo`, `/resumen-nomina`, `/resumen-diario`, `/estadisticas` endpoints
- Auto-determines tipo (campo vs admin) on create

## Registry Registration
Each module added to `moduleRegistry.ts` with:
- `menuGroup: 'rrhh'`
- `modulo: '<backend_module_key>'`
- `implemented: true`
- lazy imports for list, create, detail, edit

## Module Types (modules.ts)
All 10 module keys already in `ALL_MODULES` array.

## Build Verification
Each module builds independently. After each module: `npm run build` → 0 errors.

## Dependencies
- Module 1 (empleados) must be first — other modules reference empleado data
- `contratos` uses `checkModulo('EMPLEADOS')` — same license check
- `asistencia` uses `checkModulo('ASISTENCIA')`
- Others use their own modulo checks