# Plan de Cambio: Tipos de Sector Globales + Rutas Seguras

## Objetivo
Cambiar de tipos de sector por empresa a tipos globales, y modificar las rutas para que solo master pueda crear/editar/eliminar tipos, mientras el endpoint `/select` permanece abierto para consulta por cualquier usuario corporativo.

## Cambios en Backend

### 1. ModuleConfigService.js
- Modificar `_getTiposSector()` para traer todos los tipos activos de `modulos_sistema` table
- Quitar validación de `empresa.tipos_sector`

### 2. SectorService.js
- En `_validateTipoSector()`: quitar parámetro `id_empresa`, solo validar que tipo exista y esté activo
- Quitar chequeos de empresa en `create()` y `update()`

### 3. Rutas tipos_sector.routes.js - CAMBIO PRINCIPAL

**Antes:**
- Todas las rutas tienen `requireAccessLevel(NIVEL_ACCESO.EMPRESA)`
- `permissionMiddleware('tipos_sector', 'READ'/'CREATE'/'UPDATE'/'DELETE')` en todas
- Alguna validación de empresa context

**Después:**
- `/select` → SIN permissionMiddleware, abierta para consulta global
- Todas las demás rutas → `router.use(requireAccessLevel(NIVEL_ACCESO.MASTER))` al inicio
- Sin `permissionMiddleware` de tipos_sector (el requireAccessLevel(Master) ya basta)

**Rutas afectadas:**
| Ruta | Cambio |
|------|--------|
| GET `/select` | SIN cambios (sigue abierta) |
| GET `/` (listado) | Quitar permissionMiddleware, ahora protegido por MASTER |
| GET `/:id` (por id) | Quitar permissionMiddleware, ahora protegido por MASTER |
| GET `/globales` | Quitar permissionMiddleware, ahora protegido por MASTER |
| POST (crear) | Quitar permissionMiddleware, ahora protegido por MASTER |
| PUT `/:id` (actualizar) | Quitar permissionMiddleware, ahora protegido por MASTER |
| DELETE `/:id` (eliminar) | Quitar permissionMiddleware, ahora protegido por MASTER |

**Nueva estructura de middleware:**
```javascript
router.use(authenticate)
router.use(loadTenantContext)
router.use(generalRateLimit)
// SIN: router.use(requireAccessLevel(NIVEL_ACCESO.EMPRESA))
// SIN router.use(checkModulo('AREAS_PRODUCCION')) -- opcional
// NUEVO: router.use(requireAccessLevel(NIVEL_ACCESO.MASTER))

// SELECT - abierta
router.get('/select', readRateLimit, asyncHandler(controller.getByEmpresa.bind(controller)))

// MASTER - todas las siguientes exigen MASTER
router.post('/', ...controller.create...)
router.put('/:id', ...controller.update...)
router.delete('/:id', ...controller.delete...)
// Rutas GET master también
router.get('/', ...controller.getAll...)
router.get('/:id', ...controller.getById...)
router.get('/globales', ...controller.getGlobales...)
```

### 4. Frontend - useTiposSector.ts
- Cambiar `useTiposSectorEmpresa(idEmpresa, true)` por `useTiposSector()`
- El select traerá todos los tipos sin filtro de empresa

### 5. Base de Datos (Opcional pero recomendado)
```sql
ALTER TABLE empresas DROP COLUMN tipos_sector;
-- Opcional: la columna ya no es necesaria si tipos son globales
```

## Paso 3: Ejecutar Cambios

### Ejecutar en BD (master):
```sql
-- Si quieres quitar la columna de empresas:
ALTER TABLE empresas DROP COLUMN tipos_sector;

-- Opcional: verificar tipos activos
SELECT * FROM modulos_sistema WHERE codigo IN ('AGRICOLA','PROCESO','PECUARIO','FORESTAL','ACUICOLA') AND activo = 1;
```

### 2. Ejecutar migración en la aplicación:
```bash
# Si tienes scripts de migración o seeders
# O reiniciar el servidor para cargar nuevos tipos

# Probar endpoint:
curl -s http://localhost:5173/api/v1/tipos-sector/select
# Debería retornar 200 con todos los tipos (antes requería id_empresa)

curl -s http://localhost:5173/api/v1/tipos-sector - POST (sin master) → 403
curl -s http://localhost:5173/api/v1/tipos-sector - POST (con master token) → 201
```

### 3. Probar el flujo
1. Usuario corporativo: `/select` funciona ✅
2. Usuario corporativo → POST/PUT/DELETE → 403 ✅  
3. Usuario MASTER → todas las operaciones ✅

## Paso 4: Resultado Final

| Escenario | Resultado |
|-----------|-----------|
| Usuario corporativo: GET `/select` | ✅ Lista todos los tipos de sector globales |
| Usuario corporativo: POST/PUT/DELETE | ✅ 403 Forbidden (solo master) |
| Usuario MASTER: todas las rutas | ✅ Funcionan normalmente |
| Empresas | Pueden ver y usar tipos, pero solo master puede crearlos/editarlos |

## Recomendación Final

**Cambiar a tipos globales + rutas master-only** es la mejor opción si:
- Tienes múltiples empresas con estructura similar (como tus 2 empresas con PRENOMINA)
- Quieres reducir carga de master (no configurar por empresa)
- Quieres dar libertad a empresas para usar los tipos que necesiten
- Quieres simplificar el código (menos validaciones `empresaId`)

**Mantener por empresa** si:
- Cada empresa tiene tipos únicos o restricciones diferentes
- Tienes cumplimiento regulatorio por empresa
- Master quiere control total sobre qué usa cada empresa

---

*Plan listo para ejecutar. ¿Desea proceder con la modificación de routes y el cambio a tipos globales?*