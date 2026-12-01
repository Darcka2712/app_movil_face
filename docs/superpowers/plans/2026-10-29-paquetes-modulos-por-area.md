# Paquetes de módulos por área funcional — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Asignar módulos SaaS por paquetes funcionales editables, con configuración de tipo de nómina y tipos de sector, sin depender de toggles individuales en el tab Empresas.

**Architecture:** `empresa_modulos` sigue siendo la fuente runtime. `paquetes_modulos` es una plantilla de módulos; `tipo_nomina` y `tipos_sector` ajustan el resultado con `ModuleConfigService`. La aplicación de paquete se unifica en un solo camino transaccional: guardar configuración → aplicar paquete → recalcular → registrar historial.

**Tech Stack:** Node.js ESM, Express, PostgreSQL 17, Sequelize 6, Zod, React 19, TypeScript, Vite, TanStack Query, Playwright, Jest.

**Spec:** este documento, sección “Contexto y decisiones”.

## Contexto y decisiones

### Estado actual auditado

- `empresa_modulos` es la única fuente runtime de módulos.
- `paquetes_modulos` + `paquetes_modulos_items` son plantillas; `empresa_paquete` es historial.
- `PaqueteModuloService.aplicarAEmpresa()` valida dependencias, copia módulos, recalcula y registra historial.
- `PaqueteModuloController.aplicarAEmpresa()` llama al servicio con los argumentos invertidos:
  - esperado: `(id_paquete, id_empresa, logContext)`
  - actual: `(id_empresa, req.params.id, logContext)`
- `CorporativoMasterRepository.createEmpresa()` aplica el paquete copiando items, sin validar dependencias, sin recalcular y sin `origen='paquete'`.
- El modal de paquetes permite seleccionar módulos, pero al crear no los envía; al editar tampoco reemplaza la composición.
- El alta de empresa solo envía `id_paquete`; no envía `tipo_nomina` ni `tipos_sector`.
- `empresas.tipos_sector` nace con `{AGRICOLA, PROCESO}`. `ModuleConfigService` aplica reglas de sector sin comprobar áreas de producción.
- Configurar sectores exige al menos un área de producción, lo que bloquea el flujo “crear empresa → paquete Producción → configurar sector”.
- `BASICO` incluye `PRODUCCION` y `ASISTENCIA` sin `DISPOSITIVOS`; es inválido bajo las dependencias actuales.
- El filtro de gobernanza usa `'MASTER'` en singular en algunos queries; la categoría real es `'MASTERS'`.
- El contador de áreas de producción del tab Empresas está hardcodeado a 0.

### Decisiones aprobadas

- Paquete = plantilla editable que preselecciona módulos; no es bloque cerrado.
- `BASE` automático para toda empresa.
- Paquetes funcionales adicionales: `ASISTENCIA`, `PRODUCCION`, `NOMINA`.
- Un solo paquete `NOMINA`; `tipo_nomina` agrega o quita módulos fiscales.
- Los módulos de sector se agregan por `tipos_sector`, no se fijan en el paquete Producción.
- Editar un paquete no propaga a empresas existentes. Reaplicación explícita con diff.
- Toggles individuales quedan en “Ajustes avanzados”, no desaparecen.
- Alta de empresa acepta varios paquetes (`ids_paquetes`), no solo uno.

### Catálogo objetivo

| Paquete | Módulos |
|---|---|
| `BASE` | `USUARIOS`, `ROLES`, `MIS_PERMISOS`, `EMPLEADOS`, `AREAS_ADMIN`, `CATALOGOS`, `REPORTES_BASICOS`, `AUDITORIA_LOGS` |
| `ASISTENCIA` | `DISPOSITIVOS`, `ASISTENCIA` |
| `PRODUCCION` | `DISPOSITIVOS`, `ASISTENCIA`, `AREAS_PRODUCCION`, `PRODUCCION` |
| `NOMINA` | `PRENOMINA` + módulos de entrada que confirme negocio |

Reglas que no se duplican en paquetes:

- `PRENOMINA`: requiere `PRENOMINA`; prohíbe `NOMINA_FISCAL`, `DATOS_FISCALES`, `DATOS_FISCALES_EMPLEADO`.
- `NOMINA_FISCAL`: requiere `PRENOMINA`, `NOMINA_FISCAL`, `DATOS_FISCALES`, `DATOS_FISCALES_EMPLEADO`.
- `AGRICOLA`: requiere `CULTIVOS`, `VARIEDADES`.
- `PROCESO`: requiere `ITEM_DESTAJO`, `PRECIO_DESTAJO`.
- `PECUARIO`, `FORESTAL`, `ACUICOLA`: sin requisitos actuales.

## Global Constraints

- No usar `mezclas/`, `src/models/`, `BaseValidator`, `jsonwebtoken`.
- Rutas canónicas: `src/modules/{mod}/`, `src/schema/`, `sql/migrations/`, `frontend-v2/`.
- Auth con `jose`; env con `envs.VAR`; errores con `CustomError`.
- Transacciones con `DbHelper.withTransaction()`.
- `empresa_modulos` es la única fuente runtime.
- No asignar módulos categoría `SISTEMA` ni RBAC `MASTERS`/`SISTEMA` a tenants.
- Soft delete con `activo = false`/`0`; no DELETE físico.
- Toda aplicación de paquete debe validar: módulos asignables, dependencias duras y requisitos de sector.
- Toda escritura de paquete + recálculo + historial debe compartir una transacción.

## Review Focus

- Empresa nueva con paquete `NOMINA` y `tipo_nomina=PRENOMINA`: no deben quedar módulos fiscales activos.
- Empresa nueva con paquete `PRODUCCION` y sin áreas: no debe recibir módulos de sector hasta que exista un área o se configure el sector.
- Empresa con `tipos_sector={AGRICOLA}`: no debe activar `ITEM_DESTAJO` ni `PRECIO_DESTAJO`.
- Paquete con `SISTEMA`/`MASTERS`: debe rechazarse al crear, editar y aplicar.
- Editar composición de paquete: no debe cambiar empresas ya asignadas; solo futuras aplicaciones.
- Aplicar paquete desde su detalle: debe usar `id_paquete` del path y `id_empresa` del body, en ese orden.

---

### Task 1: Corregir orden de aplicación de paquete

**Files:**
- Modify: `mezclas/src/modules/paquetes-modulos/controllers/PaqueteModuloController.js:53-58`
- Create: `mezclas/src/modules/paquetes-modulos/test/PaqueteModuloController.test.js`

**Interfaces:**
- Consumes: `PaqueteModuloService.aplicarAEmpresa(id_paquete, id_empresa, logContext)`
- Produces: controller que pasa `Number(req.params.id)` como primer argumento e `id_empresa` como segundo.

- [x] **Step 1: Escribir test que falla**

```js
import { jest } from '@jest/globals'
import { PaqueteModuloController } from '../controllers/PaqueteModuloController.js'

describe('PaqueteModuloController.aplicarAEmpresa', () => {
  it('pasa id_paquete antes de id_empresa al service', async () => {
    const service = { aplicarAEmpresa: jest.fn().mockResolvedValue({ applied: 1 }) }
    const controller = new PaqueteModuloController(service)
    const req = {
      params: { id: '10' },
      body: { id_empresa: 20 },
      user: { id: 1, nombre: 'Master' },
      logger: { info: jest.fn(), error: jest.fn() },
      correlationId: 'test',
      scope: {}
    }
    const res = { json: jest.fn() }

    await controller.aplicarAEmpresa(req, res)

    expect(service.aplicarAEmpresa).toHaveBeenCalledWith(10, 20, expect.any(Object))
    expect(res.json).toHaveBeenCalledWith({ success: true, data: { applied: 1 } })
  })
})
```

- [ ] **Step 2: Ejecutar test y verificar que falla**

Run: `cd mezclas && npm test -- PaqueteModuloController.test.js`
Expected: FAIL; el servicio recibe `(20, '10', ...)`.

- [x] **Step 3: Corregir el controlador**

```js
const result = await this.service.aplicarAEmpresa(Number(req.params.id), id_empresa, _logContext)
```

- [x] **Step 4: Ejecutar test y verificar que pasa**

Run: `cd mezclas && npm test -- PaqueteModuloController.test.js`
Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add mezclas/src/modules/paquetes-modulos/controllers/PaqueteModuloController.js mezclas/src/modules/paquetes-modulos/test/PaqueteModuloController.test.js
git commit -m "fix(paquetes): pass package id before company id"
```

---

### Task 2: Persistir módulos al crear y editar paquete

**Files:**
- Modify: `frontend-v2/src/modules/paquetes-modulos/components/PaqueteModuloModal.tsx`
- Test: `frontend-v2/tests/e2e/paquetes-modulos.spec.ts` (nuevo)

**Interfaces:**
- Consumes: `POST /paquetes-modulos` → `{ data: { id_paquete } }`
- Consumes: `PUT /paquetes-modulos/:id/modulos` con `{ modulos: [{ id_modulo_sistema }] }`
- Produces: paquete creado con exactamente los módulos seleccionados; edición reemplaza la composición.

- [x] **Step 1: Escribir test e2e que falla**

Crear paquete `ASISTENCIA_TEST` con `DISPOSITIVOS` y `ASISTENCIA`; interceptar `POST /paquetes-modulos` y `PUT /paquetes-modulos/99/modulos`; esperar que el body del PUT tenga ambos módulos.

- [ ] **Step 2: Ejecutar test y verificar que falla**

Run: `cd frontend-v2 && npx playwright test tests/e2e/paquetes-modulos.spec.ts`
Expected: FAIL; el paquete creado no tiene módulos.

- [x] **Step 3: Implementar guardado de composición**

En `handleSubmit`, tras `createMutation.mutate`/`updateMutation.mutate`, en `onSuccess`:
- Obtener `id_paquete` de `data.data.id_paquete`.
- `await api.put('/paquetes-modulos/${id}/modulos', { modulos: Array.from(selectedModulos).map(id => ({ id_modulo_sistema: id })) })`.
- Invalidar `[...QUERY_KEYS.PAQUETES_MODULOS, 'detail', id]`.
- En edit, cargar el detalle si `initialData.modulos` no viene, para no reemplazar la composición con una lista vacía.
- En create, cerrar aun si el reemplazo falla para evitar duplicar el paquete; avisar que quedó sin módulos.
- En edit, cerrar solo si el reemplazo tuvo éxito.
- Mostrar `toast.error` si el reemplazo falla.

- [x] **Step 4: Ejecutar test y verificar que pasa**

Run: `cd frontend-v2 && npx playwright test tests/e2e/paquetes-modulos.spec.ts`
Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add frontend-v2/src/modules/paquetes-modulos/components/PaqueteModuloModal.tsx frontend-v2/tests/e2e/paquetes-modulos.spec.ts
git commit -m "feat(paquetes): persist selected modules on create and edit"
```

---

### Task 3: Extender alta de empresa con configuración

**Files:**
- Modify: `mezclas/src/modules/master/dto/master.schema.js:72-85`
- Modify: `mezclas/src/modules/master/repositories/CorporativoMasterRepository.js:321-382`
- Modify: `mezclas/src/modules/master/services/CorporativoEmpresaService.js:376-430`
- Test: `mezclas/src/modules/master/test/CorporativoMasterService.test.js`

**Interfaces:**
- `EmpresaCreateDTO` agrega:
  - `ids_paquetes?: number[]`
  - `tipo_nomina?: 'PRENOMINA' | 'NOMINA_FISCAL'`
  - `tipos_sector?: Array<'AGRICOLA' | 'PROCESO' | 'PECUARIO' | 'FORESTAL' | 'ACUICOLA'>`
- `createEmpresa` inserta `tipo_nomina` y `tipos_sector` antes de aplicar paquetes.
- `createEmpresa` aplica `BASE` automático + paquetes seleccionados.
- `createEmpresa` recalcula una sola vez dentro de la misma transacción.

- [x] **Step 1: Escribir test de creación con `tipo_nomina=NOMINA_FISCAL` y `tipos_sector=['AGRICOLA']`**
- [x] **Step 2: Verificar que falla**
- [x] **Step 3: Extender DTO, INSERT y orquestación**
- [x] **Step 4: Verificar que pasa**
- [x] **Step 5: Commit**

---

### Task 4: Unificar aplicación de paquetes

**Files:**
- Modify: `mezclas/src/modules/paquetes-modulos/services/PaqueteModuloService.js`
- Modify: `mezclas/src/modules/master/repositories/CorporativoMasterRepository.js`
- Modify: `mezclas/src/modules/master/services/CorporativoModuleService.js`
- Test: `mezclas/src/modules/paquetes-modulos/test/PaqueteModuloService.test.js`

**Interfaces:**
- `aplicarAEmpresa(id_paquete, id_empresa, logContext, transaction?)`
- `aplicarPaquetesAEmpresa(idsPaquetes, idEmpresa, logContext, transaction?)`
- El alta de empresa usa el mismo servicio, con transacción externa.
- Eliminar o dejar sin uso el camino duplicado de `CorporativoModuleService`.

- [x] **Step 1: Test de aplicación con transacción externa**
- [x] **Step 2: Verificar que falla**
- [x] **Step 3: Implementar método transaccional y reutilizarlo**
- [x] **Step 4: Verificar que pasa**
- [x] **Step 5: Commit**

---

### Task 5: Reglas de sector condicionadas a producción

**Files:**
- Modify: `mezclas/src/modules/licencia/services/ModuleConfigService.js:70-112`
- Modify: `mezclas/src/modules/master/services/CorporativoModuleService.js:350-400`
- Test: `mezclas/src/modules/licencia/test/ModuleConfigService.test.js`

**Interfaces:**
- Las reglas `tipo_sector` solo aplican si `areasProd > 0` o `AREAS_PRODUCCION` está activo.
- `actualizarTiposSectorEmpresa` y `asignarTipoSector` permiten configurar sectores sin área de producción; la validación de área se mueve al uso de producción.

- [x] **Step 1: Test: empresa sin áreas y `tipos_sector=['AGRICOLA']` no requiere `CULTIVOS`**
- [x] **Step 2: Verificar que falla**
- [x] **Step 3: Condicionar reglas y quitar guard de áreas**
- [x] **Step 4: Verificar que pasa**
- [x] **Step 5: Commit**

---

### Task 6: Endurecer asignabilidad de paquetes

**Files:**
- Modify: `mezclas/src/modules/paquetes-modulos/repositories/PaqueteModuloRepository.js:231-262`
- Modify: `mezclas/src/modules/master/repositories/CorporativoMasterRepository.js:388-402`
- Test: `mezclas/src/modules/paquetes-modulos/test/PaqueteModuloService.test.js`

**Interfaces:**
- Excluir `ms.categoria='SISTEMA'` y `m.categoria IN ('MASTERS','SISTEMA')` en catálogo, validación y aplicación.
- Aplicar la validación también al paquete ya existente, no solo al editarlo.

- [x] **Step 1: Test: paquete con módulo `SISTEMA` no se aplica**
- [x] **Step 2: Verificar que falla**
- [x] **Step 3: Corregir queries y validación de aplicación**
- [x] **Step 4: Verificar que pasa**
- [x] **Step 5: Commit**

---

### Task 7: Rediseñar tab Empresas y flujo de aplicación

**Files:**
- Modify: `frontend-v2/src/modules/master-corporativos/components/EmpresasTab.tsx`
- Modify: `frontend-v2/src/modules/paquetes-modulos/pages/PaqueteModuloDetailPage.tsx`
- Modify: `frontend-v2/src/modules/master-corporativos/hooks/useMasterCorporativos.ts`
- Modify: `frontend-v2/src/modules/master-corporativos/types/masterTypes.ts`
- Test: `frontend-v2/tests/e2e/paquetes-modulos.spec.ts`

**Interfaces:**
- Alta: código, nombre, `ids_paquetes`, `tipo_nomina`, `tipos_sector`, RFC.
- Fila: badges de paquetes, tipo/sector, resumen de módulos, “Aplicar paquete”.
- Aplicación: preview de módulos nuevos, ya activos y que se desactivarán por reglas.
- Toggles individuales en “Ajustes avanzados”.

- [x] **Step 1: Test e2e de alta con dos paquetes y tipo/sector**
- [ ] **Step 2: Verificar que falla**
- [x] **Step 3: Implementar UI y hooks**
- [x] **Step 4: Verificar que pasa**
- [x] **Step 5: Commit**

> **Estado:** alta con `ids_paquetes` + `tipo_nomina` + `tipos_sector` implementada y probada (e2e PASS). **Diferido** — requiere endpoints backend nuevos: badges de paquetes por fila y preview "Aplicar paquete" (nuevos/activos/que se desactivarán) necesitan un endpoint de asociación empresa→paquetes (`empresa_modulos` no guarda `id_paquete`) y un endpoint de diff. Toggles en "Ajustes avanzados" es refactor de UI que se hace junto con ese preview.

---

### Task 8: Cierre

- [x] Ejecutar unit backend: `cd mezclas && npm test` → 219 suites / 2448 tests PASS
- [x] Ejecutar integración: `cd mezclas && npm run test:integration` → 31 suites / 416 tests PASS
- [x] Ejecutar lint backend: `cd mezclas && npm run lint` → PASS
- [x] Ejecutar `cd frontend-v2 && npm run lint` → PASS
- [x] Ejecutar `cd frontend-v2 && npx tsc -b` → PASS
- [x] Ejecutar `cd frontend-v2 && npx playwright test` (spec `paquetes-modulos.spec.ts` → 2/2 PASS)
- [x] Ejecutar `cd mezclas && npm run sync:docs` → In sync: true
- [ ] Actualizar `docs/13-REGLAS-API.md`, `docs/11-REGLAS-DE-NEGOCIO.md` y `CHANGELOG.md` si aplica.

## Self-Review

- Cobertura: los 10 hallazgos de auditoría tienen tarea.
- Dependencias: Task 3 y Task 4 comparten la interfaz `aplicarPaquetesAEmpresa(idsPaquetes, idEmpresa, logContext, transaction?)`.
- Seguridad: Task 6 cubre `SISTEMA`/`MASTERS`; Task 1 cubre el orden de IDs.
- Consistencia: Task 5 evita que una empresa sin producción reciba módulos de sector.
- Riesgo residual: la decisión multi-paquete se asume aprobada por el flujo recomendado; si no, Task 3 cambia `ids_paquetes` por `id_paquete`.
