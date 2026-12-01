# Plan — Reglas de dependencia entre módulos SaaS

**Spec:** `C:\Users\admin\Desktop\empresa\docs\superpowers\specs\2026-10-11-modulo-dependencias-design.md` (aprobado)
**Fecha:** 2026-10-11
**Ejecución:** subagent-driven-development, rama `main` (consentimiento directo dado)

---

## Objetivo

Bloquear activación/paquetes que violen dependencias duras:

| Módulo | Requiere |
|---|---|
| `ASISTENCIA` | `DISPOSITIVOS` |
| `PRODUCCION` | `ASISTENCIA`, `DISPOSITIVOS` |

Rechazo explícito 400 (`ValidationError`) en 3 caminos: CRUD de paquetes, `aplicarAEmpresa`, toggle manual. Sin cascada. Validación solo sobre el **delta** de la operación (estado pre-existente roto no bloquea operaciones no relacionadas). `ModuleConfigService` (motor required/forbidden por config de empresa) **NO se toca**. Frontend sin cambios.

## Contexto global (aplica a todos los tasks)

- PowerShell 5.1 — **no** `&&`/`||`/`head`; encadenar con `;`.
- **Nunca** `git commit --no-verify` (hooks: secret-scan, docs sync, conformity, eslint staged).
- Backend repo: `C:\Users\admin\Desktop\empresa\mezclas` (rama `main`).
- Comando de test unitario (workdir `mezclas`):

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js <spec> --runInBand --forceExit
```

- Commits directos en `main`. Un commit por task. Mensajes: `feat(...)`/`chore(...)` descriptivos.
- Convenciones: `CustomError` (ValidationError = HTTP 400), ESM, imports relativos sin prefijo `mezclas/`.
- Servidor dev en puerto 3002 NO se reinicia en este plan (unit tests importan módulos frescos; smoke manual diferido).

## Orden de tasks y dependencias

```
Task 1 (servicio puro + tests)   ──┐
Task 2 (PaqueteModuloService)    ──┼──> Task 4 (migración + docs + gates)
Task 3 (CorporativoModuleService)──┘
```

Tasks 1→2 y 1→3 secuenciales (importan el servicio). Tasks 2 y 3 son independientes entre sí — SDD los puede ejecutar secuencialmente tras Task 1 (no paralelizar: tocan suites compartidas vía hooks de pre-commit).

---

## Task 1 — `ModuleDependencyService` (pure functions) + unit tests

**Archivos:**
- Create: `src/modules/licencia/services/ModuleDependencyService.js`
- Create: `src/modules/licencia/test/ModuleDependencyService.test.js`

Sin DB, sin DI, sin I/O — funciones exportadas puras.

### Create `src/modules/licencia/services/ModuleDependencyService.js`

```js
import { ValidationError } from '../../../core/errors/CustomError.js'

/**
 * Dependencias duras entre módulos SaaS.
 * Cambiarlas requiere deploy (no son configurables por tenant).
 */
export const MODULO_DEPENDENCIAS = {
  ASISTENCIA: ['DISPOSITIVOS'],
  PRODUCCION: ['ASISTENCIA', 'DISPOSITIVOS']
}

/**
 * Valida que al activar módulos (delta), sus dependencias estén
 * en el conjunto (actuales ∪ aActivar).
 * @param {string[]} actuales - códigos de módulos ya activos en la empresa
 * @param {string[]} aActivar - códigos de módulos que se activan en esta operación
 * @throws {ValidationError}
 */
export function validarActivacion(actuales = [], aActivar = []) {
  const disponibles = new Set([...actuales, ...aActivar])
  const errores = []
  for (const codigo of aActivar) {
    const deps = MODULO_DEPENDENCIAS[codigo] || []
    const faltantes = deps.filter(d => !disponibles.has(d))
    if (faltantes.length > 0) {
      errores.push(`Para activar '${codigo}' primero activa: ${faltantes.join(', ')}`)
    }
  }
  if (errores.length > 0) {
    throw new ValidationError(errores.join('; '))
  }
}

/**
 * Valida que al desactivar módulos (delta), ningún módulo activo restante
 * dependa de lo que se quita.
 * @param {string[]} actuales - códigos de módulos ya activos en la empresa
 * @param {string[]} aDesactivar - códigos que se desactivan en esta operación
 * @throws {ValidationError}
 */
export function validarDesactivacion(actuales = [], aDesactivar = []) {
  const quitar = new Set(aDesactivar)
  const restantes = actuales.filter(c => !quitar.has(c))
  for (const codigo of restantes) {
    const deps = MODULO_DEPENDENCIAS[codigo] || []
    const afectado = deps.find(d => quitar.has(d))
    if (afectado) {
      throw new ValidationError(
        `No se puede desactivar '${afectado}' porque '${codigo}' depende de él`
      )
    }
  }
}

/**
 * Valida clausura de dependencias sobre un conjunto completo de módulos
 * (estado resultante de un paquete).
 * @param {string[]} modulos - códigos de módulos del paquete
 * @throws {ValidationError}
 */
export function validarPaqueteCompleto(modulos = []) {
  const set = new Set(modulos)
  const faltantes = new Set()
  const causas = []
  for (const codigo of modulos) {
    const deps = MODULO_DEPENDENCIAS[codigo] || []
    const faltan = deps.filter(d => !set.has(d))
    if (faltan.length > 0) {
      faltan.forEach(d => faltantes.add(d))
      causas.push(`${faltan.join(', ')} (requeridos por ${codigo})`)
    }
  }
  if (faltantes.size > 0) {
    throw new ValidationError(`El paquete debe incluir: ${causas.join('; ')}`)
  }
}
```

### Create `src/modules/licencia/test/ModuleDependencyService.test.js`

```js
import {
  MODULO_DEPENDENCIAS,
  validarActivacion,
  validarDesactivacion,
  validarPaqueteCompleto
} from '../services/ModuleDependencyService.js'
import { ValidationError } from '../../../core/errors/CustomError.js'

describe('ModuleDependencyService — MODULO_DEPENDENCIAS', () => {
  it('ASISTENCIA requiere DISPOSITIVOS', () => {
    expect(MODULO_DEPENDENCIAS.ASISTENCIA).toEqual(['DISPOSITIVOS'])
  })
  it('PRODUCCION requiere ASISTENCIA y DISPOSITIVOS', () => {
    expect(MODULO_DEPENDENCIAS.PRODUCCION).toEqual(['ASISTENCIA', 'DISPOSITIVOS'])
  })
})

describe('validarActivacion', () => {
  it('módulo sin dependencias siempre pasa (EMPLEADOS)', () => {
    expect(() => validarActivacion([], ['EMPLEADOS'])).not.toThrow()
  })
  it('pasa si la dependencia ya está activa en la empresa', () => {
    expect(() => validarActivacion(['DISPOSITIVOS'], ['ASISTENCIA'])).not.toThrow()
  })
  it('pasa si la dependencia llega en el mismo lote (delta)', () => {
    expect(() => validarActivacion([], ['ASISTENCIA', 'DISPOSITIVOS'])).not.toThrow()
  })
  it('bloquea ASISTENCIA sin DISPOSITIVOS (mensaje exacto)', () => {
    expect(() => validarActivacion([], ['ASISTENCIA']))
      .toThrow("Para activar 'ASISTENCIA' primero activa: DISPOSITIVOS")
  })
  it('bloquea PRODUCCION sin dependencias (mensaje exacto)', () => {
    expect(() => validarActivacion([], ['PRODUCCION']))
      .toThrow("Para activar 'PRODUCCION' primero activa: ASISTENCIA, DISPOSITIVOS")
  })
  it('cadena PRODUCCION: pasa si empresa ya tiene ASISTENCIA + DISPOSITIVOS', () => {
    expect(() => validarActivacion(['ASISTENCIA', 'DISPOSITIVOS'], ['PRODUCCION'])).not.toThrow()
  })
  it('cadena PRODUCCION: bloquea si solo tiene DISPOSITIVOS (falta ASISTENCIA)', () => {
    expect(() => validarActivacion(['DISPOSITIVOS'], ['PRODUCCION']))
      .toThrow("Para activar 'PRODUCCION' primero activa: ASISTENCIA")
  })
  it('lanza ValidationError (HTTP 400)', () => {
    expect(() => validarActivacion([], ['ASISTENCIA'])).toThrow(ValidationError)
  })
  it('defaults vacíos no crashean', () => {
    expect(() => validarActivacion()).not.toThrow()
    expect(() => validarActivacion([], [])).not.toThrow()
  })
})

describe('validarDesactivacion', () => {
  it('pasa si nadie depende del módulo que se quita', () => {
    expect(() => validarDesactivacion(['DISPOSITIVOS'], ['DISPOSITIVOS'])).not.toThrow()
  })
  it('pasa si se quita un módulo sin dependientes', () => {
    expect(() => validarDesactivacion(['EMPLEADOS', 'ASISTENCIA', 'DISPOSITIVOS'], ['EMPLEADOS'])).not.toThrow()
  })
  it('bloquea quitar DISPOSITIVOS con ASISTENCIA activa (mensaje exacto)', () => {
    expect(() => validarDesactivacion(['ASISTENCIA', 'DISPOSITIVOS'], ['DISPOSITIVOS']))
      .toThrow("No se puede desactivar 'DISPOSITIVOS' porque 'ASISTENCIA' depende de él")
  })
  it('bloquea quitar ASISTENCIA con PRODUCCION activo', () => {
    expect(() => validarDesactivacion(['PRODUCCION', 'ASISTENCIA', 'DISPOSITIVOS'], ['ASISTENCIA']))
      .toThrow("No se puede desactivar 'ASISTENCIA' porque 'PRODUCCION' depende de él")
  })
  it('pasa si se desactivan dependiente y dependencia en el mismo delta', () => {
    expect(() => validarDesactivacion(['PRODUCCION', 'ASISTENCIA', 'DISPOSITIVOS'], ['PRODUCCION', 'ASISTENCIA', 'DISPOSITIVOS'])).not.toThrow()
  })
  it('lanza ValidationError (HTTP 400)', () => {
    expect(() => validarDesactivacion(['ASISTENCIA', 'DISPOSITIVOS'], ['DISPOSITIVOS'])).toThrow(ValidationError)
  })
  it('defaults vacíos no crashean', () => {
    expect(() => validarDesactivacion()).not.toThrow()
  })
})

describe('validarPaqueteCompleto', () => {
  it('pasa con paquete sin dependencias', () => {
    expect(() => validarPaqueteCompleto(['EMPLEADOS'])).not.toThrow()
  })
  it('pasa con cierre completo (PRODUCCION + ASISTENCIA + DISPOSITIVOS)', () => {
    expect(() => validarPaqueteCompleto(['PRODUCCION', 'ASISTENCIA', 'DISPOSITIVOS'])).not.toThrow()
  })
  it('pasa con ASISTENCIA + DISPOSITIVOS sin PRODUCCION', () => {
    expect(() => validarPaqueteCompleto(['ASISTENCIA', 'DISPOSITIVOS'])).not.toThrow()
  })
  it('rechaza PRODUCCION incompleto (mensaje exacto)', () => {
    expect(() => validarPaqueteCompleto(['PRODUCCION']))
      .toThrow('El paquete debe incluir: ASISTENCIA, DISPOSITIVOS (requeridos por PRODUCCION)')
  })
  it('rechaza ASISTENCIA sola (mensaje exacto)', () => {
    expect(() => validarPaqueteCompleto(['ASISTENCIA']))
      .toThrow('El paquete debe incluir: DISPOSITIVOS (requeridos por ASISTENCIA)')
  })
  it('rechaza estado BASICO-like pre-mig260 (ASISTENCIA + PRODUCCION sin DISPOSITIVOS)', () => {
    expect(() => validarPaqueteCompleto(['ASISTENCIA', 'PRODUCCION'])).toThrow(ValidationError)
  })
  it('defaults vacíos no crashean', () => {
    expect(() => validarPaqueteCompleto()).not.toThrow()
    expect(() => validarPaqueteCompleto([])).not.toThrow()
  })
})
```

### Steps

1. Crear ambos archivos con el contenido exacto de arriba.
2. Ejecutar:

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/modules/licencia/test/ModuleDependencyService.test.js --runInBand --forceExit
```

Esperado: 27/27 pasan.

3. Commit:

```
feat(licencia): ModuleDependencyService — reglas de dependencia entre módulos SaaS

MODULO_DEPENDENCIAS (ASISTENCIA→DISPOSITIVOS, PRODUCCION→ASISTENCIA+DISPOSITIVOS)
+ 3 validaciones puras: validarActivacion, validarDesactivacion, validarPaqueteCompleto.
```

### Interfaces produced

- `MODULO_DEPENDENCIAS: Record<string, string[]>`
- `validarActivacion(actuales?: string[], aActivar?: string[]): void` — throws `ValidationError`
- `validarDesactivacion(actuales?: string[], aDesactivar?: string[]): void` — throws `ValidationError`
- `validarPaqueteCompleto(modulos?: string[]): void` — throws `ValidationError`

---

## Task 2 — Cablear `PaqueteModuloService` + repo method + extender tests

**Archivos:**
- Edit: `src/modules/paquetes-modulos/services/PaqueteModuloService.js`
- Edit: `src/modules/paquetes-modulos/repositories/PaqueteModuloRepository.js`
- Edit: `src/modules/paquetes-modulos/test/PaqueteModuloService.test.js`
- Edit: `src/modules/paquetes-modulos/test/PaqueteModuloService.test.mjs`

### 2.1 Edit `PaqueteModuloRepository.js` — nuevo método

Insertar al final de la clase (después de `getModulosSistemaCodigos`, línea 338):

```js
  /**
   * Códigos de módulos activos de una empresa
   * (para validación de dependencias entre módulos)
   */
  async findCodigosActivosEmpresa(id_empresa) {
    const sql = `
      SELECT ms.codigo
      FROM empresa_modulos em
      JOIN modulos_sistema ms ON ms.id_modulo_sistema = em.id_modulo_sistema
      WHERE em.id_empresa = :eid AND em.activo = 1 AND ms.activo = 1
    `
    const rows = await getSequelize().query(sql, { replacements: { eid: id_empresa }, type: QueryTypes.SELECT })
    return rows.map(r => r.codigo)
  }
```

### 2.2 Edit `PaqueteModuloService.js`

**Import nuevo** (tras la línea 4, `import { DbHelper } ...`):

```js
import { validarActivacion, validarPaqueteCompleto } from '../../licencia/services/ModuleDependencyService.js'
```

**A. `agregarModulos`** — insertar entre `const nuevos = moduloIds.filter(...)` (línea 121) y `if (nuevos.length > 0) {` (línea 123):

```js
      // Dependencias entre módulos: estado resultante del paquete debe ser completo
      const resultIds = [...new Set([...moduloIds, ...existingIds])]
      const resultCodigos = await this.repository.getModulosSistemaCodigos(resultIds)
      validarPaqueteCompleto([...resultCodigos.values()])
```

**B. `quitarModulo`** — insertar después del `if (!paquete) throw ...` (línea 138) y antes de `await DbHelper.withTransaction` (línea 140):

```js
      // Dependencias entre módulos: restantes del paquete deben cerrar deps
      const restantes = (await this.repository.findModulosByPaquete(id_paquete))
        .filter(m => m.id_modulo_sistema !== id_modulo_sistema)
        .map(m => m.codigo)
        .filter(Boolean)
      validarPaqueteCompleto(restantes)
```

**C. `reemplazarModulos`** — insertar después de `await this._validarModulosAsignables(modulos)` (línea 153) y antes de `const moduloIds = ...` (línea 155):

```js
      // Dependencias entre módulos: el nuevo set debe cerrar deps
      const codigosMap = await this.repository.getModulosSistemaCodigos(modulos.map(m => m.id_modulo_sistema))
      validarPaqueteCompleto([...codigosMap.values()])
```

**D. `aplicarAEmpresa`** — insertar después de `const moduloMap = await this.repository.getModulosSistemaCodigos(moduloIds)` (línea 188) y antes de `const toInsert = []` (línea 190):

```js
      // Dependencias entre módulos: paquete ∪ activos de la empresa deben cubrir deps
      const actualesEmpresa = await this.repository.findCodigosActivosEmpresa(id_empresa)
      validarActivacion(actualesEmpresa, [...moduloMap.values()])
```

### 2.3 Edit `PaqueteModuloService.test.js`

En el `repository` del primer describe (líneas 24-31), agregar al objeto:

```js
    findCodigosActivosEmpresa: jest.fn()
```

En el `beforeEach` (tras `repository.registrarHistoricoEmpresaPaquete.mockResolvedValue()`), agregar:

```js
    repository.findCodigosActivosEmpresa.mockResolvedValue([])
```

Al final del archivo, agregar describe nuevo:

```js
describe('PaqueteModuloService.aplicarAEmpresa — dependencias entre módulos', () => {
  let service
  const repository = {
    findById: jest.fn(),
    findEmpresaById: jest.fn(),
    findModulosByPaquete: jest.fn(),
    getModulosSistemaCodigos: jest.fn(),
    aplicarModulosAEmpresa: jest.fn(),
    registrarHistoricoEmpresaPaquete: jest.fn(),
    findCodigosActivosEmpresa: jest.fn()
  }
  const licenciaService = { recalcularModulosEmpresa: jest.fn() }

  beforeEach(() => {
    jest.clearAllMocks()
    mockSequelize.transaction.mockResolvedValue(mockTransaction)
    service = new PaqueteModuloService(repository, licenciaService)
    repository.findById.mockResolvedValue({ id_paquete: 1, clave: 'PK', activo: true })
    repository.findEmpresaById.mockResolvedValue({ id_empresa: 2, activo: true })
    repository.registrarHistoricoEmpresaPaquete.mockResolvedValue()
    licenciaService.recalcularModulosEmpresa.mockResolvedValue({ success: true })
  })

  it('rechaza paquete que activa PRODUCCION sin deps en paquete ni empresa (ValidationError)', async () => {
    repository.findModulosByPaquete.mockResolvedValue([{ id_modulo_sistema: 9 }])
    repository.getModulosSistemaCodigos.mockResolvedValue(new Map([[9, 'PRODUCCION']]))
    repository.findCodigosActivosEmpresa.mockResolvedValue([])
    repository.aplicarModulosAEmpresa.mockResolvedValue()

    await expect(service.aplicarAEmpresa(1, 2, { userId: 1 }))
      .rejects.toThrow("Para activar 'PRODUCCION' primero activa: ASISTENCIA, DISPOSITIVOS")

    expect(repository.aplicarModulosAEmpresa).not.toHaveBeenCalled()
    expect(mockSequelize.transaction).not.toHaveBeenCalled()
  })

  it('acepta si la empresa ya tiene las dependencias activas', async () => {
    repository.findModulosByPaquete.mockResolvedValue([{ id_modulo_sistema: 9 }])
    repository.getModulosSistemaCodigos.mockResolvedValue(new Map([[9, 'PRODUCCION']]))
    repository.findCodigosActivosEmpresa.mockResolvedValue(['ASISTENCIA', 'DISPOSITIVOS'])
    repository.aplicarModulosAEmpresa.mockResolvedValue()

    const result = await service.aplicarAEmpresa(1, 2, { userId: 1 })
    expect(result.paquete).toBe('PK')
    expect(repository.aplicarModulosAEmpresa).toHaveBeenCalledTimes(1)
  })
})
```

Nota: `mockTransaction` y `mockSequelize` ya existen a nivel de archivo (líneas 3-7) y son visibles por el describe nuevo.

### 2.4 Edit `PaqueteModuloService.test.mjs`

En `mockRepository` (líneas 49-57 — el objeto que ya declara `findById`, `findModulosByPaquete`, etc.), agregar solo los métodos faltantes:

```js
    getModulosSistemaCodigos: jest.fn(),
    findCodigosActivosEmpresa: jest.fn()
```

(`findModulosByPaquete` ya existe en el objeto — línea 54 — no duplicar.)

En el `beforeEach` (líneas 62-65, tras `service = new PaqueteModuloService(...)`), agregar defaults deterministas:

```js
    mockRepository.findModulosByPaquete.mockResolvedValue([])
    mockRepository.getModulosSistemaCodigos.mockResolvedValue(new Map())
    mockRepository.findCodigosActivosEmpresa.mockResolvedValue([])
```

(`jest.clearAllMocks()` limpia calls, no implementaciones — los defaults del beforeEach se aplican salvo que un test los pise.)

Al final del archivo (antes del cierre del último `describe`, o como describe hermano al final), agregar:

```js
  describe('dependencias entre módulos', () => {
    it('agregarModulos: rechaza set incompleto (PRODUCCION sin ASISTENCIA/DISPOSITIVOS)', async () => {
      mockRepository.findById.mockResolvedValue({ id_paquete: 1, clave: 'PACK-A' })
      mockRepository.validarModulosAsignables.mockResolvedValueOnce([])
      mockRepository.getModulosSistemaCodigos.mockResolvedValue(new Map([[9, 'PRODUCCION']]))

      await expect(service.agregarModulos(1, [{ id_modulo_sistema: 9 }]))
        .rejects.toThrow('El paquete debe incluir: ASISTENCIA, DISPOSITIVOS (requeridos por PRODUCCION)')

      expect(mockRepository.addModulos).not.toHaveBeenCalled()
    })

    it('agregarModulos: acepta set completo (ASISTENCIA + DISPOSITIVOS + PRODUCCION)', async () => {
      mockRepository.findById.mockResolvedValue({ id_paquete: 1, clave: 'PACK-A' })
      mockRepository.validarModulosAsignables.mockResolvedValueOnce([])
      mockRepository.getModulosSistemaCodigos.mockResolvedValue(new Map([
        [7, 'ASISTENCIA'], [8, 'DISPOSITIVOS'], [9, 'PRODUCCION']
      ]))

      const result = await service.agregarModulos(1, [
        { id_modulo_sistema: 7 }, { id_modulo_sistema: 8 }, { id_modulo_sistema: 9 }
      ])

      expect(result.paquete).toBe(1)
      expect(result.agregados).toBe(3)
    })

    it('quitarModulo: rechaza quitar DISPOSITIVOS con ASISTENCIA en el paquete', async () => {
      mockRepository.findById.mockResolvedValue({ id_paquete: 1, clave: 'PACK-A' })
      mockRepository.findModulosByPaquete.mockResolvedValue([
        { id_modulo_sistema: 7, codigo: 'ASISTENCIA' },
        { id_modulo_sistema: 8, codigo: 'DISPOSITIVOS' }
      ])

      await expect(service.quitarModulo(1, 8))
        .rejects.toThrow("No se puede desactivar 'DISPOSITIVOS' porque 'ASISTENCIA' depende de él")

      expect(mockRepository.removeModulo).not.toHaveBeenCalled()
    })

    it('reemplazarModulos: rechaza set incompleto', async () => {
      mockRepository.findById.mockResolvedValue({ id_paquete: 1, clave: 'PACK-A' })
      mockRepository.validarModulosAsignables.mockResolvedValueOnce([])
      mockRepository.getModulosSistemaCodigos.mockResolvedValue(new Map([[7, 'ASISTENCIA']]))

      await expect(service.reemplazarModulos(1, [{ id_modulo_sistema: 7 }]))
        .rejects.toThrow('El paquete debe incluir: DISPOSITIVOS (requeridos por ASISTENCIA)')

      expect(mockRepository.clearModulos).not.toHaveBeenCalled()
    })
  })
```

(Insertar como describe hermano dentro del describe raíz `describe('PaqueteModuloService — ...')` existente — el que declara `service`, `mockRepository`, `mockLicenciaService` — justo antes de su cierre en la línea 163.)

### Steps

1. Aplicar ediciones 2.1-2.4.
2. Ejecutar:

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/modules/paquetes-modulos/test --runInBand --forceExit
```

Esperado: todos pasan (suite existente + 6 nuevos tests: 2 aplicarAEmpresa + 4 dependencias).

3. Commit:

```
feat(paquetes-modulos): validar dependencias entre módulos en CRUD y aplicarAEmpresa

agregarModulos/quitarModulo/reemplazarModulos exigen cierre de dependencias
(validarPaqueteCompleto); aplicarAEmpresa exige deps cubiertas por
paquete ∪ activos de la empresa (validarActivacion + findCodigosActivosEmpresa).
```

### Interfaces touched

- `PaqueteModuloRepository.findCodigosActivosEmpresa(id_empresa): Promise<string[]>` — NUEVO
- `PaqueteModuloService.agregarModulos/quitarModulo/reemplazarModulos/aplicarAEmpresa` — misma signature; pueden lanzar `ValidationError` 400

---

## Task 3 — Cablear `CorporativoModuleService.toggleModuloEmpresa` + extender tests

**Archivos:**
- Edit: `src/modules/master/services/CorporativoModuleService.js`
- Edit: `src/modules/master/test/CorporativoModuleService.test.js`

### 3.1 Edit `CorporativoModuleService.js`

**Import nuevo** (tras línea 5, `import { DbHelper } ...`):

```js
import { validarActivacion, validarDesactivacion } from '../../licencia/services/ModuleDependencyService.js'
```

**Inserción** — entre el cierre del bloque de validación ITEM_DESTAJO/PRECIO_DESTAJO (línea 239: `}` del `if (activo && ['ITEM_DESTAJO'...])`) y `if (this.repository?.toggleModuloEmpresa) {` (línea 241):

```js
    // Dependencias entre módulos SaaS — solo delta de la operación
    const [depsRow] = await getSequelize().query(`
      SELECT COALESCE(json_agg(ms.codigo), '[]'::json) AS codigos
      FROM empresa_modulos em
      JOIN modulos_sistema ms ON ms.id_modulo_sistema = em.id_modulo_sistema
      WHERE em.id_empresa = :eid AND em.activo = 1 AND ms.activo = 1
    `, { replacements: { eid: id_empresa }, type: QueryTypes.SELECT })
    const actuales = depsRow?.codigos || []
    if (activo) {
      validarActivacion(actuales, [moduloCodigo])
    } else {
      validarDesactivacion(actuales, [moduloCodigo])
    }
```

Nota: posición elegida deliberadamente — después de todos los chequeos existentes (gobernanza, NOMINA_FISCAL, tipo_sector) y antes de AMBOS caminos de escritura (repository inyectado o query directa), tal como exige la spec (punto C).

### 3.2 Edit `CorporativoModuleService.test.js`

Al final del `describe('toggleModuloEmpresa')` (antes de su cierre en la línea 212), agregar:

```js
    it('dependencias: activar ASISTENCIA sin DISPOSITIVOS → ValidationError', async () => {
      mockRepository.findEmpresaWithModulos.mockResolvedValue({
        id_empresa: 1, id_corporativo: 1, modulos: []
      })
      mockSequelizeQuery.mockImplementation((sql) => {
        if (sql.includes('json_agg(ms.codigo)')) {
          return Promise.resolve([{ codigos: [] }])
        }
        if (sql.includes('FROM modulos_sistema') && sql.includes('codigo')) {
          return Promise.resolve([{ saas_categoria: 'OPERACION', gobernanza: false }])
        }
        return Promise.resolve([])
      })

      await expect(service.toggleModuloEmpresa(1, 'ASISTENCIA', true, 1, { userId: 1, userContext: { id_corporativo: 1 } }))
        .rejects.toThrow("Para activar 'ASISTENCIA' primero activa: DISPOSITIVOS")

      expect(mockRepository.toggleModuloEmpresa).not.toHaveBeenCalled()
    })

    it('dependencias: activar ASISTENCIA con DISPOSITIVOS ya activo → OK', async () => {
      mockRepository.findEmpresaWithModulos.mockResolvedValue({
        id_empresa: 1, id_corporativo: 1, modulos: [{ codigo: 'DISPOSITIVOS' }]
      })
      mockSequelizeQuery.mockImplementation((sql) => {
        if (sql.includes('json_agg(ms.codigo)')) {
          return Promise.resolve([{ codigos: ['DISPOSITIVOS'] }])
        }
        if (sql.includes('FROM modulos_sistema') && sql.includes('codigo')) {
          return Promise.resolve([{ saas_categoria: 'OPERACION', gobernanza: false }])
        }
        return Promise.resolve([])
      })
      mockRepository.toggleModuloEmpresa.mockResolvedValue({ codigo: 'ASISTENCIA', activo: true })

      const result = await service.toggleModuloEmpresa(1, 'ASISTENCIA', true, 1, { userId: 1, userContext: { id_corporativo: 1 } })
      expect(result.activo).toBe(true)
    })

    it('dependencias: desactivar DISPOSITIVOS con ASISTENCIA activa → ValidationError', async () => {
      mockRepository.findEmpresaWithModulos.mockResolvedValue({
        id_empresa: 1, id_corporativo: 1, modulos: [{ codigo: 'ASISTENCIA' }, { codigo: 'DISPOSITIVOS' }]
      })
      mockSequelizeQuery.mockImplementation((sql) => {
        if (sql.includes('json_agg(ms.codigo)')) {
          return Promise.resolve([{ codigos: ['ASISTENCIA', 'DISPOSITIVOS'] }])
        }
        if (sql.includes('FROM modulos_sistema') && sql.includes('codigo')) {
          return Promise.resolve([{ saas_categoria: 'OPERACION', gobernanza: false }])
        }
        return Promise.resolve([])
      })

      await expect(service.toggleModuloEmpresa(1, 'DISPOSITIVOS', false, 1, { userId: 1, userContext: { id_corporativo: 1 } }))
        .rejects.toThrow("No se puede desactivar 'DISPOSITIVOS' porque 'ASISTENCIA' depende de él")

      expect(mockRepository.toggleModuloEmpresa).not.toHaveBeenCalled()
    })

    it('dependencias: desactivar DISPOSITIVOS sin dependientes → OK', async () => {
      mockRepository.findEmpresaWithModulos.mockResolvedValue({
        id_empresa: 1, id_corporativo: 1, modulos: [{ codigo: 'DISPOSITIVOS' }]
      })
      mockSequelizeQuery.mockImplementation((sql) => {
        if (sql.includes('json_agg(ms.codigo)')) {
          return Promise.resolve([{ codigos: ['DISPOSITIVOS'] }])
        }
        if (sql.includes('FROM modulos_sistema') && sql.includes('codigo')) {
          return Promise.resolve([{ saas_categoria: 'OPERACION', gobernanza: false }])
        }
        return Promise.resolve([])
      })
      mockRepository.toggleModuloEmpresa.mockResolvedValue({ codigo: 'DISPOSITIVOS', activo: false })

      const result = await service.toggleModuloEmpresa(1, 'DISPOSITIVOS', false, 1, { userId: 1, userContext: { id_corporativo: 1 } })
      expect(result.activo).toBe(false)
    })
```

### Steps

1. Aplicar ediciones 3.1 y 3.2.
2. Ejecutar:

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/modules/master/test/CorporativoModuleService.test.js --runInBand --forceExit
```

Esperado: suite existente (16 tests) + 4 nuevos = 20/20 pasan. Ningún test existente debe fallar: los existentes activan `EMPLEADOS` (sin deps → `validarActivacion([], ['EMPLEADOS'])` pasa) o lanzan errores ANTES de la nueva inserción (gobernanza, NOMINA_FISCAL, tipo_sector).

3. Commit:

```
feat(master): dependencias entre módulos en toggleModuloEmpresa

Activar exige deps activas (validarActivacion); desactivar bloquea si un
activo restante depende del módulo (validarDesactivacion). Delta-only:
estado pre-existente roto no bloquea operaciones no relacionadas.
```

### Interfaces touched

- `CorporativoModuleService.toggleModuloEmpresa(id_empresa, moduloCodigo, activo, masterId, _logContext)` — misma signature; puede lanzar `ValidationError` 400

---

## Task 4 — Migración 260 + docs + suites completas

**Archivos:**
- Create: `sql/migrations/260-modulo-dependencias-dispositivos.sql`
- Edit: `src/modules/paquetes-modulos/README.md` (append sección al final)
- Edit: `docs/11-REGLAS-DE-NEGOCIO.md` (append sección 11 al final)

### 4.1 Create `sql/migrations/260-modulo-dependencias-dispositivos.sql`

```sql
-- Migración 260: Reglas de dependencia entre módulos SaaS
-- ASISTENCIA requiere DISPOSITIVOS; PRODUCCION requiere ASISTENCIA + DISPOSITIVOS.
-- Fuente de verdad en código: src/modules/licencia/services/ModuleDependencyService.js
-- Fecha: 2026-10-11

-- (a) Paquete BASICO (mig 052) incluía ASISTENCIA+PRODUCCION sin DISPOSITIVOS — corregir seed
INSERT INTO paquetes_modulos_items (id_paquete, id_modulo_sistema, activo)
SELECT p.id_paquete, ms.id_modulo_sistema, 1
FROM paquetes_modulos p, modulos_sistema ms
WHERE p.clave = 'BASICO' AND ms.codigo = 'DISPOSITIVOS'
ON CONFLICT (id_paquete, id_modulo_sistema) DO NOTHING;

-- (b1) Empresas con ASISTENCIA o PRODUCCION activo y sin DISPOSITIVOS activo → activar DISPOSITIVOS
INSERT INTO empresa_modulos (id_empresa, id_modulo_sistema, activo, origen)
SELECT DISTINCT em.id_empresa, disp.id_modulo_sistema, 1, 'auto-dependencia'
FROM empresa_modulos em
JOIN modulos_sistema ms ON ms.id_modulo_sistema = em.id_modulo_sistema
CROSS JOIN modulos_sistema disp ON disp.codigo = 'DISPOSITIVOS'
WHERE em.activo = 1 AND ms.codigo IN ('ASISTENCIA', 'PRODUCCION')
  AND NOT EXISTS (
    SELECT 1 FROM empresa_modulos d
    WHERE d.id_empresa = em.id_empresa
      AND d.id_modulo_sistema = disp.id_modulo_sistema
      AND d.activo = 1
  )
ON CONFLICT (id_empresa, id_modulo_sistema) DO UPDATE SET
  activo = 1,
  origen = 'auto-dependencia';

-- (b2) Empresas con PRODUCCION activo y sin ASISTENCIA activo → activar ASISTENCIA
INSERT INTO empresa_modulos (id_empresa, id_modulo_sistema, activo, origen)
SELECT DISTINCT em.id_empresa, asis.id_modulo_sistema, 1, 'auto-dependencia'
FROM empresa_modulos em
JOIN modulos_sistema ms ON ms.id_modulo_sistema = em.id_modulo_sistema
CROSS JOIN modulos_sistema asis ON asis.codigo = 'ASISTENCIA'
WHERE em.activo = 1 AND ms.codigo = 'PRODUCCION'
  AND NOT EXISTS (
    SELECT 1 FROM empresa_modulos a
    WHERE a.id_empresa = em.id_empresa
      AND a.id_modulo_sistema = asis.id_modulo_sistema
      AND a.activo = 1
  )
ON CONFLICT (id_empresa, id_modulo_sistema) DO UPDATE SET
  activo = 1,
  origen = 'auto-dependencia';

-- (c) Verificación
DO $$
DECLARE
  v_items_basico INT;
  v_rotas INT;
BEGIN
  SELECT COUNT(*) INTO v_items_basico
  FROM paquetes_modulos_items pmi
  JOIN paquetes_modulos p ON p.id_paquete = pmi.id_paquete
  JOIN modulos_sistema ms ON ms.id_modulo_sistema = pmi.id_modulo_sistema
  WHERE p.clave = 'BASICO' AND pmi.activo = 1 AND ms.codigo = 'DISPOSITIVOS';

  SELECT COUNT(*) INTO v_rotas
  FROM empresa_modulos em
  JOIN modulos_sistema ms ON ms.id_modulo_sistema = em.id_modulo_sistema
  WHERE em.activo = 1 AND ms.codigo = 'PRODUCCION'
    AND NOT EXISTS (
      SELECT 1 FROM empresa_modulos a
      JOIN modulos_sistema am ON am.id_modulo_sistema = a.id_modulo_sistema
      WHERE a.id_empresa = em.id_empresa AND a.activo = 1 AND am.codigo = 'ASISTENCIA'
    );

  IF v_items_basico = 0 THEN
    RAISE EXCEPTION 'Migración 260: paquete BASICO sigue sin DISPOSITIVOS';
  END IF;
  IF v_rotas > 0 THEN
    RAISE EXCEPTION 'Migración 260: % empresa(s) aún con PRODUCCION sin ASISTENCIA', v_rotas;
  END IF;
  RAISE NOTICE '═══════════════════════════════════════════════════════════';
  RAISE NOTICE '  Migración 260 completada exitosamente';
  RAISE NOTICE '  • BASICO incluye DISPOSITIVOS';
  RAISE NOTICE '  • Empresas rotas reparadas (origen = auto-dependencia)';
  RAISE NOTICE '═══════════════════════════════════════════════════════════';
END $$;
```

Constraints verificados en BD:
- `paquetes_modulos_items UNIQUE (id_paquete, id_modulo_sistema)` (mig 052, línea 30) → `ON CONFLICT` válido.
- `empresa_modulos UNIQUE (id_empresa, id_modulo_sistema)` (schema `empresa_modulos.js:60` + mig 018) → `ON CONFLICT` válido.
- `empresa_modulos.origen` existe (columna usada por `aplicarModulosAEmpresa`).

### 4.2 Edit `src/modules/paquetes-modulos/README.md`

Append al final del archivo (después de la línea 70):

```markdown
## Reglas de dependencia entre módulos

Algunos módulos SaaS solo operan si sus dependientes están activos:

| Módulo | Requiere | Motivo |
|--------|----------|--------|
| `ASISTENCIA` | `DISPOSITIVOS` | Check-in del empleado vía tablet/terminal IoT |
| `PRODUCCION` | `ASISTENCIA`, `DISPOSITIVOS` | Producción se registra vía dispositivo y exige asistencia previa |

Fuente de verdad: `src/modules/licencia/services/ModuleDependencyService.js` (`MODULO_DEPENDENCIAS`).

Enforcement:

- **CRUD de paquetes** (`agregarModulos`/`reemplazarModulos`/`quitarModulo`): el conjunto resultante del paquete debe cerrar todas las dependencias (`validarPaqueteCompleto`). Ej.: incluir `PRODUCCION` exige incluir también `ASISTENCIA` y `DISPOSITIVOS`.
- **Aplicar paquete a empresa** (`aplicarAEmpresa`): las dependencias deben estar cubiertas por `paquete ∪ módulos activos de la empresa` (`validarActivacion`).
- **Toggle manual** (`PUT /api/master/empresas/:id/modulos`): activar exige dependencias ya activas; desactivar se rechaza si un módulo activo restante depende del que se quita.
- Sin cascada automática: rechazo explícito HTTP 400; el usuario activa/desactiva en orden.

Validación solo sobre el **delta** de la operación: un estado pre-existente roto no bloquea operaciones no relacionadas.
```

### 4.3 Edit `docs/11-REGLAS-DE-NEGOCIO.md`

Append al final del archivo (después de la sección 10, línea 189):

```markdown
## 11. Dependencias entre módulos SaaS

Fuente de verdad en código: `src/modules/licencia/services/ModuleDependencyService.js` (`MODULO_DEPENDENCIAS`). No es trigger PL/pgSQL — es validación de servicio (aplicación), documentada aquí por ser regla de negocio dura que cambia con deploy.

| Módulo | Requiere | Enforcement |
|--------|----------|-------------|
| `ASISTENCIA` | `DISPOSITIVOS` | `validarActivacion`/`validarDesactivacion` en `CorporativoModuleService.toggleModuloEmpresa`; `validarPaqueteCompleto` en CRUD de paquetes (`PaqueteModuloService.agregarModulos`/`quitarModulo`/`reemplazarModulos`); `validarActivacion` en `PaqueteModuloService.aplicarAEmpresa` |
| `PRODUCCION` | `ASISTENCIA`, `DISPOSITIVOS` | ídem |

Reglas:

- Validación **solo sobre el delta** de la operación: estado pre-existente roto no bloquea operaciones no relacionadas.
- Sin cascada automática: rechazo explícito HTTP 400 (`ValidationError`) con mensaje indicando qué activar primero.
- Migración **260-modulo-dependencias-dispositivos.sql** reparó el paquete BASICO (+= DISPOSITIVOS, seed 052 inconsistente) y empresas con estados rotos de pruebas (`origen = 'auto-dependencia'`).
```

### 4.4 Aplicar migración

```powershell
npm run migrate
```

(Si el runner apunta a BD Docker por defecto y se necesita la local: `$env:DB_HOST='localhost'; $env:DB_PORT='5433'; npm run migrate` — verificar con `npm run migrate:status` que 260 queda registrada y sin pendientes.)

Verificación manual tras aplicar:

```powershell
node --env-file=.env --input-type=module -e "import('./src/db/DatabaseConnection.mjs').then(async ({getSequelize}) => { const rows = await getSequelize().query(\"SELECT p.clave, ms.codigo FROM paquetes_modulos_items pmi JOIN paquetes_modulos p ON p.id_paquete=pmi.id_paquete JOIN modulos_sistema ms ON ms.id_modulo_sistema=pmi.id_modulo_sistema WHERE p.clave='BASICO' AND pmi.activo=1 ORDER BY ms.codigo\", { type: 'SELECT' }); console.log(rows); process.exit(0) })"
```

Esperado: `DISPOSITIVOS` presente en BASICO.

### 4.5 Suites completas + gates

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js src/modules/licencia/test/ModuleDependencyService.test.js src/modules/paquetes-modulos/test src/modules/master/test/CorporativoModuleService.test.js --runInBand --forceExit
```

Luego suite unitaria completa:

```powershell
node --env-file=.env.test --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --forceExit
```

Esperado: sin regresiones (baseline ~2090+ tests; los tests existentes que activan EMPLEADOS/others sin deps pasan porque esas claves no están en `MODULO_DEPENDENCIAS`).

Lint + docs:

```powershell
npm run lint
npm run sync:docs
```

Ambos en 0 errores.

4. Commit:

```
chore: migración 260 dependencias módulos + docs reglas negocio

Migración 260: BASICO += DISPOSITIVOS (seed 052 inconsistente) + repara
empresas rotas de pruebas (origen=auto-dependencia). Docs: README
paquetes-modulos + docs/11-REGLAS-DE-NEGOCIO sección 11.
```

---

## Qué NO hacer (guardrails)

- NO tocar `ModuleConfigService.js` ni su motor required/forbidden.
- NO tocar `LicenciaService.recalcularModulosEmpresa` ni `recalcularModulosEmpresa` paths.
- NO implementar cascada automática al desactivar (rechazada en brainstorming).
- NO crear tabla de dependencias (constante en código, YAGNI).
- NO agregar validación en `aplicarPaqueteAEmpresa` de `CorporativoModuleService` (camino delegado al repository con transaction — fuera de alcance aprobado; el endpoint maestro de paquetes pasa por `PaqueteModuloService.aplicarAEmpresa`).
- NO tocar frontend (400 se muestran vía interceptor/toast existente).
- NO tocar seeds existentes más allá de BASICO via migración 260.
- NO usar prefijos `mezclas/` en imports.
- NO `jsonwebtoken`, `src/models/`, `BaseValidator`.

## Criterios de aceptación globales

1. Activar `ASISTENCIA` sin `DISPOSITIVOS` → 400 con mensaje exacto.
2. Activar `PRODUCCION` sin `ASISTENCIA`/`DISPOSITIVOS` → 400 con mensaje exacto.
3. Desactivar `DISPOSITIVOS` con `ASISTENCIA` activa → 400 con mensaje exacto.
4. Paquete con `PRODUCCION` sin dependencias → 400 en `agregarModulos`/`reemplazarModulos`.
5. `aplicarAEmpresa` con deps no cubiertas → 400, sin transacción abierta.
6. Operaciones no relacionadas (EMPLEADOS, etc.) → sin cambios de comportamiento; suites verdes.
7. Migración 260 aplicada y registrada; BASICO contiene DISPOSITIVOS.
8. `npm run lint` y `npm run sync:docs` en 0.
