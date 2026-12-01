# Design: Sectores & Empresas Fixes

## Contexto
- Módulo MASTER completo, pero faltan 3 ajustes en front/back
- BD ya tiene 5 tipos_sector: agricola, proceso, pecuario, forestal, acuicola (migración 084)
- Backend valida solo 2 (AGRICOLA, PROCESO) → **bug**
- Frontend importa EmpresasTab pero no existe → **bug**
- Catalogos ya tienen tipos_sector_permitidos (migración 085)

---

## Cambios Requeridos

### 1. Backend: Actualizar validación tipos_sector (master.schema.js)
**Archivo:** `mezclas/src/modules/master/dto/master.schema.js` línea 42
**Cambio:** `z.enum(['AGRICOLA', 'PROCESO'])` → `z.enum(['AGRICOLA', 'PROCESO', 'PECUARIO', 'FORESTAL', 'ACUICOLA'])`
**Impacto:** Permite MASTER asignar cualquiera de los 5 tipos a empresas

### 2. Frontend: Crear EmpresasTab component
**Archivo nuevo:** `frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx`
**Funcionalidad:**
- Listar empresas del corporativo (usa useEmpresasCorporativo)
- Crear nueva empresa (usa useCreateEmpresaMaster)
- Formulario: codigo_empresa, nombre_empresa, tipo_nomina (PRENOMINA/NOMINA_FISCAL), tipos_sector (multiselect 5 tipos), id_paquete (select opcional), datos_fiscales (opcional)
- Toggle módulos por empresa (usa useToggleModuloEmpresa)
- Cambiar tipo nómina (usa useCambiarTipoNominaEmpresa)
- Actualizar tipos_sector (usa useActualizarTiposSectorEmpresa)

### 3. Backend: Validación sectores requiere areas_produccion > 0
**Ubicación:** Middleware `checkModulo('AREAS_PRODUCCION')` ya existe en tipos_sector.routes.js línea 20
**Acción:** Verificar que empresa tenga `max_areas_produccion > 0` y al menos 1 área creada antes de permitir acceso a `/api/tipos-sector` y `/api/sectores`
**Opción A (estricta):** Bloquear acceso si 0 áreas producción → 403
**Opción B (advertencia):** Permitir pero log warning → 200 con header `X-Warning: No hay áreas de producción`

### 4. id_paquete en creación empresa
**Estado actual:** Opcional en backend (CorporativoMasterRepository.js línea 334-338)
**Comportamiento:** Si se envía → aplica paquete; si no → empresa sin módulos (config por empresa)
**Decisión:** Mantener opcional (coherente con "config por empresa, sin herencia corporativo")

---

## Criterios de Aceptación

1. MASTER puede asignar cualquiera de los 5 tipos_sector a una empresa
2. EmpresasTab renderiza sin error, permite CRUD empresas + módulos + tipos_sector
3. Acceso a sectores/tipos_sector bloqueado o advertido si empresa sin áreas producción
4. id_paquete opcional funciona: con paquete = módulos preconfigurados, sin paquete = vacío

---

## Archivos a Modificar/Crear

| Archivo | Acción |
|---------|--------|
| `mezclas/src/modules/master/dto/master.schema.js` | Update enum |
| `frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx` | Create new |
| `mezclas/src/middlewares/checkModulo.js` | Add areas_produccion validation |
| `mezclas/src/modules/tipos_sector/routes/tipos_sector.routes.js` | Verify middleware order |
| `mezclas/src/modules/sectores/routes/sectores.routes.js` | Verify middleware order |