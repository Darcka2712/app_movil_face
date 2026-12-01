# PLAN DE CORRECCIÓN CRÍTICA — Fase 13

## Resumen Ejecutivo

5 problemas críticos identificados en la auditoría. Cada corrección sigue SOLID, Clean Code y respeta la arquitectura existente.

---

## C1: Escalada de Privilegios — nivel_acceso vs id_rol

### Problema
`UsuarioService.validateForCreate()` valida jerarquía con `puedeAsignarNivel()`, pero **nunca cruza `nivel_acceso` del DTO contra el `nivel_acceso` real del rol** (`id_rol`).

**Ataque:**
```
POST /api/usuarios
{ nivel_acceso: 'empresa', id_rol: <MASTER_ROLE_ID> }
→ pasa puedeAsignarNivel (80 > 40)
→ id_rol nunca se valida contra nivel real
→ JWT obtiene nivel_acceso='master' desde el rol
→ ESCALADA EXITOSA
```

### Solución

**Archivo:** `src/modules/usuarios/services/UsuarioService.js`

```javascript
// AGREGAR método privado después de _getRolService() (línea 26)
async _validateRolNivelAcceso(idRol, nivelAcccesoEsperado) {
  if (!idRol) return;
  const rolService = await this._getRolService();
  const rol = await rolService.findById(idRol);
  if (!rol) throw new ValidationError('El rol especificado no existe');
  if (rol.nivel_acceso !== nivelAcccesoEsperado) {
    throw new ValidationError(
      `El nivel de acceso '${nivelAcccesoEsperado}' no coincide con el nivel del rol seleccionado ('${rol.nivel_acceso}')`
    );
  }
}

// MODIFICAR validateForCreate() (línea 31-39)
async validateForCreate(data, logContext = {}) {
  const userContext = logContext.userContext || null;
  if (!puedeAsignarNivel(userContext?.nivel_acceso, data.nivel_acceso)) {
    throw new ValidationError(`No tienes permisos para crear usuarios de nivel '${data.nivel_acceso}'`);
  }
  // NUEVO: Validar cruce
  await this._validateRolNivelAcceso(data.id_rol, data.nivel_acceso);
  return await this.createValidator.validateForCreate(data)
}

// MODIFICAR validateForUpdate() (línea 57-61)
// Agregar después de la validación de nivel_acceso:
if (data.id_rol && data.nivel_acceso) {
  await this._validateRolNivelAcceso(data.id_rol, data.nivel_acceso);
}
```

**Principio:** Single Responsibility — la validación de consistencia rol/nivel es una responsabilidad única.

---

## C2: BaseRepository Sin Filtro Tenant

### Problema
`findById()`, `update()`, `delete()` operan solo por PK. Usuario de Empresa A puede acceder a registros de Empresa B.

### Solución

#### Paso 1: `src/core/base/BaseRepository.js`

**findById() — Línea 160-181:**
```javascript
async findById(id, optionsOrContext = {}) {
  return await DbHelper.executeQuery(async () => {
    try {
      const { include = [], attributes, tenantFilter } = optionsOrContext;
      const pk = this.model?.primaryKeyAttribute || DEFAULT_PRIMARY_KEY;
      const where = { [pk]: id };
      if (tenantFilter) Object.assign(where, tenantFilter);
      const queryOptions = { where, include };
      if (attributes) queryOptions.attributes = attributes;
      const entity = await this.model.findOne(queryOptions);
      return entity ? entity.toJSON() : null;
    } catch (error) {
      if (error?.original?.sqlState === PG_TRIGGER_ERROR_CODE || error?.parent?.sqlState === PG_TRIGGER_ERROR_CODE) throw error;
      throw new DatabaseError(`Error al buscar ${this.entityName}: ${error.message}`);
    }
  });
}
```

**_doUpdate() — Línea 74-94:**
```javascript
async _doUpdate(id, data, transaction, tenantFilter = null) {
  const pk = this.model?.primaryKeyAttribute || DEFAULT_PRIMARY_KEY;
  const where = { [pk]: id };
  if (tenantFilter) Object.assign(where, tenantFilter);
  const existingEntity = await this.model.findOne({ where, transaction });
  if (!existingEntity) throw new NotFoundError(`${this.entityName} no encontrado con ID ${id}`);
  const [updatedRowsCount, updatedRows] = await this.model.update(data, {
    where, transaction, returning: true
  });
  if (updatedRowsCount === 0) {
    logger.debug(`[BaseRepository] Update de ${this.entityName} ID ${id}: 0 filas afectadas`);
    const fresh = await this.model.findByPk(id, { transaction });
    return fresh.toJSON();
  }
  return updatedRows[0].toJSON();
}
```

**update() — Línea 212-241:**
```javascript
async update(id, data, optionsOrTransaction = null) {
  let externalTransaction = null;
  let tenantFilter = null;
  if (optionsOrTransaction) {
    if (optionsOrTransaction.constructor?.name === 'Transaction' || optionsOrTransaction.commit) {
      externalTransaction = optionsOrTransaction;
    } else if (optionsOrTransaction.transaction) {
      externalTransaction = optionsOrTransaction.transaction;
    }
    if (optionsOrTransaction.tenantFilter) {
      tenantFilter = optionsOrTransaction.tenantFilter;
    }
  }
  if (externalTransaction) {
    try { return await this._doUpdate(id, data, externalTransaction, tenantFilter); }
    catch (error) {
      if (error instanceof NotFoundError) throw error;
      if (error?.original?.sqlState === PG_TRIGGER_ERROR_CODE || error?.parent?.sqlState === PG_TRIGGER_ERROR_CODE) throw error;
      throw new DatabaseError(`Error al actualizar ${this.entityName}: ${error.message}`);
    }
  }
  return await DbHelper.withTransaction(async (transaction) => {
    try { return await this._doUpdate(id, data, transaction, tenantFilter); }
    catch (error) {
      if (error instanceof NotFoundError) throw error;
      if (error?.original?.sqlState === PG_TRIGGER_ERROR_CODE || error?.parent?.sqlState === PG_TRIGGER_ERROR_CODE) throw error;
      throw new DatabaseError(`Error al actualizar ${this.entityName}: ${error.message}`);
    }
  });
}
```

**delete() — Línea 247-268:**
```javascript
async delete(id, tenantFilter = null) {
  return await DbHelper.withTransaction(async (transaction) => {
    const pk = this.model?.primaryKeyAttribute || DEFAULT_PRIMARY_KEY;
    const where = { [pk]: id };
    if (tenantFilter) Object.assign(where, tenantFilter);
    const existing = await this.model.findOne({ where, transaction });
    if (!existing) throw new NotFoundError(`${this.entityName} no encontrado`);
    const childChecks = this.constructor.CHILD_CHECKS;
    let childWarning = null;
    if (childChecks && childChecks.length > 0) {
      const { hasChildren, details } = await this.hasChildren(id, childChecks);
      if (hasChildren) childWarning = details;
    }
    await existing.update({ activo: 0 }, { transaction });
    return { deleted: true, id, softDelete: true, childWarning };
  });
}
```

#### Paso 2: `src/core/base/BaseService.js`

**Agregar método `_buildTenantFilter()`:**
```javascript
_buildTenantFilter(logContext) {
  const userContext = logContext?.userContext;
  if (!userContext) return null;
  const nivel = userContext.nivel_acceso;
  if (nivel === 'master' || nivel === 'sistema') return null;
  const filter = {};
  if (userContext.id_empresa != null && this.repository.model?.rawAttributes?.id_empresa) {
    filter.id_empresa = userContext.id_empresa;
  }
  return Object.keys(filter).length > 0 ? filter : null;
}
```

**Modificar findById() — Línea 95-116:**
```javascript
async findById(id, logContext = {}) {
  try {
    if (!id) throw new ValidationError('ID es requerido');
    const tenantFilter = this._buildTenantFilter(logContext);
    const entity = await this.repository.findById(id, { tenantFilter });
    if (!entity) throw new NotFoundError(`${this.entityName} no encontrado`);
    const transformedEntity = await this.transformForResponse(entity);
    return { success: true, data: transformedEntity };
  } catch (error) {
    this._handleError(error, 'obtener');
  }
}
```

**Modificar update() — Línea 121-153:**
```javascript
async update(id, data, logContext = {}) {
  try {
    if (!id) throw new ValidationError('ID es requerido');
    const tenantFilter = this._buildTenantFilter(logContext);
    const existingEntity = await this.repository.findById(id, { tenantFilter });
    if (!existingEntity) throw new NotFoundError(`${this.entityName} no encontrado`);
    await this.validateForUpdate(data, existingEntity, logContext);
    const transformedData = await this.transformForUpdate(data, existingEntity);
    const updatedEntity = await this.repository.update(id, transformedData, { tenantFilter });
    await this.afterUpdate(updatedEntity, existingEntity, logContext);
    return { success: true, message: `${this.entityName} actualizado correctamente`, data: updatedEntity };
  } catch (error) {
    this._handleError(error, 'actualizar');
  }
}
```

**Modificar delete() — Línea 158-185:**
```javascript
async delete(id, logContext = {}) {
  try {
    if (!id) throw new ValidationError('ID es requerido');
    const tenantFilter = this._buildTenantFilter(logContext);
    const entity = await this.repository.findById(id, { tenantFilter });
    if (!entity) throw new NotFoundError(`${this.entityName} no encontrado`);
    await this.validateForDelete(entity, logContext);
    await this.repository.delete(id, tenantFilter);
    await this.afterDelete(entity, logContext);
    return { success: true, message: `${this.entityName} eliminado correctamente` };
  } catch (error) {
    this._handleError(error, 'eliminar');
  }
}
```

**Principio:** Open/Closed — `tenantFilter` es opcional, no rompe servicios que no lo necesitan (MASTER, SISTEMA).

---

## C3: ABAC Scope — Consumir o Eliminar

### Problema
`dataScopeMiddleware` carga `req.scope` pero nunca se consume. Falsa seguridad.

### Solución: Consumir en BaseController

**Archivo:** `src/core/base/BaseController.js`

**Modificar createLogContext() — Línea 29-42:**
```javascript
createLogContext(req, operation, additionalData = {}) {
  const user = req.user;
  return {
    operation: `${operation} ${this.entityName}`,
    user: user?.nombre,
    userId: user?.id,
    userRole: user?.rol,
    empresa: user?.empresa,
    timestamp: new Date().toISOString(),
    correlationId: req.correlationId,
    userContext: user,
    scope: req.scope, // ← AGREGAR
    ...additionalData
  };
}
```

**Modificar BaseService._buildTenantFilter() para incluir ABAC:**
```javascript
_buildTenantFilter(logContext) {
  const userContext = logContext?.userContext;
  const scope = logContext?.scope;
  if (!userContext) return null;
  const nivel = userContext.nivel_acceso;
  if (nivel === 'master' || nivel === 'sistema') return null;
  const filter = {};
  // ABAC: si hay scope con empresas, usarlo
  if (scope?.empresas?.length > 0 && this.repository.model?.rawAttributes?.id_empresa) {
    const { Op } = require('sequelize');
    filter.id_empresa = { [Op.in]: scope.empresas };
  } else if (userContext.id_empresa != null && this.repository.model?.rawAttributes?.id_empresa) {
    filter.id_empresa = userContext.id_empresa;
  }
  return Object.keys(filter).length > 0 ? filter : null;
}
```

**Nota:** Requiere importar `Op` de sequelize en BaseService.js.

---

## C4: Triggers Obsoletos

### Problema
`sql/triggers.sql` referencia `id_rancho` (obsoleto). Migración 019 tiene la versión correcta.

### Solución

**Archivo:** `sql/triggers.sql`

Reemplazar líneas 48-107 (`fn_validar_asistencia`) y líneas 109-170 (`fn_validar_produccion`) con las versiones de la migración 019.

**fn_validar_asistencia (nueva versión):**
```sql
CREATE OR REPLACE FUNCTION fn_validar_asistencia() RETURNS TRIGGER AS $$
DECLARE v_es_campo SMALLINT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM empleados WHERE id_empleado = NEW.id_empleado AND activo = 1) THEN
    RAISE EXCEPTION 'El empleado especificado no existe o está inactivo';
  END IF;
  IF NEW.id_empresa != (SELECT id_empresa FROM empleados WHERE id_empleado = NEW.id_empleado) THEN
    RAISE EXCEPTION 'Empresa inconsistente con el empleado';
  END IF;
  SELECT es_campo INTO v_es_campo FROM categorias_empleados WHERE id_categoria = NEW.id_categoria;
  IF NEW.id_categoria != (SELECT id_categoria FROM empleados WHERE id_empleado = NEW.id_empleado) THEN
    RAISE EXCEPTION 'Categoria inconsistente con el empleado';
  END IF;
  IF v_es_campo = 1 THEN
    IF NEW.id_area_produccion IS NULL THEN
      RAISE EXCEPTION 'Empleado de campo requiere area de produccion';
    END IF;
    IF NEW.id_area IS NOT NULL THEN
      RAISE EXCEPTION 'Empleado de campo no debe tener area asignada';
    END IF;
  ELSE
    IF NEW.id_area IS NULL THEN
      RAISE EXCEPTION 'Empleado administrativo requiere area';
    END IF;
    IF NEW.id_area_produccion IS NOT NULL THEN
      RAISE EXCEPTION 'Empleado administrativo no debe tener area de produccion asignada';
    END IF;
  END IF;
  IF NEW.hora_entrada IS NOT NULL AND NEW.hora_salida IS NOT NULL THEN
    IF NEW.hora_salida < NEW.hora_entrada THEN
      RAISE EXCEPTION 'La hora de salida no puede ser anterior a la hora de entrada';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

**fn_validar_produccion (nueva versión):**
```sql
CREATE OR REPLACE FUNCTION fn_validar_produccion() RETURNS TRIGGER AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM asistencia WHERE id_asistencia = NEW.id_asistencia) THEN
    RAISE EXCEPTION 'Asistencia no encontrada';
  END IF;
  IF NEW.id_empleado != (SELECT id_empleado FROM asistencia WHERE id_asistencia = NEW.id_asistencia) THEN
    RAISE EXCEPTION 'Empleado no coincide con asistencia';
  END IF;
  IF NEW.id_area_produccion != (SELECT id_area_produccion FROM asistencia WHERE id_asistencia = NEW.id_asistencia) THEN
    RAISE EXCEPTION 'El area de produccion de la produccion debe coincidir con el de la asistencia';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cultivos WHERE id_cultivo = NEW.id_cultivo AND activo = 1) THEN
    RAISE EXCEPTION 'Cultivo no encontrado o inactivo';
  END IF;
  IF NEW.id_area_produccion IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM cultivos c JOIN sectores s ON c.id_sector = s.id_sector
      WHERE c.id_cultivo = NEW.id_cultivo AND s.id_area_produccion = NEW.id_area_produccion
    ) THEN
      RAISE EXCEPTION 'El cultivo no pertenece al area de produccion especificada';
    END IF;
  END IF;
  IF NEW.cantidad <= 0 THEN RAISE EXCEPTION 'Cantidad debe ser mayor a cero'; END IF;
  IF NEW.precio_unitario < 0 THEN RAISE EXCEPTION 'Precio unitario no puede ser negativo'; END IF;
  NEW.total := NEW.cantidad * NEW.precio_unitario;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

---

## C5: ENUM metodo_registro Falta 'dispositivo'

### Problema
`DeviceAsistenciaService.js:52` usa `metodo_registro: 'dispositivo'` pero el ENUM no lo incluye.

### Solución

#### Paso 1: Schema

**Archivo:** `src/schema/asistencia.js` — Línea 88-92
```javascript
// CAMBIAR
metodo_registro: {
  type: DataTypes.ENUM('manual', 'tarjeta', 'qr', 'biometrico', 'dispositivo'),
  defaultValue: 'manual',
  comment: 'Método de registro de asistencia'
}
```

#### Paso 2: Migración

**Archivo:** `sql/migrations/020-add-dispositivo-to-metodo-registro.sql`
```sql
BEGIN;

ALTER TYPE metodo_registro_enum ADD VALUE IF NOT EXISTS 'dispositivo';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumtypid = 'metodo_registro_enum'::regtype
      AND enumlabel = 'dispositivo'
  ) THEN
    RAISE EXCEPTION 'Valor dispositivo no agregado al ENUM';
  END IF;
  RAISE NOTICE 'ENUM metodo_registro actualizado correctamente';
END $$;

COMMIT;
```

**Nota:** PostgreSQL 17 soporta `ADD VALUE IF NOT EXISTS`.

---

## Orden de Ejecución

| # | Corrección | Archivos | Dependencias |
|---|-----------|----------|--------------|
| 1 | C5: ENUM + migración | `asistencia.js`, migración 020 | Ninguna |
| 2 | C4: Triggers | `sql/triggers.sql` | Ninguna |
| 3 | C1: Validación rol/nivel | `UsuarioService.js` | Ninguna |
| 4 | C2: BaseRepository tenant | `BaseRepository.js` | Ninguna |
| 5 | C2: BaseService tenant | `BaseService.js` | Paso 4 |
| 6 | C3: ABAC scope | `BaseController.js`, `BaseService.js` | Paso 5 |

**Total estimado:** 6 archivos modificados + 1 migración nueva.

---

## Testing

| Corrección | Test Requerido |
|-----------|----------------|
| C1 | Crear usuario con nivel_acceso='empresa' + id_rol=MASTER → debe fallar |
| C2 | Usuario Empresa A intenta GET /api/empleados/{id_empresa_B} → 404 |
| C2 | Usuario MASTER accede a cualquier tenant → 200 |
| C3 | Usuario con 2 empresas asignadas ve datos de ambas |
| C5 | Device registra asistencia → metodo_registro='dispositivo' |

---

## Rollback

- **C1, C2, C3:** Revertir cambios en JS (no hay cambios en BD)
- **C4:** Solo documentación, sin impacto runtime
- **C5:** Revertir migración requiere recrear ENUM (complejo) — evaluar antes de ejecutar
