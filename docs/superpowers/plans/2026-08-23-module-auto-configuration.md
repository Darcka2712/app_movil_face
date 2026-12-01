# Module Auto-Configuration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement automatic module configuration based on empresa's tipo_nomina, areas_produccion, and tipos_sector. When these configurations change, the system automatically enables/disables required modules in empresa_modulos.

**Architecture:** New central `ModuleConfigService` calculates required/forbidden/optional modules based on empresa state, applies changes atomically via transactions. Integrates with existing services (CorporativoMasterService, AreaProduccionController) and middleware (checkModulo). Frontend EmpresasTab shows auto/manual indicators and loading states.

**Tech Stack:** Node.js ESM + Express + PostgreSQL 17 + Sequelize 6 + Zod validation + React 19 + TypeScript + TanStack Query + Tailwind CSS 4

## Global Constraints

- **Validation:** Only Zod schemas in dto/ directories — never Joi, never custom BaseValidator
- **Auth:** JWT via `jose` (never `jsonwebtoken`) + bcrypt
- **Multi-tenant:** ABAC scope + `id_empresa` filter in all queries
- **Soft delete:** Use `activo = false` (or `0`), never DELETE
- **Backend:** ALWAYS use `envs` from `src/config/env.mjs` — never `process.env` directly
- **Backend:** ALWAYS throw `CustomError` — never `new Error()`
- **Backend:** NEVER import repositories in controllers — inject service via DI
- **Corporativo:** Tenant config only — NO fiscal fields. Fiscal data lives in `datos_fiscales` (per-empresa)
- **Database:** PostgreSQL 17, `agroface` database, `localhost:5432`
- **Testing:** Jest 29, run with `npm test` in mezclas directory

---

### Task 1: Create SQL Migration for Missing Modules

**Files:**
- Create: `mezclas/sql/migrations/090-add-missing-modules-modulos_sistema.sql`

**Interfaces:**
- Produces: 6 new rows in `modulos_sistema` table + `origen` column in `empresa_modulos`

- [ ] **Step 1: Write migration file**

```sql
-- 090-add-missing-modules-modulos_sistema.sql
-- Registra módulos faltantes en modulos_sistema para auto-configuración

-- Módulos para tipo_sector AGRICOLA
INSERT INTO modulos_sistema (codigo, nombre, descripcion, categoria, activo) VALUES
('CULTIVOS', 'Gestión de Cultivos', 'Altas, bajas y seguimiento de cultivos por sector', 'OPERACION', 1),
('VARIEDADES', 'Gestión de Variedades', 'Catálogo de variedades por cultivo', 'OPERACION', 1)
ON CONFLICT (codigo) DO NOTHING;

-- Módulos para tipo_sector PROCESO
INSERT INTO modulos_sistema (codigo, nombre, descripcion, categoria, activo) VALUES
('ITEM_DESTAJO', 'Items de Destajo', 'Configuración de items para pago por destajo', 'OPERACION', 1),
('PRECIO_DESTAJO', 'Precios de Destajo', 'Precios vigentes por item de destajo', 'OPERACION', 1)
ON CONFLICT (codigo) DO NOTHING;

-- Módulos opcionales para NOMINA_FISCAL
INSERT INTO modulos_sistema (codigo, nombre, descripcion, categoria, activo) VALUES
('REPORTES_AVANZADOS', 'Reportes Configurables', 'Reportes personalizables por el usuario', 'REPORTES', 1),
('NOMINA_EXPORTACIONES', 'Exportaciones Nómina', 'Generación de archivos CFDI y timbrado', 'NOMINA', 1)
ON CONFLICT (codigo) DO NOTHING;

-- Tracking auto vs manual en empresa_modulos
ALTER TABLE empresa_modulos ADD COLUMN IF NOT EXISTS origen VARCHAR(20) DEFAULT 'manual';
CREATE INDEX IF NOT EXISTS idx_empresa_modulos_origen ON empresa_modulos(origen);
```

- [ ] **Step 2: Run migration**

```bash
cd mezclas && node -e "
const { connectDB, getSequelize } = require('./src/db/DatabaseConnection.mjs');
const fs = require('fs');
const path = require('path');
const sql = fs.readFileSync('./sql/migrations/090-add-missing-modules-modulos_sistema.sql', 'utf8');
await connectDB();
const sequelize = getSequelize();
await sequelize.query(sql);
console.log('Migration applied');
process.exit(0);
"
```

- [ ] **Step 3: Verify modules exist**

```bash
cd mezclas && node -e "
const { connectDB, getSequelize } = require('./src/db/DatabaseConnection.mjs');
const { QueryTypes } = require('sequelize');
await connectDB();
const sequelize = getSequelize();
const mods = await sequelize.query(\"SELECT codigo FROM modulos_sistema WHERE codigo IN ('CULTIVOS','VARIEDADES','ITEM_DESTAJO','PRECIO_DESTAJO','REPORTES_AVANZADOS','NOMINA_EXPORTACIONES')\", { type: QueryTypes.SELECT });
console.log('Modules found:', mods.map(m => m.codigo));
process.exit(0);
"
```
Expected: All 6 modules listed

- [ ] **Step 4: Commit**

```bash
git add mezclas/sql/migrations/090-add-missing-modules-modulos_sistema.sql
git commit -m "feat: add missing modules for auto-config (CULTIVOS, VARIEDADES, ITEM_DESTAJO, PRECIO_DESTAJO, REPORTES_AVANZADOS, NOMINA_EXPORTACIONES)"
```

---

### Task 2: Create ModuleConfigService

**Files:**
- Create: `mezclas/src/modules/licencia/services/ModuleConfigService.js`

**Interfaces:**
- Produces: `ModuleConfigService` class with methods:
  - `calcularModulosRequeridos(empresa)` → `{ required: string[], forbidden: string[], optional: string[] }`
  - `aplicarConfiguracionModulos(empresaId, { required, forbidden, optional }, masterId, transaction)` → `{ success: boolean }`
  - `recalcularModulosEmpresa(empresaId, masterId)` → `{ success: boolean, applied: string[], removed: string[] }`
  - `recalcularPorTipoNomina(empresaId, tipoNomina, masterId)` → `{ success: boolean }`
  - `recalcularPorTiposSector(empresaId, tiposSector, masterId)` → `{ success: boolean }`
  - `recalcularPorAreasProduccion(empresaId, masterId)` → `{ success: boolean }`

**Dependencies:**
- Uses: `sequelize` (getSequelize), `QueryTypes`, `Empresa`, `AreaProduccion`, `Area`, `ModuloSistema`
- Uses: `ValidationError`, `ForbiddenError`, `NotFoundError`, `DatabaseError` from `CustomError`

- [ ] **Step 1: Write failing test**

```bash
cat > mezclas/src/modules/licencia/test/ModuleConfigService.test.js << 'EOF'
import { ModuleConfigService } from '../services/ModuleConfigService.js'
import { ValidationError, ForbiddenError, NotFoundError, DatabaseError } from '../../../core/errors/CustomError.js'

describe('ModuleConfigService', () => {
  let service, mockSequelize, mockEmpresa, mockTransaction

  beforeEach(() => {
    mockTransaction = { commit: jest.fn(), rollback: jest.fn() }
    mockSequelize = {
      query: jest.fn(),
      transaction: jest.fn().mockResolvedValue(mockTransaction)
    }
    mockEmpresa = {
      id_empresa: 1,
      tipo_nomina: 'PRENOMINA',
      tipos_sector: ['AGRICOLA'],
      id_corporativo: 1
    }
    service = new ModuleConfigService({ 
      sequelize: mockSequelize,
      Empresa: { findByPk: jest.fn().mockResolvedValue(mockEmpresa) },
      AreaProduccion: { count: jest.fn() },
      Area: { count: jest.fn() }
    })
  })

  describe('calcularModulosRequeridos', () => {
    it('should require PRENOMINA for PRENOMINA tipo_nomina', async () => {
      const empresa = { ...mockEmpresa, tipo_nomina: 'PRENOMINA', tipos_sector: ['AGRICOLA'] }
      const result = await service.calcularModulosRequeridos(empresa)
      expect(result.required).toContain('PRENOMINA')
      expect(result.forbidden).toContain('NOMINA_FISCAL')
    })

    it('should require PRENOMINA and NOMINA_FISCAL for NOMINA_FISCAL tipo_nomina', async () => {
      const empresa = { ...mockEmpresa, tipo_nomina: 'NOMINA_FISCAL', tipos_sector: [] }
      const result = await service.calcularModulosRequeridos(empresa)
      expect(result.required).toContain('PRENOMINA')
      expect(result.required).toContain('NOMINA_FISCAL')
      expect(result.forbidden).not.toContain('NOMINA_FISCAL')
    })

    it('should require CULTIVOS and VARIEDADES for AGRICOLA tipo_sector', async () => {
      const empresa = { ...mockEmpresa, tipo_nomina: 'PRENOMINA', tipos_sector: ['AGRICOLA'] }
      const result = await service.calcularModulosRequeridos(empresa)
      expect(result.required).toContain('CULTIVOS')
      expect(result.required).toContain('VARIEDADES')
    })

    it('should require ITEM_DESTAJO and PRECIO_DESTAJO for PROCESO tipo_sector', async () => {
      const empresa = { ...mockEmpresa, tipo_nomina: 'PRENOMINA', tipos_sector: ['PROCESO'] }
      const result = await service.calcularModulosRequeridos(empresa)
      expect(result.required).toContain('ITEM_DESTAJO')
      expect(result.required).toContain('PRECIO_DESTAJO')
    })

    it('should require AREAS_PRODUCCION when areas_produccion > 0', async () => {
      const empresa = { ...mockEmpresa, tipo_nomina: 'PRENOMINA', tipos_sector: [] }
      mockSequelize.query.mockResolvedValueOnce([{ count: '3' }]) // areas_produccion count
      const result = await service.calcularModulosRequeridos(empresa)
      expect(result.required).toContain('AREAS_PRODUCCION')
    })

    it('should not require AREAS_PRODUCCION when areas_produccion = 0', async () => {
      const empresa = { ...mockEmpresa, tipo_nomina: 'PRENOMINA', tipos_sector: [] }
      mockSequelize.query.mockResolvedValueOnce([{ count: '0' }])
      const result = await service.calcularModulosRequeridos(empresa)
      expect(result.required).not.toContain('AREAS_PRODUCCION')
    })

    it('should resolve conflict: required wins over forbidden', async () => {
      // If NOMINA_FISCAL is forbidden by one rule but required by another, required wins
      const empresa = { ...mockEmpresa, tipo_nomina: 'NOMINA_FISCAL', tipos_sector: ['AGRICOLA'] }
      const result = await service.calcularModulosRequeridos(empresa)
      expect(result.required).toContain('NOMINA_FISCAL')
      expect(result.forbidden).not.toContain('NOMINA_FISCAL')
    })
  })

  describe('recalcularModulosEmpresa', () => {
    it('should call calcularModulosRequeridos and aplicarConfiguracionModulos', async () => {
      service.calcularModulosRequeridos = jest.fn().mockResolvedValue({ required: ['PRENOMINA'], forbidden: [], optional: [] })
      service.aplicarConfiguracionModulos = jest.fn().mockResolvedValue({ success: true, applied: ['PRENOMINA'], removed: [] })
      
      const result = await service.recalcularModulosEmpresa(1, 1)
      
      expect(service.calcularModulosRequeridos).toHaveBeenCalled()
      expect(service.aplicarConfiguracionModulos).toHaveBeenCalled()
      expect(result.success).toBe(true)
    })
  })
})
EOF
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd mezclas && npm test -- src/modules/licencia/test/ModuleConfigService.test.js
```
Expected: FAIL - ModuleConfigService not found

- [ ] **Step 3: Write ModuleConfigService implementation**

```javascript
// mezclas/src/modules/licencia/services/ModuleConfigService.js
import { getSequelize } from '../../../db/DatabaseConnection.mjs'
import { QueryTypes } from 'sequelize'
import { ValidationError, ForbiddenError, NotFoundError, DatabaseError } from '../../../core/errors/CustomError.js'

const MODULO_RULES = {
  tipo_nomina: {
    PRENOMINA: { required: ['PRENOMINA'], forbidden: ['NOMINA_FISCAL'], optional: [] },
    NOMINA_FISCAL: { required: ['PRENOMINA', 'NOMINA_FISCAL'], forbidden: [], optional: ['REPORTES_AVANZADOS', 'NOMINA_EXPORTACIONES'] }
  },
  areas_produccion: {
    has_areas_produccion: { required: ['AREAS_PRODUCCION'], enables: ['SECTORES', 'PRODUCCION'] },
    has_areas_admin: { required: ['AREAS_ADMIN'], enables: ['EMPLEADOS', 'ASISTENCIA', 'PUESTOS', 'CONTRATOS'] }
  },
  tipo_sector: {
    AGRICOLA: { required: ['CULTIVOS', 'VARIEDADES'] },
    PROCESO: { required: ['ITEM_DESTAJO', 'PRECIO_DESTAJO'] },
    PECUARIO: { required: [], catalogos: ['animal', 'raza', 'corral'] },
    FORESTAL: { required: [], catalogos: ['especie_forestal', 'parcela'] },
    ACUICOLA: { required: [], catalogos: ['estanque', 'especie_acuatica'] }
  }
}

export class ModuleConfigService {
  constructor(deps = {}) {
    this.sequelize = deps.sequelize || getSequelize()
    this.Empresa = deps.Empresa
    this.AreaProduccion = deps.AreaProduccion
    this.Area = deps.Area
    this.ModuloSistema = deps.ModuloSistema
  }

  async _getEmpresa(empresaId) {
    const empresa = await this.Empresa.findByPk(empresaId, {
      attributes: ['id_empresa', 'tipo_nomina', 'tipos_sector', 'id_corporativo']
    })
    if (!empresa) throw new NotFoundError('Empresa no encontrada')
    return empresa
  }

  async _countAreasProduccion(empresaId) {
    return this.AreaProduccion.count({ where: { id_empresa: empresaId, activo: 1 } })
  }

  async _countAreasAdmin(empresaId) {
    return this.Area.count({ where: { id_empresa: empresaId, activo: 1 } })
  }

  async _getTiposSector(empresa) {
    const raw = empresa.tipos_sector
    if (Array.isArray(raw)) return raw
    if (typeof raw === 'string') return raw.split(',').map(s => s.trim()).filter(Boolean)
    return []
  }

  async calcularModulosRequeridos(empresa) {
    const required = new Set()
    const forbidden = new Set()
    const optional = new Set()

    // 1. Tipo nómina (siempre aplica)
    const nominaRules = MODULO_RULES.tipo_nomina[empresa.tipo_nomina] || MODULO_RULES.tipo_nomina.PRENOMINA
    nominaRules.required.forEach(r => required.add(r))
    nominaRules.forbidden.forEach(f => forbidden.add(f))
    nominaRules.optional?.forEach(o => optional.add(o))

    // 2. Áreas producción
    const areasProd = await this._countAreasProduccion(empresa.id_empresa)
    if (areasProd > 0) {
      MODULO_RULES.areas_produccion.has_areas_produccion.required.forEach(r => required.add(r))
      MODULO_RULES.areas_produccion.has_areas_produccion.enables.forEach(e => optional.add(e))
    }

    const areasAdmin = await this._countAreasAdmin(empresa.id_empresa)
    if (areasAdmin > 0) {
      MODULO_RULES.areas_produccion.has_areas_admin.required.forEach(r => required.add(r))
      MODULO_RULES.areas_produccion.has_areas_admin.enables.forEach(e => optional.add(e))
    }

    // 3. Tipos de sector
    const tiposSector = await this._getTiposSector(empresa)
    for (const tipo of tiposSector) {
      const rules = MODULO_RULES.tipo_sector[tipo]
      if (rules) {
        rules.required.forEach(r => required.add(r))
      }
    }

    // 4. Resolver conflictos: required > optional > forbidden
    // Si un módulo está en forbidden pero también en required por otra regla → required gana
    for (const mod of forbidden) {
      if (required.has(mod)) {
        forbidden.delete(mod)
      }
    }

    return { required: Array.from(required), forbidden: Array.from(forbidden), optional: Array.from(optional) }
  }

  async _getModuloSistemaId(codigo) {
    const [result] = await this.sequelize.query(
      `SELECT id_modulo_sistema FROM modulos_sistema WHERE codigo = :codigo AND activo = 1 LIMIT 1`,
      { replacements: { codigo }, type: QueryTypes.SELECT }
    )
    return result?.id_modulo_sistema
  }

  async _moduloActivoEmpresa(empresaId, moduloCodigo) {
    const [result] = await this.sequelize.query(`
      SELECT 1 FROM empresa_modulos em
      JOIN modulos_sistema ms ON ms.id_modulo_sistema = em.id_modulo_sistema
      WHERE em.id_empresa = :empresaId
        AND ms.codigo = :moduloCodigo
        AND em.activo = 1
        AND ms.activo = 1
      LIMIT 1
    `, { replacements: { empresaId, moduloCodigo }, type: QueryTypes.SELECT })
    return !!result
  }

  async _activarModuloEmpresa(empresaId, moduloCodigo, masterId, transaction, origen = 'auto') {
    const moduloId = await this._getModuloSistemaId(moduloCodigo)
    if (!moduloId) throw new NotFoundError(`Módulo '${moduloCodigo}' no encontrado en catálogo`)

    const yaActivo = await this._moduloActivoEmpresa(empresaId, moduloCodigo)
    if (yaActivo) return false

    await this.sequelize.query(`
      INSERT INTO empresa_modulos (id_empresa, id_modulo_sistema, activo, activado_por, activado_en, origen)
      VALUES (:empresaId, :moduloId, 1, :masterId, NOW(), :origen)
      ON CONFLICT (id_empresa, id_modulo_sistema) DO UPDATE SET
        activo = 1,
        activado_por = :masterId,
        activado_en = NOW(),
        origen = :origen
    `, { replacements: { empresaId, moduloId, masterId, origen }, transaction })
    return true
  }

  async _desactivarModuloEmpresa(empresaId, moduloCodigo, masterId, transaction) {
    const moduloId = await this._getModuloSistemaId(moduloCodigo)
    if (!moduloId) return false

    const yaActivo = await this._moduloActivoEmpresa(empresaId, moduloCodigo)
    if (!yaActivo) return false

    await this.sequelize.query(`
      UPDATE empresa_modulos
      SET activo = 0, activado_por = :masterId, activado_en = NOW(), origen = 'auto'
      WHERE id_empresa = :empresaId AND id_modulo_sistema = :moduloId
    `, { replacements: { empresaId, moduloId, masterId }, transaction })
    return true
  }

  async aplicarConfiguracionModulos(empresaId, { required, forbidden, optional }, masterId, transaction) {
    const applied = []
    const removed = []

    // 1. Activar required
    for (const codigo of required) {
      const changed = await this._activarModuloEmpresa(empresaId, codigo, masterId, transaction, 'auto')
      if (changed) applied.push(codigo)
    }

    // 2. Desactivar forbidden (solo si no están en required)
    const currentModulos = await this.getModulosActivos(empresaId)
    for (const codigo of forbidden) {
      if (currentModulos.includes(codigo) && !required.includes(codigo)) {
        const changed = await this._desactivarModuloEmpresa(empresaId, codigo, masterId, transaction)
        if (changed) removed.push(codigo)
      }
    }

    return { success: true, applied, removed }
  }

  async getModulosActivos(empresaId) {
    const [results] = await this.sequelize.query(`
      SELECT ms.codigo FROM empresa_modulos em
      JOIN modulos_sistema ms ON ms.id_modulo_sistema = em.id_modulo_sistema
      WHERE em.id_empresa = :empresaId AND em.activo = 1 AND ms.activo = 1
    `, { replacements: { empresaId }, type: QueryTypes.SELECT })
    return results?.map(r => r.codigo) || []
  }

  async recalcularModulosEmpresa(empresaId, masterId) {
    const empresa = await this._getEmpresa(empresaId)
    const { required, forbidden, optional } = await this.calcularModulosRequeridos(empresa)

    const transaction = await this.sequelize.transaction()
    try {
      const result = await this.aplicarConfiguracionModulos(empresaId, { required, forbidden, optional }, masterId, transaction)
      await transaction.commit()
      return { success: true, ...result }
    } catch (e) {
      await transaction.rollback()
      throw new DatabaseError(`Error al recalcular módulos: ${e.message}`, { originalError: e })
    }
  }

  async recalcularPorTipoNomina(empresaId, tipoNomina, masterId) {
    const empresa = await this._getEmpresa(empresaId)
    const oldTipo = empresa.tipo_nomina
    if (oldTipo === tipoNomina) return { success: true, message: 'Sin cambios' }

    // Temporal: actualizar tipo_nomina para cálculo
    empresa.tipo_nomina = tipoNomina
    const { required, forbidden, optional } = await this.calcularModulosRequeridos(empresa)

    const transaction = await this.sequelize.transaction()
    try {
      // Actualizar tipo_nomina en empresa
      await this.sequelize.query(
        `UPDATE empresas SET tipo_nomina = :tipo WHERE id_empresa = :eid`,
        { replacements: { tipo: tipoNomina, eid: empresaId }, transaction }
      )

      const result = await this.aplicarConfiguracionModulos(empresaId, { required, forbidden, optional }, masterId, transaction)
      await transaction.commit()
      return { success: true, ...result }
    } catch (e) {
      await transaction.rollback()
      throw new DatabaseError(`Error al cambiar tipo de nómina: ${e.message}`, { originalError: e })
    }
  }

  async recalcularPorTiposSector(empresaId, nuevosTiposSector, masterId) {
    const empresa = await this._getEmpresa(empresaId)
    const oldTipos = this._getTiposSectorSync(empresa)
    const isSame = JSON.stringify(oldTipos.sort()) === JSON.stringify(nuevosTiposSector.sort())
    if (isSame) return { success: true, message: 'Sin cambios' }

    empresa.tipos_sector = nuevosTiposSector
    const { required, forbidden, optional } = await this.calcularModulosRequeridos(empresa)

    const transaction = await this.sequelize.transaction()
    try {
      await this.sequelize.query(
        `UPDATE empresas SET tipos_sector = :tipos WHERE id_empresa = :eid`,
        { replacements: { tipos: nuevosTiposSector, eid: empresaId }, transaction }
      )

      const result = await this.aplicarConfiguracionModulos(empresaId, { required, forbidden, optional }, masterId, transaction)
      await transaction.commit()
      return { success: true, ...result }
    } catch (e) {
      await transaction.rollback()
      throw new DatabaseError(`Error al actualizar tipos de sector: ${e.message}`, { originalError: e })
    }
  }

  _getTiposSectorSync(empresa) {
    const raw = empresa.tipos_sector
    if (Array.isArray(raw)) return raw
    if (typeof raw === 'string') return raw.split(',').map(s => s.trim()).filter(Boolean)
    return []
  }

  async recalcularPorAreasProduccion(empresaId, masterId) {
    const empresa = await this._getEmpresa(empresaId)
    const { required, forbidden, optional } = await this.calcularModulosRequeridos(empresa)

    const transaction = await this.sequelize.transaction()
    try {
      const result = await this.aplicarConfiguracionModulos(empresaId, { required, forbidden, optional }, masterId, transaction)
      await transaction.commit()
      return { success: true, ...result }
    } catch (e) {
      await transaction.rollback()
      throw new DatabaseError(`Error al recalcular por áreas: ${e.message}`, { originalError: e })
    }
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd mezclas && npm test -- src/modules/licencia/test/ModuleConfigService.test.js
```
Expected: PASS

- [ ] **Step 5: Export service in licencia index.js**

```javascript
// mezclas/src/modules/licencia/index.js
export { ModuleConfigService } from './services/ModuleConfigService.js'
```

- [ ] **Step 6: Commit**

```bash
git add mezclas/src/modules/licencia/services/ModuleConfigService.js mezclas/src/modules/licencia/test/ModuleConfigService.test.js mezclas/src/modules/licencia/index.js
git commit -m "feat: add ModuleConfigService for automatic module configuration"
```

---

### Task 3: Integrate ModuleConfigService in CorporativoMasterService

**Files:**
- Modify: `mezclas/src/modules/master/services/CorporativoMasterService.js`

**Interfaces:**
- Consumes: `ModuleConfigService` from licencia module
- Produces: Updated `cambiarTipoNominaEmpresa`, `actualizarTiposSectorEmpresa`, `toggleModuloEmpresa` methods

- [ ] **Step 1: Write failing tests for integration**

```bash
cat >> mezclas/src/modules/master/test/CorporativoMasterService.test.js << 'EOF'

describe('ModuleConfigService Integration', () => {
  let service, mockModuleConfigService

  beforeEach(() => {
    mockModuleConfigService = {
      recalcularPorTipoNomina: jest.fn().mockResolvedValue({ success: true, applied: ['NOMINA_FISCAL'], removed: [] }),
      recalcularPorTiposSector: jest.fn().mockResolvedValue({ success: true, applied: ['CULTIVOS'], removed: [] }),
      recalcularPorAreasProduccion: jest.fn().mockResolvedValue({ success: true, applied: ['AREAS_PRODUCCION'], removed: [] })
    }
    service = new CorporativoMasterService(mockRepository, mockLicenciaService)
    service.moduleConfigService = mockModuleConfigService
  })

  describe('cambiarTipoNominaEmpresa', () => {
    it('should call ModuleConfigService.recalcularPorTipoNomina', async () => {
      const result = await service.cambiarTipoNominaEmpresa(1, 'NOMINA_FISCAL', { userId: 1, userContext: { id_empresa: 1, id_corporativo: 1, nivel_acceso: 'master' } })
      expect(mockModuleConfigService.recalcularPorTipoNomina).toHaveBeenCalledWith(1, 'NOMINA_FISCAL', 1)
      expect(result.success).toBe(true)
    })
  })

  describe('actualizarTiposSectorEmpresa', () => {
    it('should call ModuleConfigService.recalcularPorTiposSector', async () => {
      const result = await service.actualizarTiposSectorEmpresa(1, ['AGRICOLA', 'PROCESO'], { userId: 1, userContext: { id_empresa: 1, id_corporativo: 1 } })
      expect(mockModuleConfigService.recalcularPorTiposSector).toHaveBeenCalledWith(1, ['AGRICOLA', 'PROCESO'], 1)
      expect(result.success).toBe(true)
    })
  })

  describe('toggleModuloEmpresa', () => {
    it('should validate NOMINA_FISCAL requires tipo_nomina NOMINA_FISCAL', async () => {
      mockRepository.findEmpresaWithModulos.mockResolvedValue({ id_empresa: 1, tipo_nomina: 'PRENOMINA', modulos: [] })
      await expect(service.toggleModuloEmpresa(1, 'NOMINA_FISCAL', true, 1, { userId: 1, userContext: { id_corporativo: 1 } }))
        .rejects.toThrow('No se puede activar NOMINA_FISCAL con tipo_nomina PRENOMINA')
    })

    it('should validate tipo_sector for CULTIVOS/VARIEDADES requires AGRICOLA', async () => {
      mockRepository.findEmpresaWithModulos.mockResolvedValue({ id_empresa: 1, tipo_nomina: 'PRENOMINA', modulos: [], tipos_sector: ['PROCESO'] })
      await expect(service.toggleModuloEmpresa(1, 'CULTIVOS', true, 1, { userId: 1, userContext: { id_corporativo: 1 } }))
        .rejects.toThrow('requiere tipo_sector AGRICOLA')
    })

    it('should validate tipo_sector for ITEM_DESTAJO/PRECIO_DESTAJO requires PROCESO', async () => {
      mockRepository.findEmpresaWithModulos.mockResolvedValue({ id_empresa: 1, tipo_nomina: 'PRENOMINA', modulos: [], tipos_sector: ['AGRICOLA'] })
      await expect(service.toggleModuloEmpresa(1, 'ITEM_DESTAJO', true, 1, { userId: 1, userContext: { id_corporativo: 1 } }))
        .rejects.toThrow('requiere tipo_sector PROCESO')
    })
  })
})
EOF
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd mezclas && npm test -- src/modules/master/test/CorporativoMasterService.test.js
```
Expected: FAIL - ModuleConfigService not integrated

- [ ] **Step 3: Modify CorporativoMasterService to use ModuleConfigService**

```javascript
// mezclas/src/modules/master/services/CorporativoMasterService.js
// Add import at top:
import { ModuleConfigService } from '../../licencia/services/ModuleConfigService.js'

// In constructor:
constructor(repository, licenciaService) {
  super(repository, 'CorporativoMaster')
  this.licenciaService = licenciaService
  this.moduleConfigService = new ModuleConfigService()
  // ... rest of constructor
}

// Update cambiarTipoNominaEmpresa method:
async cambiarTipoNominaEmpresa(id_empresa, tipo_nomina, _logContext = {}) {
  const userCorporativoId = _logContext.userContext?.id_corporativo
  await this._validateCorporativoOwnership(id_empresa, userCorporativoId, _logContext)
  
  const masterId = _logContext.userId
  
  // Validar que la empresa existe
  const empresa = await this.findEmpresaById(id_empresa)
  if (!empresa) throw new NotFoundError('Empresa no encontrada')
  
  if (empresa.tipo_nomina === tipo_nomina) {
    throw new ValidationError(`La empresa ya tiene tipo_nomina = ${tipo_nomina}`)
  }

  // Usar ModuleConfigService para recalcular módulos
  const result = await this.moduleConfigService.recalcularPorTipoNomina(id_empresa, tipo_nomina, masterId)
  
  return {
    id_empresa,
    tipo_nomina,
    prenomina_activo: true,
    nomina_fiscal_activo: tipo_nomina === 'NOMINA_FISCAL',
    modulos_aplicados: result.applied,
    modulos_removidos: result.removed
  }
}

// Update actualizarTiposSectorEmpresa method:
async actualizarTiposSectorEmpresa(id_empresa, tipos_sector, _logContext = {}) {
  const userCorporativoId = _logContext.userContext?.id_corporativo
  await this._validateCorporativoOwnership(id_empresa, userCorporativoId, _logContext)
  
  const masterId = _logContext.userId
  
  const empresa = await this.findEmpresaWithModulos(id_empresa)
  if (!empresa) throw new NotFoundError('Empresa no encontrada')

  const currentTipos = Array.isArray(empresa.tipos_sector) 
    ? empresa.tipos_sector 
    : (empresa.tipos_sector || '').split(',').map(s => s.trim()).filter(Boolean)
  
  const isSame = JSON.stringify(currentTipos.sort()) === JSON.stringify(tipos_sector.sort())
  if (isSame) {
    throw new ValidationError('Los tipos de sector son iguales a los actuales')
  }

  // Validar que todos los tipos sean válidos
  const tiposValidos = ['AGRICOLA', 'PROCESO', 'PECUARIO', 'FORESTAL', 'ACUICOLA']
  for (const t of tipos_sector) {
    if (!tiposValidos.includes(t)) {
      throw new ValidationError(`Tipo de sector inválido: ${t}. Válidos: ${tiposValidos.join(', ')}`)
    }
  }

  // Validar areas_produccion > 0 si hay tipos que requieren areas
  const areasProd = await this.licenciaService.moduloService.AreaProduccion.count({ where: { id_empresa: id_empresa, activo: 1 } })
  const tiposQueRequierenAreas = ['AGRICOLA', 'PROCESO', 'PECUARIO', 'FORESTAL', 'ACUICOLA']
  const requiereAreas = tipos_sector.some(t => tiposQueRequierenAreas.includes(t))
  if (requiereAreas && areasProd === 0) {
    throw new ValidationError('No se pueden asignar tipos de sector que requieren áreas de producción sin tener al menos un área configurada')
  }

  // Usar ModuleConfigService para recalcular módulos
  const result = await this.moduleConfigService.recalcularPorTiposSector(id_empresa, tipos_sector, masterId)

  return { id_empresa, tipos_sector, modulos_aplicados: result.applied, modulos_removidos: result.removed }
}

// Update toggleModuloEmpresa method - add validaciones:
async toggleModuloEmpresa(id_empresa, moduloCodigo, activo, masterId, _logContext = {}) {
  // ... existing code up to modulo validation ...
  
  // NUEVA VALIDACIÓN: tipo_sector para módulos específicos
  const empresa = await this.findEmpresaWithModulos(id_empresa)
  if (!empresa) throw new NotFoundError('Empresa no encontrada')

  const tiposSector = this._getTiposSectorSync(empresa)

  // Validar tipo_sector para CULTIVOS/VARIEDADES
  if (activo && ['CULTIVOS', 'VARIEDADES'].includes(moduloCodigo)) {
    if (!tiposSector.map(t => t.toLowerCase()).includes('agricola')) {
      throw new ValidationError(`El módulo '${moduloCodigo}' requiere tipo_sector AGRICOLA`)
    }
  }

  // Validar tipo_sector para ITEM_DESTAJO/PRECIO_DESTAJO
  if (activo && ['ITEM_DESTAJO', 'PRECIO_DESTAJO'].includes(moduloCodigo)) {
    if (!tiposSector.map(t => t.toLowerCase()).includes('proceso')) {
      throw new ValidationError(`El módulo '${moduloCodigo}' requiere tipo_sector PROCESO`)
    }
  }

  // ... rest of existing method
}

// Helper method
_getTiposSectorSync(empresa) {
  const raw = empresa.tipos_sector
  if (Array.isArray(raw)) return raw
  if (typeof raw === 'string') return raw.split(',').map(s => s.trim()).filter(Boolean)
  return []
}
```

- [ ] **Step 4: Run tests to verify integration works**

```bash
cd mezclas && npm test -- src/modules/master/test/CorporativoMasterService.test.js
```
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add mezclas/src/modules/master/services/CorporativoMasterService.js mezclas/src/modules/master/test/CorporativoMasterService.test.js
git commit -m "feat: integrate ModuleConfigService in CorporativoMasterService for auto module config"
```

---

### Task 4: Add tipo_sector Validations in checkModulo Middleware

**Files:**
- Modify: `mezclas/src/middlewares/checkModulo.js`

**Interfaces:**
- Consumes: `Empresa`, `AreaProduccion` models
- Produces: Additional 403 validation for tipo_sector requirements

- [ ] **Step 1: Write failing test**

```bash
cat > mezclas/src/middlewares/test/checkModulo.tipo_sector.test.js << 'EOF'
import { checkModulo } from '../checkModulo.js'
import { Empresa, AreaProduccion } from '../../schema/index.js'

jest.mock('../../schema/index.js', () => ({
  Empresa: { findByPk: jest.fn() },
  AreaProduccion: { count: jest.fn() },
  ModuloSistema: { findOne: jest.fn() }
}))

describe('checkModulo - tipo_sector validations', () => {
  let req, res, next

  beforeEach(() => {
    req = {
      user: { id_empresa: 1, nivel_acceso: 'empresa' },
      scope: { empresas: [1] }
    }
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    }
    next = jest.fn()
  })

  it('should block CULTIVOS without AGRICOLA tipo_sector', async () => {
    Empresa.findByPk.mockResolvedValue({ 
      id_empresa: 1, 
      tipos_sector: ['PROCESO'] 
    })
    
    const middleware = checkModulo('CULTIVOS')
    await middleware(req, res, next)
    
    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      code: 'TIPO_SECTOR_REQUERIDO',
      message: expect.stringContaining('AGRICOLA')
    }))
  })

  it('should allow CULTIVOS with AGRICOLA tipo_sector', async () => {
    Empresa.findByPk.mockResolvedValue({ 
      id_empresa: 1, 
      tipos_sector: ['AGRICOLA'] 
    })
    // Mock licenciaService.moduloActivoEmpresa to return true
    const { licenciaService } = require('../../modules/licencia/services/LicenciaService.js')
    licenciaService.moduloActivoEmpresa.mockResolvedValue(true)
    
    const middleware = checkModulo('CULTIVOS')
    await middleware(req, res, next)
    
    expect(next).toHaveBeenCalled()
  })

  it('should block ITEM_DESTAJO without PROCESO tipo_sector', async () => {
    Empresa.findByPk.mockResolvedValue({ 
      id_empresa: 1, 
      tipos_sector: ['AGRICOLA'] 
    })
    
    const middleware = checkModulo('ITEM_DESTAJO')
    await middleware(req, res, next)
    
    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      code: 'TIPO_SECTOR_REQUERIDO',
      message: expect.stringContaining('PROCESO')
    }))
  })
})
EOF
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd mezclas && npm test -- src/middlewares/test/checkModulo.tipo_sector.test.js
```
Expected: FAIL - validation not implemented

- [ ] **Step 3: Modify checkModulo.js**

```javascript
// mezclas/src/middlewares/checkModulo.js
import { licenciaService } from '../modules/licencia/services/LicenciaService.js'
import { ModuloSistema } from '../schema/modulos_sistema.js'
import { AreaProduccion } from '../schema/areas_produccion.js'
import { Empresa } from '../schema/empresas.js'

export const checkModulo = (moduloCodigo) => {
  return async (req, res, next) => {
    try {
      const user = req.user

      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Usuario no autenticado'
        })
      }

      // 1. MASTER bypass total
      if (user.nivel_acceso === 'master') {
        return next()
      }

      // 2. Verificar si el módulo es categoría SISTEMA
      const moduloSistema = await ModuloSistema.findOne({
        where: { codigo: moduloCodigo, activo: 1 },
        attributes: ['categoria']
      })

      const esModuloSistema = moduloSistema?.categoria === 'SISTEMA'

      // 3. Bypass SISTEMA SOLO para módulos categoría SISTEMA
      if (user.nivel_acceso === 'sistema' && esModuloSistema) {
        return next()
      }

      // Obtener todas las empresas del scope
      const empresaIds = req.scope?.empresas?.length
        ? req.scope.empresas
        : (user.id_empresa ? [user.id_empresa] : [])

      if (!empresaIds.length) {
        return res.status(403).json({
          success: false,
          message: 'No se pudo determinar la empresa del usuario',
          code: 'SIN_EMPRESA'
        })
      }

      // Verificar si el módulo está activo en ALGUNA de las empresas del scope
      let moduloDisponible = false
      for (const empresaId of empresaIds) {
        const activo = await licenciaService.moduloActivoEmpresa(empresaId, moduloCodigo)
        if (activo) {
          moduloDisponible = true
          break
        }
      }

      if (!moduloDisponible) {
        return res.status(403).json({
          success: false,
          message: `El módulo '${moduloCodigo}' no está disponible para ninguna de tus empresas asignadas. Contacta a soporte.`,
          code: 'MODULO_NO_ACTIVO'
        })
      }

      // NUEVA VALIDACIÓN: tipo_sector para módulos específicos
      const empresaId = empresaIds[0]
      
      // Validar tipo_sector para CULTIVOS/VARIEDADES
      if (['CULTIVOS', 'VARIEDADES'].includes(moduloCodigo)) {
        const empresa = await Empresa.findByPk(empresaId, { 
          attributes: ['tipos_sector'] 
        })
        const tipos = (empresa?.tipos_sector || []).map(t => t.toLowerCase())
        if (!tipos.includes('agricola')) {
          return res.status(403).json({
            success: false,
            message: `El módulo '${moduloCodigo}' requiere tipo_sector AGRICOLA`,
            code: 'TIPO_SECTOR_REQUERIDO'
          })
        }
      }

      // Validar tipo_sector para ITEM_DESTAJO/PRECIO_DESTAJO
      if (['ITEM_DESTAJO', 'PRECIO_DESTAJO'].includes(moduloCodigo)) {
        const empresa = await Empresa.findByPk(empresaId, { 
          attributes: ['tipos_sector'] 
        })
        const tipos = (empresa?.tipos_sector || []).map(t => t.toLowerCase())
        if (!tipos.includes('proceso')) {
          return res.status(403).json({
            success: false,
            message: `El módulo '${moduloCodigo}' requiere tipo_sector PROCESO`,
            code: 'TIPO_SECTOR_REQUERIDO'
          })
        }
      }

      // Validación existente para AREAS_PRODUCCION
      if (moduloCodigo === 'AREAS_PRODUCCION') {
        const areasCount = await AreaProduccion.count({ where: { id_empresa: empresaId, activo: 1 } })
        if (areasCount === 0) {
          return res.status(403).json({
            success: false,
            message: 'No hay áreas de producción configuradas. Crea al menos un área de producción antes de acceder a sectores.',
            code: 'SIN_AREAS_PRODUCCION'
          })
        }
      }

      next()
    } catch (error) {
      next(error)
    }
  }
}
```

- [ ] **Step 4: Run tests to verify**

```bash
cd mezclas && npm test -- src/middlewares/test/checkModulo.tipo_sector.test.js
```
Expected: PASS

- [ ] **Step 5: Run full middleware test suite**

```bash
cd mezclas && npm test -- src/middlewares/test/checkModulo.test.js
```
Expected: PASS (all existing tests still pass)

- [ ] **Step 6: Commit**

```bash
git add mezclas/src/middlewares/checkModulo.js mezclas/src/middlewares/test/checkModulo.tipo_sector.test.js
git commit -m "feat: add tipo_sector validation in checkModulo middleware for CULTIVOS/VARIEDADES/ITEM_DESTAJO/PRECIO_DESTAJO"
```

---

### Task 5: Add Recalculation Trigger in AreaProduccionController

**Files:**
- Modify: `mezclas/src/modules/areas_produccion/controllers/AreaProduccionController.js`

**Interfaces:**
- Consumes: `ModuleConfigService` from licencia module
- Produces: Trigger recalculation after create/update/delete

- [ ] **Step 1: Write failing test**

```bash
cat >> mezclas/src/modules/areas_produccion/test/AreaProduccionController.test.js << 'EOF'

describe('AreaProduccionController - ModuleConfig integration', () => {
  let controller, mockService, mockModuleConfigService

  beforeEach(() => {
    mockModuleConfigService = {
      recalcularPorAreasProduccion: jest.fn().mockResolvedValue({ success: true })
    }
    mockService = { /* ... existing mocks ... */ }
    controller = new AreaProduccionController(mockService)
    controller.moduleConfigService = mockModuleConfigService
  })

  describe('create', () => {
    it('should trigger recalcularPorAreasProduccion after create', async () => {
      const mockReq = { body: { nombre_area: 'Test', codigo_area: 'TST', id_empresa: 1 }, user: { id_usuario: 1, id_empresa: 1 } }
      const mockRes = { status: jest.fn().mockReturnThis(), json: jest.fn() }
      mockService.create.mockResolvedValue({ id_area_produccion: 1, nombre_area: 'Test', codigo_area: 'TST' })

      await controller.create(mockReq, mockRes, jest.fn())

      expect(mockModuleConfigService.recalcularPorAreasProduccion).toHaveBeenCalledWith(1, 1)
    })
  })

  describe('update', () => {
    it('should trigger recalcularPorAreasProduccion after update', async () => {
      const mockReq = { params: { id: 1 }, body: { nombre_area: 'Updated' }, user: { id_usuario: 1, id_empresa: 1 } }
      const mockRes = { status: jest.fn().mockReturnThis(), json: jest.fn() }
      mockService.update.mockResolvedValue({ id_area_produccion: 1, nombre_area: 'Updated' })

      await controller.update(mockReq, mockRes, jest.fn())

      expect(mockModuleConfigService.recalcularPorAreasProduccion).toHaveBeenCalledWith(1, 1)
    })
  })

  describe('delete', () => {
    it('should trigger recalcularPorAreasProduccion after delete', async () => {
      const mockReq = { params: { id: 1 }, user: { id_usuario: 1, id_empresa: 1 } }
      const mockRes = { status: jest.fn().mockReturnThis(), json: jest.fn() }
      mockService.delete.mockResolvedValue({ success: true })

      await controller.delete(mockReq, mockRes, jest.fn())

      expect(mockModuleConfigService.recalcularPorAreasProduccion).toHaveBeenCalledWith(1, 1)
    })
  })
})
EOF
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd mezclas && npm test -- src/modules/areas_produccion/test/AreaProduccionController.test.js
```
Expected: FAIL - ModuleConfigService not integrated

- [ ] **Step 3: Modify AreaProduccionController**

```javascript
// mezclas/src/modules/areas_produccion/controllers/AreaProduccionController.js
// Add import:
import { ModuleConfigService } from '../../licencia/services/ModuleConfigService.js'

// In constructor:
constructor(service) {
  super(service, 'AreaProduccion')
  this.moduleConfigService = new ModuleConfigService()
  // ... rest
}

// Update create method:
async create(req, res, next) {
  try {
    const result = await this.service.create(req.body, req.user?.id_usuario)
    
    // Trigger module recalculation
    if (req.user?.id_empresa) {
      await this.moduleConfigService.recalcularPorAreasProduccion(req.user.id_empresa, req.user.id_usuario)
    }
    
    res.status(201).json({ success: true, data: result })
  } catch (error) {
    next(error)
  }
}

// Update update method:
async update(req, res, next) {
  try {
    const result = await this.service.update(req.params.id, req.body, req.user?.id_usuario)
    
    if (req.user?.id_empresa) {
      await this.moduleConfigService.recalcularPorAreasProduccion(req.user.id_empresa, req.user.id_usuario)
    }
    
    res.json({ success: true, data: result })
  } catch (error) {
    next(error)
  }
}

// Update delete method:
async delete(req, res, next) {
  try {
    await this.service.delete(req.params.id, req.user?.id_usuario)
    
    if (req.user?.id_empresa) {
      await this.moduleConfigService.recalcularPorAreasProduccion(req.user.id_empresa, req.user.id_usuario)
    }
    
    res.json({ success: true })
  } catch (error) {
    next(error)
  }
}
```

- [ ] **Step 4: Run tests to verify**

```bash
cd mezclas && npm test -- src/modules/areas_produccion/test/AreaProduccionController.test.js
```
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add mezclas/src/modules/areas_produccion/controllers/AreaProduccionController.js mezclas/src/modules/areas_produccion/test/AreaProduccionController.test.js
git commit -m "feat: trigger module recalculation on area_produccion CRUD operations"
```

---

### Task 6: Add Recalculation Trigger in MasterController

**Files:**
- Modify: `mezclas/src/modules/master/controllers/MasterController.js`

**Interfaces:**
- Consumes: `ModuleConfigService` from licencia module
- Produces: Trigger recalculation after tipo-nomina and tipos-sector endpoints

- [ ] **Step 1: Write failing test**

```bash
cat >> mezclas/src/modules/master/test/MasterController.test.js << 'EOF'

describe('MasterController - ModuleConfig integration', () => {
  let controller, mockModuleConfigService

  beforeEach(() => {
    mockModuleConfigService = {
      recalcularPorTipoNomina: jest.fn().mockResolvedValue({ success: true }),
      recalcularPorTiposSector: jest.fn().mockResolvedValue({ success: true })
    }
    controller = new MasterController(mockService)
    controller.moduleConfigService = mockModuleConfigService
  })

  describe('cambiarTipoNominaEmpresa', () => {
    it('should trigger recalcularPorTipoNomina', async () => {
      const mockReq = { params: { id: 1 }, body: { tipo_nomina: 'NOMINA_FISCAL', confirm: true }, user: { id_usuario: 1, id_corporativo: 1 } }
      const mockRes = { status: jest.fn().mockReturnThis(), json: jest.fn() }
      mockService.cambiarTipoNominaEmpresa.mockResolvedValue({ id_empresa: 1, tipo_nomina: 'NOMINA_FISCAL' })

      await controller.cambiarTipoNominaEmpresa(mockReq, mockRes, jest.fn())

      expect(mockModuleConfigService.recalcularPorTipoNomina).toHaveBeenCalledWith(1, 'NOMINA_FISCAL', 1)
    })
  })

  describe('actualizarTiposSectorEmpresa', () => {
    it('should trigger recalcularPorTiposSector', async () => {
      const mockReq = { params: { id: 1 }, body: { tipos_sector: ['AGRICOLA', 'PROCESO'] }, user: { id_usuario: 1, id_corporativo: 1 } }
      const mockRes = { status: jest.fn().mockReturnThis(), json: jest.fn() }
      mockService.actualizarTiposSectorEmpresa.mockResolvedValue({ id_empresa: 1, tipos_sector: ['AGRICOLA', 'PROCESO'] })

      await controller.actualizarTiposSectorEmpresa(mockReq, mockRes, jest.fn())

      expect(mockModuleConfigService.recalcularPorTiposSector).toHaveBeenCalledWith(1, ['AGRICOLA', 'PROCESO'], 1)
    })
  })
})
EOF
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd mezclas && npm test -- src/modules/master/test/MasterController.test.js
```
Expected: FAIL

- [ ] **Step 3: Modify MasterController**

```javascript
// mezclas/src/modules/master/controllers/MasterController.js
// Add import:
import { ModuleConfigService } from '../../licencia/services/ModuleConfigService.js'

// In constructor:
constructor(service) {
  super(service, 'Master')
  this.moduleConfigService = new ModuleConfigService()
  // ... rest
}

// Update cambiarTipoNominaEmpresa method:
async cambiarTipoNominaEmpresa(req, res, next) {
  try {
    const result = await this.service.cambiarTipoNominaEmpresa(req.params.id, req.body.tipo_nomina, req.logContext)
    
    // Trigger module recalculation via ModuleConfigService
    await this.moduleConfigService.recalcularPorTipoNomina(req.params.id, req.body.tipo_nomina, req.user?.id_usuario)
    
    res.json({ success: true, data: result })
  } catch (error) {
    next(error)
  }
}

// Update actualizarTiposSectorEmpresa method:
async actualizarTiposSectorEmpresa(req, res, next) {
  try {
    const result = await this.service.actualizarTiposSectorEmpresa(req.params.id, req.body.tipos_sector, req.logContext)
    
    await this.moduleConfigService.recalcularPorTiposSector(req.params.id, req.body.tipos_sector, req.user?.id_usuario)
    
    res.json({ success: true, data: result })
  } catch (error) {
    next(error)
  }
}

// Add new endpoint for manual recalculation:
async recalcularModulosEmpresa(req, res, next) {
  try {
    const result = await this.moduleConfigService.recalcularModulosEmpresa(req.params.id, req.user?.id_usuario)
    res.json({ success: true, data: result })
  } catch (error) {
    next(error)
  }
}
```

- [ ] **Step 4: Add route for manual recalculation in master routes**

```javascript
// mezclas/src/modules/master/routes/master.routes.js
// Add route:
router.post('/empresas/:id/recalcular-modulos',
  writeRateLimit,
  permissionMiddleware('empresas', 'UPDATE'),
  validateRequest(EmpresaIdParamDTO),
  asyncHandler(controller.recalcularModulosEmpresa.bind(controller))
)
```

- [ ] **Step 5: Run tests to verify**

```bash
cd mezclas && npm test -- src/modules/master/test/MasterController.test.js
```
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add mezclas/src/modules/master/controllers/MasterController.js mezclas/src/modules/master/routes/master.routes.js mezclas/src/modules/master/test/MasterController.test.js
git commit -m "feat: add module recalculation triggers in MasterController + manual recalc endpoint"
```

---

### Task 7: Frontend - EmpresasTab UI Updates

**Files:**
- Modify: `frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx`

**Interfaces:**
- Consumes: Existing hooks, module data with `origen` field
- Produces: UI indicators for auto/manual modules, loading states

- [ ] **Step 1: Add loading state per empresa**

```typescript
// In EmpresasTab.tsx, add to EmpresaRow component:
const [nominaLoading, setNominaLoading] = useState(false)
const [sectoresLoading, setSectoresLoading] = useState(false)
const [modulosLoading, setModulosLoading] = useState<string | null>(null)

// Update handleChangeNomina to show loading:
const handleChangeNomina = async (tipo: 'PRENOMINA' | 'NOMINA_FISCAL') => {
  if (tipo === localNomina) return
  setNominaLoading(true)
  try {
    await onChangeNomina(tipo)
  } finally {
    setNominaLoading(false)
  }
}

// Update handleSectoresChange to show loading:
const handleSectoresChange = async (newTipos: string[]) => {
  setLocalSectores(newTipos)
  setSectoresLoading(true)
  try {
    await onUpdateSectores(newTipos)
  } finally {
    setSectoresLoading(false)
  }
}

// Update ModuleToggle to show loading per module:
<ModuleToggle
  checked={m.asignado}
  onChange={(activo) => {
    setModulosLoading(m.codigo)
    onToggle(m.codigo, activo).finally(() => setModulosLoading(null))
  }}
  disabled={isPending || m.heredado || modulosLoading === m.codigo}
  loading={modulosLoading === m.codigo}
/>
```

- [ ] **Step 2: Add auto/manual indicator badges**

```typescript
// In module list render, check origen from empresa.modulos
const moduloActual = empresa.modulos?.find(m => m.codigo === m.codigo)
const esAuto = moduloActual?.origen === 'auto'

// In module row render, add badge:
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

- [ ] **Step 3: Add recalcularModulos mutation hook**

```typescript
// In useMasterCorporativos.ts, add:
export function useRecalcularModulosEmpresa() {
  const queryClient = useQueryClient()
  return useMutation<ApiResponseBody, unknown, number>({
    mutationFn: (id) => api.post(`/master/empresas/${id}/recalcular-modulos`),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MASTER })
      await queryClient.invalidateQueries({ queryKey: [...QUERY_KEYS.MASTER, 'corporativos'] })
      toast.success(data?.message || 'Módulos recalculados correctamente')
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Error al recalcular módulos')
    }
  })
}
```

- [ ] **Step 4: Add "Recalcular Módulos" button in EmpresasTab**

```tsx
// In EmpresaRow expanded section header:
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

- [ ] **Step 5: Build frontend to verify**

```bash
cd frontend-v2 && npm run build
```
Expected: Build successful

- [ ] **Step 6: Commit**

```bash
git add frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx frontend-v2/src/modules/master-corporativos/hooks/useMasterCorporativos.ts
git commit -m "feat: add auto/manual indicators, loading states, and recalcular módulos button in EmpresasTab"
```

---

### Task 8: Full Integration Test

**Files:**
- Test: Full E2E test of module auto-configuration flow

- [ ] **Step 1: Run all backend tests**

```bash
cd mezclas && npm test
```
Expected: All 1005+ tests pass

- [ ] **Step 2: Run frontend build**

```bash
cd frontend-v2 && npm run build
```
Expected: Build successful

- [ ] **Step 3: Manual verification script**

```bash
cd mezclas && node -e "
const { connectDB, getSequelize } = require('./src/db/DatabaseConnection.mjs');
const { ModuleConfigService } = require('./src/modules/licencia/services/ModuleConfigService.js');

async function test() {
  await connectDB();
  const service = new ModuleConfigService();
  
  // Test 1: Empresa con PRENOMINA + AGRICOLA
  const empresa1 = { id_empresa: 999, tipo_nomina: 'PRENOMINA', tipos_sector: ['AGRICOLA'], id_corporativo: 1 };
  const r1 = await service.calcularModulosRequeridos(empresa1);
  console.log('Test 1 (PRENOMINA + AGRICOLA):', { required: r1.required, forbidden: r1.forbidden });
  
  // Test 2: Empresa con NOMINA_FISCAL + AGRICOLA
  const empresa2 = { id_empresa: 999, tipo_nomina: 'NOMINA_FISCAL', tipos_sector: ['AGRICOLA'], id_corporativo: 1 };
  const r2 = await service.calcularModulosRequeridos(empresa2);
  console.log('Test 2 (NOMINA_FISCAL + AGRICOLA):', { required: r2.required, forbidden: r2.forbidden });
  
  // Test 3: Empresa con PROCESO
  const empresa3 = { id_empresa: 999, tipo_nomina: 'PRENOMINA', tipos_sector: ['PROCESO'], id_corporativo: 1 };
  const r3 = await service.calcularModulosRequeridos(empresa3);
  console.log('Test 3 (PRENOMINA + PROCESO):', { required: r3.required, forbidden: r3.forbidden });
  
  // Test 4: Sin areas producción
  const empresa4 = { id_empresa: 999, tipo_nomina: 'PRENOMINA', tipos_sector: ['AGRICOLA'], id_corporativo: 1 };
  const r4 = await service.calcularModulosRequeridos(empresa4);
  console.log('Test 4 (sin areas):', { required: r4.required, forbidden: r4.forbidden });
  
  process.exit(0);
}
test().catch(e => { console.error(e); process.exit(1); });
"
```
Expected: All tests show correct required/forbidden modules

- [ ] **Step 4: Run migration in test DB**

```bash
cd mezclas && npm run test:db:migrate  # or whatever migration command exists
```

- [ ] **Step 5: Commit all remaining changes**

```bash
git add .
git commit -m "feat: complete module auto-configuration system - migration, service, middleware, controllers, frontend"
```

---

## Plan Summary

| Task | Description | Est. Time |
|------|-------------|-----------|
| 1 | SQL Migration for missing modules + tracking | 15 min |
| 2 | ModuleConfigService (core logic + tests) | 45 min |
| 3 | Integrate in CorporativoMasterService | 30 min |
| 4 | checkModulo middleware validations | 30 min |
| 5 | AreaProduccionController trigger | 20 min |
| 6 | MasterController triggers + endpoint | 25 min |
| 7 | Frontend EmpresasTab UI | 40 min |
| 8 | Full integration test | 20 min |

**Total: ~3.5 hours**

---

**Ready to execute?** Two options:

1. **Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks
2. **Inline Execution** - Execute tasks in this session using executing-plans

Which approach?