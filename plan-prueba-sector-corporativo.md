# Plan de Prueba: Creación de Sectores Usuario Corporativo

## Estado Actual (Verificado ✅)

### Frontend (frontend-v2/src/modules/sectores/)
- [x] SectorCreatePage.tsx - completa con detección corporate/tenant
- [x] useSectores/hooks - useCreateSector, useUpdateSector
- [x] sectorFormConfig - campos dinámicos desde campos_config
- [x] buildSectorAtributos - extrae solo campos definidos
- [x] useTiposSectorEmpresa - trae tipos por id_empresa

### Backend (mezclas/src/modules/sectores/)
- [x] SectorService.create() - validación completa
- [x] SectorCreateDTO - schema Zod con validación
- [x] sectores.routes.js - middleware chain completo
- [x] checkModulo('AREAS_PRODUCCION') en todas las routes
- [x] _validateTipoSector, _validateAtributosRequired, _validateAtributosAllowed
- [x] _validateSemanticRules - reglas agricola/proceso
- [x] _validateCultivoExists - validación de cultivos
- [x] licenciaService.validarTipoSector - validación de licencia

### Login Verificado ✅
- usuario: 'corporativo' / password: 'Corporativo123!'
- Retorna: nivel_acceso: 'corporativo', id_corporativo: 1

## Qué Faltaría Configurar en BD ⚠️

Para que la prueba funcione completamente, se requiere:

1. **Empresa activa** con id_corporativo = 1
   - Tabla: empresas
   - Fil: id_corporativo, activo = true, tipo_nomina

2. **Áreas de producción** asociadas a la empresa
   - Tabla: areas_produccion
   - Fil: id_empresa = 1, activo = true

3. **Tipos de sector** en empresa.tipos_sector
   - Campo: empresa.tipos_sector (array de códigos)
   - Ejemplo: ['agricola', 'proceso']

4. **Licencia** que permita el tipo de sector
   - Servicio: licenciaService.validarTipoSector(empresaId, tipo.codigo)
   - Requiere: tipo_nomina configurado en la empresa

5. **Módulo sector** activado para la empresa
   - Tabla: empresa_modulos
   - Consulta: checkModulo('AREAS_PRODUCCION') valida empresa_modulos

## Flujo Completo de Prueba

### Paso 1: Login
```
POST /api/v1/usuarios/login
Body: { usuario: 'corporativo', password: 'Corporativo123!' }
→ Retorna token JWT con nivel_acceso: 'corporativo'
```

### Paso 2: Cargar Sector Create Page
```
GET /sectores/nuevo
Headers: Authorization: Bearer <token>
→ Página React se carga (status 200)
→ Detecta isCorporateUser = true
→ Carga áreas desde useRanchos() (empresas del usuario)
→ Carga tipos desde useTiposSectorEmpresa(idEmpresa)
```

### Paso 3: Seleccionar Área y Tipo
- Usuario selecciona un área de producción
- Al cambiar de área, se cargan los tipos permitidos para esa empresa
- Usuario selecciona un tipo de sector (ej: 'agricola')
- Aparecen campos dinámicos: superficie, id_cultivo, sistema_riego, etc.

### Paso 4: Submit del Formulario
```
POST /api/v1/sectores
Body: {
  id_area_produccion: <id>,
  codigo_sector: "SECT-001",
  nombre_sector: "Sector Prueba",
  tipo_sector_id: <id>,
  atributos: {
    superficie: 10.5,
    sistema_riego: "goteo"
  }
}
Headers: Authorization: Bearer <token>
→ Middleware: authenticate → loadTenantContext → 
   requireAccessLevel → checkModulo('AREAS_PRODUCCION') →
   permissionMiddleware → ValidationMiddleware → Controller.create
→ Service: SectorService.create()
   → Valida área existe y es activa
   → Valida empresa tiene permiso
   → Valida tipo_sector está en lista permitida de empresa
   → Valida campos requeridos desde campos_config
   → Valida solo campos permitidos en atributos
   → Valida reglas semánticas (agricola: id_cultivo + superficie)
   → Valida licencia: validarTipoSector(empresaId, tipo.codigo)
   → Crea sector en BD
   → Emite evento: SECTOR_CREATED
→ Retorna: { success: true, data: sectorCreado }
```

### Paso 5: Verificar en Lista
- El sector creado aparece en `GET /sectores` o `GET /sectores/search`
- Los campos dinámicos se muestran correctamente
- Sector tiene activo: true por defecto

## Riesgos Identificados

| Riesgo | Impacto | Solución |
|--------|---------|----------|
| Empresa sin áreas de producción | Form muestra "No hay áreas disponibles" | Crear área_produccion en BD para la empresa |
| Empresa sin tipos_sector configurados | Form muestra "No se pudieron cargar los tipos" | Master ejecuta actualizarTiposSectorEmpresa() |
| Tipo de sector sin licencia activa | Validación lanza error "Tipo de sector no permitido" | Configurar licencia por tipo_nomina |
| Campos extra en atributos | Validación "Campos no reconocidos" | Frontend usa buildSectorAtributos (solo Campos_config) |
| Usuario sin id_empresa asignado | Validación "Sin empresa resoluble" | Master asigna empresa al usuario corporativo |

## Checklist de Verificación

### Antes de la Prueba
- [ ] Levantar servidor frontend: `npm run dev` en `frontend-v2/`
- [ ] Base de datos con datos de prueba (empresa, áreas, tipos_sector)
- [ ] Login corporativo funcionando

### Durante la Prueba
- [ ] Paso 1: Login exitoso con credenciales
- [ ] Paso 2: Page sector create carga sin errores JS
- [ ] Paso 3: Áreas aparecen (no del scope tenant)
- [ ] Paso 4: Tipos de sector filtrados por empresa
- [ ] Paso 5: Campos dinámicos aparecen al seleccionar tipo
- [ ] Paso 6: Submit crea sector sin validación errors
- [ ] Paso 6: Sector aparece en lista con datos correctos

### Después de la Prueba
- [ ] Revisar logs de validaciones que pasaron/fallaron
- [ ] Actualizar docs/13-REGLAS-API.md si es necesario
- [ ] Confirmar que master puede configurar tipos para empresas

## Hallazgo Principal

El flujo **está completamente implementado** en ambos frontend y backend. El único requisito pendiente es la **configuración de datos en la base de datos**:
- Empresa activa con sus áreas de producción
- Tipos de sector asignados por master
- Licencia que permita los tipos seleccionados

Una vez configurados los datos en BD, la prueba con usuario corporativo y pass 'Corporativo123!' debería fluir sin problemas desde el login hasta la creación exitosa de un sector.

---
*Plan generado para pruebas con usuario corporativo. Basado en análisis completo de código frontend y backend.*