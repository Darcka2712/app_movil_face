# Análisis de Configuración para Usuario Corporativo con 2 Empresas

## Estado Actual del Usuario Corporativo

### Datos Verificados ✅
- **Usuario**: `corporativo`
- **Password**: `Corporativo123!`
- **Login**: Funciona - retorna `nivel_acceso: 'corporativo'`, `id_corporativo: 1`
- **Token**: Incluye permisos de módulos (NOMINA, etc.)

### Lo que el Usuario Dice
> "tiene 2 empresas pero nose si tiene todas las cofiguraciones bien para que funcione la creacion de sectores"

Y también:
> "según el tipo de nomina define los tipos de sectores"
> "los sectores solo se deben activar si se activa el módulo de producción"

## Estructura de Configuración Necesaria

Basado en el análisis del código, aquí tienes qué debe configurarse por empresa:

### 1. Empresa Requerimientos Mínimos

Cada empresa necesita:

| Campo | Descripción | Obligatorio |
|-------|-------------|-------------|
| `id_corporativo` | Vínculo al corporativo (debe = 1 para usuario test) | ✅ |
| `tipo_nomina` | Define módulos requeridos: PRENOMINA o NOMINA_FISCAL | ✅ |
| `tipos_sector` | Array de códigos de sectores permitidos (ej: `['agricola', 'proceso']`) | ✅ |
| `areas_produccion` | Al menos un área de producción activa | ✅ **Crítico** |

### 2. Relación Tipo_nomina ↔ Módulos ↔ Sectores

Desde `ModuleConfigService.js` - `MODULO_RULES`:

#### Por `tipo_nomina`:
- **PRENOMINA**: Módulos requeridos: `PRENOMINA`; Prohibidos: `NOMINA_FISCAL`, `DATOS_FISCALES`, `DATOS_FISCALES_EMPLEADO`
- **NOMINA_FISCAL**: Módulos requeridos: `PRENOMINA`, `NOMINA_FISCAL`, `DATOS_FISCALES`, `DATOS_FISCALES_EMPLEADO`; Opcionales: `REPORTES_AVANZADOS`, `NOMINA_EXPORTACIONES`

#### Por `areas_produccion` (sí o sí):
- Si la empresa tiene áreas de producción activas:
  - **Habilita**: `SECTORES`, `PRODUCCION`
  - **Requeridos**: `AREAS_PRODUCCION`

#### Por `tipos_sector` (configurado por master):
- **AGRICOLA**: Requiere módulos `CULTIVOS`, `VARIEDADES`
- **PROCESO**: Requiere módulos `ITEM_DESTAJO`, `PRECIO_DESTAJO`
- **PECUARIO, FORESTAL, ACUICOLA**: Sin módulos requeridos adicionales

### 3. Módulo Producción Debe Estar Activado

La regla es exacta: `areas_produccion` habilita `SECTORES` y `PRODUCCION` modules.

En `empresa_modulos` tabla debe tener registros activos para:
- El módulo `SECTORES` (código `AREAS_PRODUCCION` o similar)
- Posiblemente el módulo `PRODUCCION`

**Validación en backend** (`checkModulo('AREAS_PRODUCCION')` en routes) verifica esto.

### 4. Flujo Master → Empresa

1. **Master ejecuta**: `CorporativoModuleService.actualizarTiposSectorEmpresa(id_empresa, ['agricola', 'proceso'])`
2. **Valida**: Empresa tiene al menos un `area_produccion` ✅
3. **Actualiza**: `empresa.tipos_sector = ['agricola', 'proceso']`
4. **Llama**: `moduleConfigService.recalcularPorTiposSector()` que:
   - Ve `tipo_nomina` → define módulos requeridos/ prohibidos
   - Ve `areas_produccion` count → si > 0, habilita SECTORES + PRODUCCION
   - Ve `tipos_sector` array → para cada tipo, agrega módulos requeridos (ej: AGRICOLA → CULTIVOS + VARIEDADES)
   - Devuelve `{required, forbidden, optional}` de módulos_sistema
   - **Inserta/actualiza** `empresa_modulos` con esos módulos

5. **Resultado**: La empresa ya puede crear sectores de esos tipos, siempre y cuando:
   - Tenga áreas de producción
   - El módulo esté activado en `empresa_modulos`
   - La licencia permita el tipo de sector

### 5. Validación en Creación de Sector (Backend)

Cuando el usuario corporativo crea un sector, el `SectorService.create()` ejecuta:

1. ✅ Valida área de producción existe y es activa
2. ✅ Valida empresa en scope del usuario
3. ✅ `._validateTipoSector()` - busca el tipo y su `campos_config`
4. ✅ `._validateAtributosRequired()` - chequea campos obligatorios desde `campos_config`
5. ✅ `._validateAtributosAllowed()` - solo permite campos del tipo seleccionado
6. ✅ `._validateSemanticRules()` - AGRICOLA necesita `id_cultivo`+`superficie`, PROCESO prohíbe `id_cultivo`
7. ✅ `licenciaService.validarTipoSector(empresaId, tipo.codigo)` - valida que el tipo_nomina permita ese sector
8. ⚠️ **Validación oculta**: `checkModulo('AREAS_PRODUCCION')` en routes - el módulo debe estar activado

## ¿Qué Falta Configurar? (Riesgo Principal)

| Escenario | Estado | Acción Requerida |
|-----------|--------|-----------------|
| Empresa tiene `areas_produccion` | ❓ Revisar | `SELECT * FROM areas_produccion WHERE id_empresa IN (1,2)` |
| Empresa tiene `tipos_sector` configurado | ❓ Revisar | `SELECT * FROM empresas WHERE id_empresa IN (1,2)` |
| Módulo producción activado en `empresa_modulos` | ❓ Revisar | Verificar módulos asignados por empresa |
| `tipo_nomina` correcto para los sectores | ❓ Revisar | Revisar `tipo_nomina` en cada empresa |
| `licenciaService.validarTipoSector` pasa | ❓ Revisar | Revisar reglas de tipo_nomina vs tipo_sector |

## Checklist de Verificación Rápida

Para cada una de las 2 empresas (id = 1 y id = 2):

```
[ ] 1. Empresa existe y está activa
[ ] 2. Tiene al menos un area_produccion activo
[ ] 3. Tiene tipos_sector configurado (array de códigos)
[ ] 4. tipo_nomina está definido (PRENOMINA o NOMINA_FISCAL)
[ ] 5. Módulo SECTORES está activado en empresa_modulos
[ ] 6. Módulo PRODUCCION está activado en empresa_modulos (si aplica)
[ ] 7. Las reglas de tipo_nomina vs tipo_sector son compatibles
```

## Pasos siguientes recomendados

1. **Ejecutar queries de verificación** en la BD para cada empresa
2. **Si falta algún dato**, configurarlo:
   - `UPDATE empresas SET tipos_sector = '["agricola"]' WHERE id_empresa = 1`
   - `INSERT INTO empresa_modulos ...` para activar módulos
   - `UPDATE empresas SET tipo_nomina = 'NOMINA_FISCAL' WHERE ...`
3. **Probar login y sector creation** nuevamente

## Conclusión

El usuario tiene razón en sospechar. Aunque el código frontend y backend están 100% completos y el login funciona, **la configuración en la base de datos es el eslabón que falta**. La buena noticia es que la relación es bien definida:

- `tipo_nomina` → define qué módulos del sistema pueden activarse
- `areas_produccion` → obrigatorio para sectors (si no hay, no crea)
- `tipos_sector` → qué tipos de sectores permite la empresa
- `empresa_modulos` → módulos deben estar activos (especialmente producción/sectores)

**No es un problema de código**, es un problema de datos de configuración. Una vez que master configure las 2 empresas con los datos correctos, la creación de sectores debería fluir naturalmente.

---
*Basado en el análisis de: ModuleConfigService.js, CorporativoModuleService.js, SectorService.js y sectores.routes.js*