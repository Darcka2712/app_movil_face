# Integración de módulos de empleado en frontend (plan B)

> **Estado:** borrador pendiente de revisión por el human partner. Nada se construye hasta su aprobación (HARD-GATE superpowers/brainstorming).
> **Ejecución:** `subagent-driven-development` (solicitado por el usuario).

## 1. Contexto y por qué

El backend (`mezclas/src/modules/registry.js`) ya fue ajustado: se eliminaron las 4 rutas standalone duplicadas (`/api/v1/datos-emergencia`, `/api/v1/datos-fiscales`, `/api/v1/datos-fiscales-empleado`, `/api/v1/empleado-banco`) porque `/api/v1/empleados` YA es el módulo maestro agregador con sub-rutas `/:id/datos-fiscales`, `/:id/datos-banco`, `/:id/datos-emergencia`, `/:id/contratos` y `POST /multi-table`.

El frontend, en cambio, sigue con 4 módulos sueltos huérfanos (`datos-emergencia`, `datos-fiscales`, `datos-fiscales-empleado`, `empleado-banco`) que llaman a endpoints que ya no existen (404). Objetivo del plan: integrar esa funcionalidad dentro de `frontend-v2/src/modules/empleados/` y eliminar los módulos sueltos, de modo que todo lo relativo a un empleado se gestione desde un solo módulo frontend, coherente con el backend.

## 2. Alcance (in / out)

**In:**
- Mover hooks CRUD de los 4 módulos sueltos a `useEmpleados.ts` (o hooks dedicados dentro de `empleados/`), apuntando a las sub-rutas de `/empleados/:id/...`.
- Crear páginas/components de sub-recursos dentro de `empleados/pages/` (list/detail/edit por sub-recurso bajo un empleado).
- Eliminar las 4 carpetas sueltas del frontend.
- Limpiar referencias en archivos core: `moduleManifest.ts`, `endpoints.ts`, `queryKeys.ts`, `schemas/index.ts`, `schemas/*.ts` (4 archivos generados), `iconMap.ts`, `generated/client.ts`.
- Actualizar rutas de navegación si es necesario.
- Verificar con tests e2e existentes (`empleados-crud.spec.ts`).

**Out (no-objetivos):**
- No tocar la BD ni crear migraciones (ya decidido, no destructivo).
- No crear una sola tabla física (los datos siguen en sus tablas separadas).
- No reescribir el backend `empleados` (ya funciona).
- No tocar otros módulos del frontend (usuarios, contratos, nomina, etc.).
- No crear módulos nuevos fuera de `empleados/`.

## 3. Archivos afectados (mapa)

| Archivo | Acción | Responsabilidad |
|---|---|---|
| `frontend-v2/src/modules/empleados/hooks/useEmpleados.ts` | Modificar | Añadir hooks para sub-rutas: datos-fiscales, datos-banco, datos-emergencia, contratos bajo `/empleados/:id/...` |
| `frontend-v2/src/modules/empleados/pages/` | Crear | Páginas de sub-recursos (list/detail/edit) integradas en empleados |
| `frontend-v2/src/modules/empleados/types/empleadoTypes.ts` | Modificar | Asegurar tipos `DatosFiscales`, `DatosBanco`, `DatosEmergencia`, `Contrato` ya están (verificar) |
| `frontend-v2/src/modules/empleados/constants/empleadoConstants.ts` | Modificar | Verificar form config ya incluye banco/emergencia (ya lo está) |
| `frontend-v2/src/modules/datos-emergencia/` | Eliminar | Carpeta completa (hooks, pages, constants, types) |
| `frontend-v2/src/modules/datos-fiscales/` | Eliminar | Carpeta completa |
| `frontend-v2/src/modules/datos-fiscales-empleado/` | Eliminar | Carpeta completa |
| `frontend-v2/src/modules/empleado-banco/` | Eliminar | Carpeta completa |
| `frontend-v2/src/core/permissions/moduleManifest.ts` | Modificar | Quitar 4 entradas (datos_emergencia, datos_fiscales, datos_fiscales_empleado, empleado_banco) |
| `frontend-v2/src/core/api/endpoints.ts` | Modificar | Quitar 4 entradas ENDPOINTS |
| `frontend-v2/src/core/queryKeys.ts` | Modificar | Quitar 4 entradas QUERY_KEYS |
| `frontend-v2/src/core/schemas/index.ts` | Modificar | Quitar 4 exportaciones |
| `frontend-v2/src/core/schemas/datos_emergencia.ts` | Eliminar | Archivo generado |
| `frontend-v2/src/core/schemas/datos_fiscales.ts` | Eliminar | Archivo generado |
| `frontend-v2/src/core/schemas/datos_fiscales_empleado.ts` | Eliminar | Archivo generado |
| `frontend-v2/src/core/schemas/empleado_banco.ts` | Eliminar | Archivo generado |
| `frontend-v2/src/core/permissions/iconMap.ts` | Modificar | Quitar 4 iconos |
| `frontend-v2/src/core/api/generated/client.ts` | Modificar/regenerar | Quitar funciones de los 4 módulos sueltos; verificar que las sub-rutas de /empleados/:id/... estén completas |
| `frontend-v2/tests/e2e/empleados-crud.spec.ts` | Verificar | Ejecutar y confirmar que sigue pasando |

## 4. Detalles técnicos por tarea

### Tarea 1: Hooks consolidados en useEmpleados.ts

**Interfaces:**
- Consumes: `api` de `@/core/api/client`, `QUERY_KEYS.EMPLEADOS`, `useEntity` de `@/core/hooks/useEntityQueries`
- Produces: nuevas funciones exportadas:
  - `useEmpleadoDatosFiscales(id)` → GET/PUT `/empleados/${id}/datos-fiscales`
  - `useEmpleadoDatosBanco(id)` → GET/PUT `/empleados/${id}/datos-banco`
  - `useEmpleadoDatosEmergencia(id)` → GET/PUT `/empleados/${id}/datos-emergencia`
  - `useEmpleadoContratos(id)` → GET/PUT `/empleados/${id}/contratos`

Cada hook sigue el patrón existente: `useQuery` para leer, `useMutation` para escribir, invalidar `QUERY_KEYS.EMPLEADOS` en onSuccess.

**Pasos:**
1. Escribir test unitario (vitest/jest si existe) o verificar manualmente.
2. Añadir los 4 hooks (o 2: lectura + escritura genérica) a `useEmpleados.ts`.
3. Verificar que compila (`tsc --noEmit` o `npm run build`/`dev`).

### Tarea 2: Páginas de sub-recursos en empleados/pages/

Crear dentro de `frontend-v2/src/modules/empleados/pages/`:
- `EmpleadoDatosFiscalesPage.tsx` (detail/edit de fiscal bajo un empleado)
- `EmpleadoDatosBancoPage.tsx` (detail/edit de banco bajo un empleado)
- `EmpleadoDatosEmergenciaPage.tsx` (detail/edit de emergencia bajo un empleado)
- `EmpleadoContratosPage.tsx` (detail/edit de contratos bajo un empleado)

O alternativo más simple: integrar los formularios de edición de sub-recursos dentro de `EmpleadoEditPage.tsx` y `EmpleadoDetailPage.tsx` (que ya muestra los datos embebidos).

Decisión de diseño (ponytail): integrar en `EmpleadoDetailPage.tsx` (ya muestra datos embebidos) y añadir pestañas/acciones de edición en `EmpleadoEditPage.tsx`. Evitar crear 4 páginas nuevas casi idénticas a las que ya se están eliminando. Esto cumple "menos módulos, ver datos en un solo módulo".

**Pasos:**
1. Reutilizar lógica de los módulos sueltos (constants, types) adaptada a sub-rutas.
2. Modificar `EmpleadoDetailPage.tsx` si faltan secciones de edición.
3. Modificar `EmpleadoEditPage.tsx` para incluir edición de sub-recursos.

### Tarea 3: Eliminar 4 módulos sueltos del frontend

`rm -rf` de las 4 carpetas:
- `src/modules/datos-emergencia/`
- `src/modules/datos-fiscales/`
- `src/modules/datos-fiscales-empleado/`
- `src/modules/empleado-banco/`

**Paso:** eliminar y verificar que no queden importaciones rotas (buscar referencias con grep).

### Tarea 4: Limpiar archivos core

1. `moduleManifest.ts`: quitar líneas 106-129 (los 4 módulos).
2. `endpoints.ts`: quitar líneas 36-39 (DATOS_EMERGENCIA, DATOS_FISCALES, DATOS_FISCALES_EMP, EMPLEADO_BANCO).
3. `queryKeys.ts`: quitar líneas 36-39.
4. `schemas/index.ts`: quitar líneas 8-12 (4 exportaciones).
5. Borrar 4 archivos `schemas/datos_emergencia.ts`, `datos_fiscales.ts`, `datos_fiscales_empleado.ts`, `empleado_banco.ts`.
6. `iconMap.ts`: quitar líneas 59-62 (4 iconos).
7. `generated/client.ts`: quitar funciones de los 4 módulos sueltos (o regenerar con `npm run generate:types`). Verificar que las sub-rutas de `/empleados/:id/datos-emergencia`, `/empleados/:id/datos-fiscales`, `/empleados/:id/datos-banco`, `/empleados/:id/contratos` estén presentes.

### Tarea 5: Rutas de navegación y router

Verificar que el router del frontend (probablemente en `src/routes/` o `App.tsx`) tenga rutas para los sub-recursos de empleados o que la navegación use paths relativos bajo `/empleados/:id/...`. Asegurar que no haya `Navigate` a `/datos-emergencia/...` etc.

### Tarea 6: Tests e verificación final

1. Ejecutar `npm run build` / `tsc --noEmit` en frontend-v2.
2. Ejecutar `npm run test` (vitest/jest) si existen tests unitarios de empleados.
3. Ejecutar e2e: `npx playwright test tests/e2e/empleados-crud.spec.ts`.
4. Grep final para confirmar que no quedan referencias a `datos-emergencia`, `datos-fiscales` (modulo suelto), `datos-fiscales-empleado`, `empleado-banco` como rutas/modules independientes (salvo los tipos embebidos en empleadoTypes y las tablas BD).

## 5. Criterios de aceptación

- [ ] El backend sigue sirviendo `/api/v1/empleados` con sus sub-rutas (ya verificado).
- [ ] El frontend no tiene rutas llamadas a endpoints eliminados (no hay 404 por `/datos-emergencia`, `/datos-fiscales`, `/datos-fiscales-empleado`, `/empleado-banco`).
- [ ] Todo lo relativo a un empleado se gestiona desde `frontend-v2/src/modules/empleados/`.
- [ ] `tsc --noEmit` pasa sin errores de tipos.
- [ ] `npm run build` pasa.
- [ ] Tests e2e de empleados pasan.
- [ ] No quedan archivos huérfanos ni imports rotos.

## 6. Riesgos

- El frontend llama directamente a endpoints standalone que ya no existen → se mitiga migrando hooks a sub-rutas de `/empleados/:id/...`.
- `generated/client.ts` es auto-generado; editarlo a mano puede ser sobrescrito → usar `npm run generate:types` si existe, o editar con cuidado.
- Cualquier página del frontend que navegue a `/datos-emergencia/nuevo` etc. se romperá → se eliminan con las carpetas.

## 7. Siguiente paso

Revisar este plan con el human partner. Una vez aprobado, ejecutar con `subagent-driven-development` (una subagent por tarea, reviewer entre tareas).

---