# Carnets ↔ Credenciales (render compartido) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La plantilla diseñada en el módulo Carnets se usa para ver/imprimir el carnet real del empleado desde Credenciales (render DOM compartido), con fallback al layout fijo actual.

**Architecture:** Un componente `RenderCarnet.tsx` (DOM, mm→px) pinta `diseno.elementos[]` resolviendo `campo`→datos del empleado; lo consumen el preview del diseñador y el modal de Credenciales. Backend: fix RBAC (`CARNES`→`CARNETES`), rename `diseño`→`diseno`, endpoint QR que el FE ya referencia. PDF server-side fuera del flujo (1 línea tocada para no romperlo).

**Tech Stack:** React 19 + TS + Tailwind 4 + react-konva (diseñador); Node ESM + Express + Sequelize 6 + Zod + `qrcode`; Jest 29 (backend), Playwright (frontend, no hay unit runner FE).

**Spec:** `docs/superpowers/specs/2026-12-01-carnets-credenciales-render-design.md`

## Global Constraints

- Frontend en `C:\Users\admin\Desktop\empresa\frontend-v2\`, backend en `C:\Users\admin\Desktop\empresa\mezclas\` (carpeta legacy, no renombrar).
- Backend: rutas canónicas, `asyncHandler`, `IdParamDTO`, `permissionMiddleware`, response `{success, data}`, `CustomError`, soft delete, envs vía `envs`.
- Credenciales es módulo solo-lectura (mig 273): cualquier endpoint nuevo de credenciales es GET.
- Migraciones solo en `mezclas/sql/migrations/{NNN}-*.sql`, idempotentes, BEGIN/COMMIT. NNN siguiente disponible: 378 (verificar con glob antes de crear — hubo colisiones en sesiones paralelas).
- Nombres/rutas definidos por el código actual: módulo RBAC `clave='carnets'`, `modulos_sistema.codigo` hoy `'CARNES'`.
- FE sin unit tests: verificación por `npx tsc -b` + `npm run lint` (en `frontend-v2/`) + Playwright.
- Backend tests: Jest con `--env-file=.env.test`.
- NO tocar nada de `PdfGenerator.js` salvo la 1 línea de lectura dual (Task 2).
- Authz: Task 1 es migración de permisos — confirmación explícita del dueño ya registrada en el spec (2026-12-01); repetir en el commit.

## Review Focus

1. **Tenant sin plantilla publicada o `/carnets` responde 403/404** → el carnet DEBE verse idéntico al layout fijo actual. Test: Task 9 e2e "fallback sin plantillas".
2. **PUT no persiste el diseño (bug `diseño`/`diseno`)** → editar+guardar debe recargar los elementos. Test: Task 2 roundtrip unit + Task 9 e2e guardar-edición.
3. **QR de empleado ajeno a la empresa** → 404 genérico, mismo contrato anti-enumeración que `obtenerCarnet`. Test: Task 3 unit.
4. **Plantilla publicada con `elementos: []`** → tarjeta vacía = inútil; tratar como "sin plantilla" y caer al fallback. Test: Task 9 e2e (regla agregada, mi llamada).
5. **Rename rompe PDF Fase 1** → `generar-pdf` con datos guardados bajo `diseno` sigue devolviendo PDF con elementos. Test: Task 2 (dual-read) + corrida de `CarnetPlantillaService.test.js`.

---

### Task 1: Migración RBAC — `CARNES`→`CARNETES` + grants tenant

**Files:**
- Create: `mezclas/sql/migrations/378-carnets-rbac-fix.sql` (NNN = siguiente libre real)

**Interfaces:**
- Consumes: tablas `modulos_sistema`, `modulos`, `permisos`, `acciones`, `roles_permisos`, `empresa_modulos` (patrón de `284-register-carnets-module.sql` y `273-credenciales-grants-read-only.sql`).
- Produces: `modulos_sistema.codigo='CARNETES'` (alineado con `checkModulo('CARNETES')` de `carnets.routes.js:31`), grants `carnets:READ` para roles con `credenciales:READ`, `empresa_modulos` activo para empresas con CREDENCIALES.

- [ ] **Step 1: Escribir la migración idempotente**

Contenido (3 bloques):
```sql
BEGIN;
-- a) alinear código (guard: solo si existe CARNES y no existe CARNETES)
UPDATE modulos_sistema SET codigo = 'CARNETES', updated_at = NOW()
WHERE codigo = 'CARNES'
  AND NOT EXISTS (SELECT 1 FROM modulos_sistema WHERE codigo = 'CARNETES');

-- b) grants carnets:READ para todo rol que ya tiene credenciales:READ (patrón espejo de 284-e vía permisos/modulos/acciones)
INSERT INTO roles_permisos (id_rol, id_permiso, created_at, updated_at)
SELECT DISTINCT rp.id_rol, pc.id_permiso, NOW(), NOW()
FROM roles_permisos rp
JOIN permisos pc ON pc.id_permiso = rp.id_permiso
JOIN modulos mc ON mc.id_modulo = pc.id_modulo AND mc.clave = 'credenciales'
JOIN acciones ac ON ac.id_accion = pc.id_accion AND ac.clave = 'READ'
JOIN modulos m ON m.clave = 'carnets'
JOIN permisos pn ON pn.id_modulo = m.id_modulo
JOIN acciones an ON an.id_accion = pn.id_accion AND an.clave = 'READ'
WHERE NOT EXISTS (
  SELECT 1 FROM roles_permisos x WHERE x.id_rol = rp.id_rol AND x.id_permiso = pn.id_permiso
);

-- c) activar CARNETES en empresas con CREDENCIALES activo (idempotente, patrón 284-f)
INSERT INTO empresa_modulos (id_empresa, id_modulo_sistema, activo, activado_en)
SELECT DISTINCT em.id_empresa, msn.id_modulo_sistema, 1, NOW()
FROM empresa_modulos em
JOIN modulos_sistema ms ON ms.id_modulo_sistema = em.id_modulo_sistema AND ms.codigo = 'CREDENCIALES' AND em.activo = 1
JOIN modulos_sistema msn ON msn.codigo = 'CARNETES'
WHERE NOT EXISTS (
  SELECT 1 FROM empresa_modulos e2 WHERE e2.id_empresa = em.id_empresa AND e2.id_modulo_sistema = msn.id_modulo_sistema
);

-- d) verificación
SELECT (SELECT codigo FROM modulos_sistema WHERE codigo = 'CARNETES') AS codigo,
       (SELECT COUNT(*) FROM roles_permisos rp JOIN permisos p ON p.id_permiso=rp.id_permiso JOIN modulos m ON m.id_modulo=p.id_modulo AND m.clave='carnets') AS grants_carnets,
       (SELECT COUNT(*) FROM empresa_modulos em JOIN modulos_sistema ms ON ms.id_modulo_sistema=em.id_modulo_sistema AND ms.codigo='CARNETES' AND em.activo=1) AS empresas_activas;
COMMIT;
```

- [ ] **Step 2: Aplicar y verificar contra Docker (`agroface-postgres`, no la BD local stale)**

Run: `cd mezclas; npm run migrate` (o psql al container con el archivo)
Expected: bloques a-d sin error; verificación devuelve `carnetes` → `CARNETES`, grants > 0, empresas_activas ≥ 1.

- [ ] **Step 3: Commit**

```bash
git add mezclas/sql/migrations/378-carnets-rbac-fix.sql
git commit -m "fix(carnets): rbac codigo CARNETES + grants tenant READ"
```

---

### Task 2: Rename `diseño`→`diseno` (schema, repository, PdfGenerator dual-read)

**Files:**
- Modify: `mezclas/src/schema/carnet_plantillas.js:45` (atributo `diseño` → `diseno`)
- Modify: `mezclas/src/modules/carnets/repositories/CarnetPlantillaRepository.js:30-31,46,61` (attributes `'diseño'`→`'diseno'`, `diseño:`→`diseno:`)
- Modify: `mezclas/src/modules/carnets/generators/PdfGenerator.js:77` (1 línea: `plantilla.diseño` → `plantilla.diseno ?? plantilla.diseño`)
- Create: `mezclas/sql/migrations/379-rename-carnet-diseno-column.sql`
- Test: `mezclas/src/modules/carnets/test/CarnetPlantillaService.test.js`

**Interfaces:**
- Consumes: contrato FE `CarnetPlantilla.diseno` (`useCarnets.ts:14`), DTO `diseno` (`CarnetPlantillaDTO.js:15,27`).
- Produces: JSON de API con key `diseno` en GET/POST/PUT; migración renombra columna preservando datos.

- [ ] **Step 1: Escribir test de roundtrip (falla hoy)**

En `CarnetPlantillaService.test.js`, siguiendo el estilo del archivo existente: `crear({ nombre, diseno: { elementos: [{ id: 'el_1' }] } }, ...)` y luego `obtener(...)` → assert `result.diseno.elementos[0].id === 'el_1'`.

- [ ] **Step 2: Correr — Expected FAIL** (`diseno` undefined o `diseño`)

Run: `cd mezclas; npm test -- --testPathPattern=modules/carnets`

- [ ] **Step 3: Rename en schema + repository (1 atributo, 3 referencias) + dual-read en PdfGenerator**

Migración `379-rename-carnet-diseno-column.sql` (idempotente): `ALTER TABLE carnet_plantillas RENAME COLUMN "diseño" TO "diseno";` con guard `to_regclass`/`to_regattribute` (solo si existe la columna vieja y no la nueva). NOTA: verificar nombre real de columna en DB antes (`\d carnet_plantillas` contra el container) — si la columna se llama distinto al atributo Sequelize, renombrar a lo que el schema pida.

- [ ] **Step 4: Correr — Expected PASS + aplicar migración**

Run: `npm test -- --testPathPattern=modules/carnets` → PASS; `npm run migrate` → ok.

- [ ] **Step 5: Commit**

```bash
git add mezclas/src/schema/carnet_plantillas.js mezclas/src/modules/carnets mezclas/sql/migrations/379-rename-carnet-diseno-column.sql
git commit -m "fix(carnets): normaliza diseño->diseno, put persiste diseno"
```

---

### Task 3: Endpoint QR `GET /credenciales/carnet/:id_empleado/qr`

**Files:**
- Modify: `mezclas/src/modules/credenciales/services/CredencialService.js` (junto a `obtenerCarnet`, línea ~131)
- Modify: `mezclas/src/modules/credenciales/controllers/CredencialController.js` (junto a `obtenerCarnet`, línea ~33)
- Modify: `mezclas/src/modules/credenciales/routes/credenciales.routes.js` (tras `/carnet/:id_empleado`, línea ~75)
- Test: `mezclas/src/modules/credenciales/test/CredencialService.test.js`

**Interfaces:**
- Consumes: `_findEmpleadoAlcance`/`obtenerCarnet` (mismo scope de empresa), `qrcode` (ya en package.json).
- Produces: `async service.obtenerQr(id_empleado, _logContext): Promise<Buffer>` (PNG, payload = `codigo_empleado`); ruta `GET /api/v1/credenciales/carnet/:id_empleado/qr` → `res.type('png').send(buffer)`. El FE ya llama a esa URL (`CredencialCarnet.tsx:128`).

- [ ] **Step 1: Tests fallando**

En `CredencialService.test.js` (estilo del archivo):
- `obtenerQr` devuelve `Buffer` cuando el empleado existe con `codigo_empleado` → assert `Buffer.isBuffer(result)` (o `.type === 'png'` según cómo devuelvas).
- Empleado inexistente o de otra empresa → `NotFoundError` (mensaje genérico `'Empleado no encontrado'`).
- Empleado sin `codigo_empleado` → `ValidationError`.

- [ ] **Step 2: Correr — Expected FAIL**

Run: `cd mezclas; npm test -- --testPathPattern=modules/credenciales`

- [ ] **Step 3: Implementar service + controller + ruta**

- Service: reutiliza el lookup de `obtenerCarnet` (empleado + validación de empresa), `import qrcode from 'qrcode'` estático, `return qrcode.toBuffer(codigo, { type: 'png', margin: 1, width: 300 })`.
- Controller: `obtenerQr = this.withLogging('OBTENER_QR', ...)` → `res.set('Content-Type', 'image/png'); res.send(buffer)` (crudo, como los endpoints de uploads — NO `{success,data}` porque es imagen).
- Ruta: `router.get('/carnet/:id_empleado/qr', readRateLimit, permissionMiddleware('credenciales','READ', permissionService), validateRequest(IdParamDTO.schema,'params'), asyncHandler(controller.obtenerQr.bind(controller)))`.

- [ ] **Step 4: Correr — Expected PASS**

Run: `npm test -- --testPathPattern=modules/credenciales` → PASS.

- [ ] **Step 5: Commit**

```bash
git add mezclas/src/modules/credenciales
git commit -m "feat(credenciales): endpoint qr png del codigo de empleado"
```

---

### Task 4: Extraer `barcodeSvg` a módulo compartido

**Files:**
- Create: `frontend-v2/src/modules/carnets/components/barcodeSvg.ts` (mover `CODE39` + `barcodeSvg` desde `CredencialCarnet.tsx:31-59`, sin cambios de lógica)
- Modify: `frontend-v2/src/modules/credenciales/components/CredencialCarnet.tsx` (importar en vez de definir)

**Interfaces:**
- Produces: `export function barcodeSvg(code: string, height?: number, barWidth?: number): string` (SVG string). Lo consumen Task 5 y `CredencialCarnet`.

- [ ] **Step 1: Mover + importar**

- [ ] **Step 2: Verificar compila**

Run: `cd frontend-v2; npx tsc -b; npm run lint` → 0 errores.

- [ ] **Step 3: Commit**

```bash
git add frontend-v2/src/modules/carnets/components/barcodeSvg.ts frontend-v2/src/modules/credenciales/components/CredencialCarnet.tsx
git commit -m "refactor(carnets): barcodeSvg compartido entre modulos"
```

---

### Task 5: Componente `RenderCarnet.tsx`

**Files:**
- Create: `frontend-v2/src/modules/carnets/components/RenderCarnet.tsx`

**Interfaces:**
- Consumes: `ElementoDiseno` (exportado de `CanvasKonva.tsx`), `barcodeSvg` (Task 4), shape de `CarnetData.empleado/empresa`.
- Produces:
```ts
export type RenderDatos = {
  empleado: CarnetData['empleado'] & Record<string, unknown>;
  empresa: CarnetData['empresa'];
  fotoUrl: string | null;
  logoUrl: string | null;
  qrUrl: string | null;   // /api/v1/credenciales/carnet/:id/qr
}
export function RenderCarnet(props: {
  plantilla: { orientacion: 'vertical'|'horizontal'; dimensiones: { ancho_mm: number; alto_mm: number }; diseno: { elementos: ElementoDiseno[] } };
  datos: RenderDatos;
  soloLectura?: boolean;  // sin drag/transform (preview y modal)
}): JSX.Element
```

- [ ] **Step 1: Implementar resolución de campos**

Mapa exacto (valores de `CarnetData`):
```
nombre_completo → `${empleado.nombre} ${apellido_paterno} ${apellido_materno}`.trim()
codigo_empleado → empleado.codigo_empleado
puesto           → empleado.puesto?.nombre_puesto ?? ''
area             → empleado.areaProduccion?.nombre_area ?? empleado.area?.nombre ?? ''
nss/curp/rfc     → empleado.datosFiscalesEmpleado?.{nss,curp,rfc} ?? ''
```
Elementos: `texto` → `campo ? resuelto : contenido`; `imagen` → `<img src=fotoUrl>`; `logo` → `<img src=logoUrl>`; `codigo_barras` → `<img src=data:image/svg+xml;base64,barcodeSvg(codigo_empleado)>`; `qr` → `<img src=qrUrl>`; `forma` → div con border-radius. Posición absoluto: `left: x*MM_TO_PX px` etc. (`MM_TO_PX = 3.7795` — reimportar de `CanvasKonva` o duplicar la const exportada; elegir exportarla desde `CanvasKonva`).

- [ ] **Step 2: Verificar compila**

Run: `cd frontend-v2; npx tsc -b; npm run lint` → 0 errores. (Cobertura visual: Task 9 e2e.)

- [ ] **Step 3: Commit**

```bash
git add frontend-v2/src/modules/carnets/components/RenderCarnet.tsx
git commit -m "feat(carnets): RenderCarnet dom resuelve campos con datos reales"
```

---

### Task 6: `CanvasKonva` delega vista previa a `RenderCarnet`

**Files:**
- Modify: `frontend-v2/src/modules/carnets/components/CanvasKonva.tsx:353-364` (bloque `modoVistaPrevia` hardcodeado)

**Interfaces:**
- Consumes: `RenderCarnet` (Task 5), `empleado`/`empresa` ya pasados como props.

- [ ] **Step 1: Reemplazar el card hardcodeado por `<RenderCarnet soloLectura>`**

Mantener el `Rect` de fondo/base si era lo que daba el borde; los elementos del diseño se pintan con datos reales en vista previa (hoy eran placeholders — en edición quedan como están, eso es esperado: el editor no resuelve campos, solo la vista previa y el modal).

- [ ] **Step 2: Verificar compila**

Run: `cd frontend-v2; npx tsc -b; npm run lint` → 0.

- [ ] **Step 3: Commit**

```bash
git add frontend-v2/src/modules/carnets/components/CanvasKonva.tsx
git commit -m "feat(carnets): vista previa usa RenderCarnet con datos reales"
```

---

### Task 7: Diseñador — guardar con PUT + botón Publicar

**Files:**
- Modify: `frontend-v2/src/modules/carnets/pages/CarnetsDesignerPage.tsx` (`manejarGuardar` líneas 154-179; header acciones 484-507)

**Interfaces:**
- Consumes: `useActualizarPlantilla` (ya existe en `useCarnets.ts:74`, sin usar).
- Produces: guardar en PUT cuando `plantilla.id_plantilla` existe; `publicarPlantilla()` → `useActualizarPlantilla({ id, input: { estado: 'publicada' } })`.

- [ ] **Step 1: `manejarGuardar` bifurcado**

```ts
const resultado = plantilla.id_plantilla
  ? await actualizarPlantilla.mutateAsync({ id: plantilla.id_plantilla, input: { ...input, estado: plantilla.estado } })
  : await crearPlantilla.mutateAsync(input)
```
(actualizar `input`/estado igual que hoy; si `id_empresaSeleccionada` solo aplica al crear).

- [ ] **Step 2: Botón "Publicar"** en header (junto a Guardar, visible solo si `plantilla?.id_plantilla`): llama PUT con `estado: 'publicada'`, `toast.success('Plantilla publicada')`, actualiza estado local. Si `plantilla.estado === 'publicada'`, ocultar el botón (des-publicar out of scope).

- [ ] **Step 3: Verificar compila**

Run: `cd frontend-v2; npx tsc -b; npm run lint` → 0.

- [ ] **Step 4: Commit**

```bash
git add frontend-v2/src/modules/carnets/pages/CarnetsDesignerPage.tsx
git commit -m "feat(carnets): guardado put y publicacion de plantillas"
```

---

### Task 8: `CredencialCarnet` usa plantilla publicada con fallback

**Files:**
- Modify: `frontend-v2/src/modules/credenciales/components/CredencialCarnet.tsx`

**Interfaces:**
- Consumes: `useCarnets({ estado: 'publicada', limit: 100 })` (Task 7 hook), `RenderCarnet` (Task 5), `barcodeSvg` (Task 4), `qrUrl` = `/api/v1/credenciales/carnet/${id_empleado}/qr` (Task 3), foto/logo actuales (`useImageBlob`).
- Produces: comportamiento — plantilla publicada con `elementos.length > 0` → `<RenderCarnet>`; cualquier otro caso → `CarnetFisico` actual sin cambios.

- [ ] **Step 1: Seleccionar default**

```ts
const { data: plantillasResp } = useCarnets({ estado: 'publicada', limit: 100 }, true)
// filas ordenadas por updated_at desc → [0] = default; [] o error → null
const plantillaDefault = filas.length && filas[0].diseno?.elementos?.length ? filas[0] : null
```
Nota: `useCarnets` ya tolera array o `{data}` (patrón del designer, línea 35-36 — reusar esa lectura).

- [ ] **Step 2: Render condicional**

Si `plantillaDefault` → `<RenderCarnet plantilla={plantillaDefault} datos={{ empleado, empresa, fotoUrl, logoUrl, qrUrl }} soloLectura />` envuelto en el mismo contenedor de impresión (`.carnet-card` + CSS `@media print` existente, dimensiones de la plantilla en `--print-w/--print-h`). El header de controles (tamaño/tipo código) solo aplica al fallback — ocultarlo o desactivarlo en modo plantilla (elegir ocultar; la plantilla define tamaño).

- [ ] **Step 3: Verificar compila**

Run: `cd frontend-v2; npx tsc -b; npm run lint` → 0.

- [ ] **Step 4: Commit**

```bash
git add frontend-v2/src/modules/credenciales/components/CredencialCarnet.tsx
git commit -m "feat(credenciales): carnet renderiza plantilla publicada con fallback"
```

---

### Task 9: E2E Playwright — diseñador roundtrip + carnet con plantilla

**Files:**
- Create: `frontend-v2/tests/e2e/carnets-integracion.spec.ts` (o seguir convención de `carnets-crud` existente — verificar nombre/placement de specs carnets en `frontend-v2/tests/e2e/`)

**Interfaces:**
- Consumes: mocks `page.route` de `/api/v1/carnets` (patrón de los specs carnets existentes) — NOTA: los e2e existentes maquetan el flujo; este spec agrega los 3 flujos nuevos.

- [ ] **Step 1: Spec — guardar-edición hace PUT**

Mock: `GET /carnets` devuelve plantilla con `diseno.elementos` (2 elementos) → cargar del listado → cambiar algo → Guardar → assert `page.route` recibió `PUT /carnets/:id` con body `diseno.elementos` length ≥ 2.

- [ ] **Step 2: Spec — publicar**

Botón Publicar visible con plantilla cargada → click → `PUT` con `estado: 'publicada'`.

- [ ] **Step 3: Spec — carnet con plantilla y fallback**

- Mock `GET /carnets?estado=publicada` con 1 plantilla (1 elemento texto `campo: nombre_completo`) + `GET /credenciales/carnet/:id` → abrir carnet → assert texto del empleado renderizado desde el elemento y `<img>` con src de qr.
- Sin plantillas publicadas (`data: []`) → assert presente el card fallback actual (clase `carnet-card` con layout fijo — verificar selector estable, p.ej. el texto "CREDENCIAL DE CAMPO").

- [ ] **Step 4: Correr**

Run: `cd frontend-v2; npx playwright test carnets-integracion` → PASS.
Expected: 3 specs verdes.

- [ ] **Step 5: Commit**

```bash
git add frontend-v2/tests/e2e/carnets-integracion.spec.ts
git commit -m "test(e2e): integracion carnets credenciales"
```

---

### Task 10: Docs + gates completos

**Files:**
- Modify: `mezclas/src/modules/carnets/README.md` (endpoint QR ahora existe — corregir línea 37; estado Fase 2)
- Modify: `mezclas/src/modules/credenciales/README.md` (agregar fila `GET /carnet/:id/qr` en tabla de endpoints)

**Interfaces:**
- Consumes: todo lo implementado.

- [ ] **Step 1: Actualizar READMEs**

- [ ] **Step 2: Gates**

Run (en `mezclas/`): `npm run lint` → 0; `npm test -- --testPathPattern="modules/(carnets|credenciales)"` → PASS; `npm run sync:docs` → ok.
Run (en `frontend-v2/`): `npx tsc -b; npm run lint; npx playwright test` → PASS.

- [ ] **Step 3: Commit**

```bash
git add mezclas/src/modules/carnets/README.md mezclas/src/modules/credenciales/README.md
git commit -m "docs(carnets): readme refleja qr e integracion"
```
