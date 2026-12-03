# Diseño — Integración Carnets ↔ Credenciales (render compartido)

Fecha: 2026-12-01
Estado: aprobado por el dueño del producto (4 decisiones cerradas 2026-12-01, ver "Decisiones del dueño")

## Intención

Hoy el módulo **Carnets** permite a cada empresa diseñar plantillas de credenciales (editor Konva → JSON `diseño` en `carnet_plantillas`), pero nadie las consume. El módulo **Credenciales** muestra el carnet del empleado con un layout **fijo hardcodeado** en `CredencialCarnet.tsx`. El objetivo es unir ambos mundos: la empresa diseña la plantilla y esa plantilla se usa para ver/imprimir el carnet real de sus empleados, en pantalla, al instante, con impresión desde el navegador (Ctrl+P).

Decisión del usuario: **opción A — render en navegador**. El PDF server-side (`PdfGenerator.js`, pdfkit) queda fuera del flujo principal (ver excepción 1-línea en decisión 4).

## Decisiones del dueño (2026-12-01, post builder-check)

1. **Acceso RBAC — fix completo.** El módulo está registrado en RBAC como `CARNES` (mig 284) mientras `checkModulo('CARNETES')` pide `CARNETES`, y los grants `carnets:*` solo existen para MASTER → todo tenant recibiría 403 y la integración caería siempre al fallback. Decisión: migración que alinea código de módulo + seed de grants `carnets:READ` a roles con `credenciales:READ` (authz — confirmación explícita dada por el dueño en esta fecha).
2. **Publicación — botón "Publicar" en el diseñador.** Hoy nada puede pasar a `publicada` (solo se crean borradores) y `useActualizarPlantilla` no está conectado. Decisión: control UI en `CarnetsDesignerPage` que llama `PUT /carnets/:id` con `estado: 'publicada'`. La regla de default sigue siendo "publicada más reciente".
3. **Guardar edición — in scope.** `manejarGuardar` debe llamar `PUT` cuando `plantilla.id_plantilla` existe (hoy siempre `POST` → duplicados/400). Sin esto el roundtrip save/load no es testeable.
4. **Rename `diseño`→`diseno` — sí, tocando 1 línea de `PdfGenerator.js`.** Lectura dual `diseño ?? diseno` en esa única línea para no romper el PDF Fase 1. La "congelación" de Fase 2 queda levantada únicamente para esa línea; todo lo demás del generator sigue intacto.

## Goals

1. Un solo motor de render que pinte `diseno.elementos[]` con datos reales del empleado/empresa, usado por:
   - el preview del diseñador (`CanvasKonva`), y
   - el modal de carnet de Credenciales (`CredencialCarnet.tsx`).
2. `CredencialCarnet` usa la plantilla **publicada por defecto** de la empresa; si no hay ninguna, mantiene el layout fijo actual (fallback intacto).
3. Elementos del diseño resueltos con datos reales: campos de texto (`nombre_completo`, `codigo_empleado`, `puesto`, `area`, `nss`, `curp`, `rfc`), foto del empleado, logo de la empresa, código de barras (Code39) y QR.
4. Corregir los bugs que rompen el flujo hoy (ver "Bugs conocidos").

## Non-goals / Anti-goals

- NO se implementa generación masiva (`job_queue`), frente/reverso ni historial de emisión (Fase 2+).
- NO se toca `mezclas/src/modules/carnets/generators/PdfGenerator.js` **salvo 1 línea** de lectura dual `diseño ?? diseno` (decisión 4); el endpoint `/carnets/:id/generar-pdf` y su comportamiento no cambian.
- NO se agrega selector de plantilla por empleado (futuro; hoy plantilla por defecto automática).
- NO se crea tabla nueva `carnet_elementos` (una plantilla = un JSON, regla vigente).
- NO se cambia el modelo de datos de credenciales (la credencial sigue siendo `empleados.codigo_empleado`).

## Contexto verificado en código (revisión 2026-12-01)

- Backend CRUD completo: `mezclas/src/modules/carnets/` (controller/service/repository/routes/DTO/test), RBAC `carnets:*`, migs 283/284. Rutas `GET/POST/GET:id/PUT:id/DELETE:id` + `POST /:id/generar-pdf`.
- `GET /carnets` y `GET /carnets/:id` devuelven la plantilla con su JSON de diseño, scope `id_empresa`.
- Frontend designer: `frontend-v2/src/modules/carnets/` — `CarnetsDesignerPage.tsx`, `CanvasKonva.tsx`, `CatalogoElementos.tsx`, `PanelPropiedades.tsx`, `hooks/useCarnets.ts`.
- Catálogo de elementos define `campo`: `nombre_completo`, `codigo_empleado`, `puesto`, `area`, `nss`, `curp`, `rfc`, `token_verificacion` (qr), `codigo_empleado` (barras).
- `CanvasKonva` hoy pinta solo **placeholders**: `qr`, `codigo_barras`, `logo`, `imagen` son `Rect` grises; `texto` muestra `el.contenido` literal **sin resolver `el.campo`** contra datos del empleado.
- `CredencialCarnet.tsx` ya trae: foto (`/uploads/empleado/:id/foto` vía `useImageBlob`), logo (`/uploads/:logo_upload_id`), barcode Code39 en SVG (función local `barcodeSvg`), impresión CSS `@media print` con mm reales.
- Endpoint `GET /api/v1/credenciales/carnet/:id/qr` **NO existe** en backend (solo lo afirma `mezclas/src/modules/carnets/README.md` — doc contradice código; código gana). El frontend ya lo referencia (`qrUrl`) → 404 cuando el usuario elige QR.
- `qrcode` ya está instalado en backend (lo usa `PdfGenerator.js`).

## Bugs conocidos (in-scope — se arreglan en este trabajo)

1. **Mismatch `diseño` (ñ) vs `diseno` (n)** — el schema (`src/schema/carnet_plantillas.js`) y el `attributes` del repository usan `diseño`; el FE lee `p.diseno`. Al cargar una plantilla guardada, `elementos` llega `undefined` → el diseñador muestra vacío.
2. **PUT no persiste el diseño** — `CarnetPlantillaRepository.actualizar` hace `plantilla.update({ ...data })` con la key `diseno` (del DTO), que no es atributo del modelo → Sequelize la ignora → los cambios de diseño se pierden al actualizar.
3. **QR roto** — falta endpoint de QR en backend (ver arriba).
4. **Campos sin resolver** — el render no traduce `campo` → valor del empleado.

Decisión de normalización: **`diseno` sin ñ en la API y en DB** (rename de atributo en schema + repository, decisión 4 del dueño) — con lectura dual en la 1 línea de `PdfGenerator.js`. Alternativa descartada: mapeo en API layer.

## Cómo se hace (lo decidido)

### 1. Render compartido (frontend)

Nuevo componente `frontend-v2/src/modules/carnets/components/RenderCarnet.tsx`:

```
props: {
  plantilla: { orientacion, dimensiones, diseno: { elementos: ElementoDiseno[] } }
  datos: { empleado, empresa, fotoUrl, logoUrl, barcodeSvg?, qrUrl? }
  modo: 'edicion' | 'solo-lectura'   // solo-lectura = sin drag/transform
}
```

- Resuelve `campo` → valor con un mapa plano (mismo shape de `CarnetData` que ya devuelve `GET /credenciales/carnet/:id`): `nombre_completo`, `codigo_empleado`, `puesto`, `area`, `nss`, `curp`, `rfc`.
- Render DOM (divs posicionados en mm→px, `MM_TO_PX = 3.7795`) o Konva read-only — elección del builder; criterio: el mismo aspecto en preview y en impresión, y reutilizar la mayor cantidad de código existente.
- Tipos `ElementoDiseno` se mueven/deps-en `CanvasKonva` (ya exportado) — sin duplicar el type.
- `CanvasKonva` en modo vista previa delega el pintado a `RenderCarnet` (preview con datos reales, no el card hardcodeado actual de `modoVistaPrevia`).
- `CredencialCarnet` renderiza `RenderCarnet` cuando hay plantilla publicada por defecto; si no, renderiza el `CarnetFisico` actual (sin borrarlo).

### 2. Selección de plantilla por defecto (frontend + mínimo backend)

- Frontend: `GET /carnets?estado=publicada&limit=100` (hook `useCarnets` ya existe) → tomar la de `updated_at` más reciente como "por defecto". Sin columna nueva.
- Shortcut documentado: si más adelante se quiere elección explícita, agregar columna `es_default` a `carnet_plantillas` (migración nueva) + selector UI.
- Regla: si el request de plantillas falla o no hay publicadas → fallback al layout fijo actual (nunca dejar sin carnet).

### 3. QR (backend)

- Agregar `GET /api/v1/credenciales/carnet/:id_empleado/qr` en `mezclas/src/modules/credenciales/` (ruta ya referenciada por el FE): valida empleado de la empresa del contexto, genera QR con `qrcode` (buffer PNG o data-URL), mismo contrato anti-enumeración que el resto del módulo (404 genérico si no pertenece a la empresa).
- El QR codifica el `codigo_empleado` (lo que el dispositivo IoT escanea), no PII directa.

### 4. Código de barras

- La función `barcodeSvg` (Code39) se mueve a `frontend-v2/src/modules/carnets/components/` (o `_shared`) y se importa desde `CredencialCarnet` y `RenderCarnet`. Sin dependencias nuevas.

### 5. RBAC de CARNETES (nuevo — decisión 1)

- Migración SQL: alinear `modulos_sistema.codigo` de `CARNES` a `CARNETES` (verificar nombre exacto en mig 284 antes de escribir la migración — código gana) + seed de grants `carnets:READ` para roles que ya tienen `credenciales:READ`.
- Es cambio authz: confirmación explícita dada por el dueño 2026-12-01; repetir en checklist de commit.

### 6. Publicación y guardado (nuevo — decisiones 2 y 3)

- `CarnetsDesignerPage.manejarGuardar`: si `plantilla.id_plantilla` existe → `useActualizarPlantilla` (PUT); si no → POST.
- Botón "Publicar" en el header del diseñador (visible en plantilla con id) → PUT `{ estado: 'publicada' }` + toast. Des-publicar solo si es trivial con el mismo hook; si no, out of scope.

## Restricciones del proyecto (AGENTS.md)

- Frontend: Vite + React 19 + TS + Tailwind 4. Backend: Node ESM + Express + Sequelize 6 + Zod 4.4.3.
- Rutas canónicas, `asyncHandler`, `IdParamDTO`, `permissionMiddleware`, response `{success, data}`.
- Credenciales es módulo **solo-lectura** (grants solo READ, mig 273): el endpoint QR es lectura → compatible; cualquier mutación nueva requiere revisión de RBAC.
- Migraciones solo en `sql/migrations/{NNN}-*.sql`.
- Tests: Jest (unit backend en `src/modules/{mod}/test/`, integración en `src/__tests__/integration/`), Playwright e2e. Cubrir: resolución de campos, fallback sin plantillas, bug `diseno` (save/load roundtrip vía PUT real), endpoint QR, migración RBAC (tenant con `carnets:READ` puede listar plantillas).
- Docs: actualizar `mezclas/src/modules/carnets/README.md` (QR real) y `credenciales/README.md` si cambia su endpoint.

## Riesgos

- **Visual regression**: dos modos (plantilla vs fallback) → verificar que el fallback actual queda pixel-idéntico.
- **Impresión**: Konva/canvas no imprime igual que DOM; por eso el render de producción es DOM con `@media print` en mm. Si el builder elige Konva read-only para el render final, debe justificar cómo se imprime (rasterización) — preferencia explícita: **DOM**.
- **Rename `diseño`→`diseno`**: toca schema Sequelize + repository + migración SQL; si hay datos existentes, la migración renombra columna preservando datos.

## Lo que queda al builder

- Elegir DOM vs Konva read-only para `RenderCarnet` (recomendación: DOM) y la forma exacta de delegación en `CanvasKonva` vista previa.
- Orden de implementación y diseño de tests (TDD).
- Cualquier detalle de UX del modal (cómo se muestra "Plantilla: X" al usuario) — decisión sensata del builder.
