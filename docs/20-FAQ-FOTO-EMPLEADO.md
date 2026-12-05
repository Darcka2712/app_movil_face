# FAQ — Foto de empleado (integración con equipo Empleados)

> Handoff al equipo de Empleados. Fuente de verdad: código. Fecha estado BD: **2026-12-03**.

## Contrato canónico

| Método | Ruta | Cliente generado | Escribe / lee |
| --- | --- | --- | --- |
| `POST` | `/api/v1/uploads/empleado/:id_empleado/foto` | `frontend-v2/src/core/api/generated/client.ts` | registra el upload y escribe `empleados.foto_empleado = 'activos/foto/<id_upload>'` |
| `GET`  | `/api/v1/uploads/empleado/:id_empleado/foto` | mismo cliente | sirve la foto como imagen inline |
| `GET`  | `/api/v1/uploads/:id` | `@/core/api/client` (blob + Bearer) | thumbnail de la lista de credenciales |

- Permisos subida (`POST /empleado/:id_empleado/foto`, `uploads.routes.js:104`): `permissionMiddleware('uploads','CREATE')` → `checkModulo('EMPLEADOS')` (activación del módulo para la empresa, **no** un grant de rol) → `uploadMiddleware()`. No se exige `empleados:UPDATE` (el comentario Swagger dice eso, el código no lo enforcea). Descarga: `uploads:READ` + `checkModulo('EMPLEADOS')` + validación de scope del empleado.
- El valor de la columna **no es una URL**: es un identificador o una ruta relativa.

## Los 2 formatos históricos de `empleados.foto_empleado`

| Formato | Ejemplo | Quién lo escribe | Aceptado en descarga | Aceptado en thumb lista |
| --- | --- | --- | --- | --- |
| A — id puro | `"123"` | solo filas históricas: `PUT /credenciales/:id` **ya normaliza a B** (commit `02136b82`) | ✅ (normalizador en `UploadsService.obtenerFotoEmpleado`) | ✅ (`extraerIdUpload` en `CredencialListPage`) |
| B — ruta relativa | `"activos/foto/123"` | canónico: `POST /uploads/empleado/:id/foto` (`enlazarFotoEmpleado`) + escritura de credenciales normalizada | ✅ | ✅ |

Regla: aceptar ambos formatos (ruling registrado) en vez de migrar el modal. Cualquier lector nuevo debe parsear igual: `/^\d+$/` → id; `/^activos\/foto\/(\d+)$/` → id; si no → placeholder. Implementación única: `mezclas/src/shared/validators/fotoEmpleado.js` (no reimplementar el regex).
Estado tras este cierre: **escritura** (credenciales) siempre produce B; **lectura** conserva el parse dual como defensa contra filas viejas.

### Hueco conocido → CERRADO (opción A, commit `8ac55789`)

- `foto_empleado` salió del contrato de `EmpleadoDTO` (create/update): Zod lo descarta (strip) y ningún path legítimo lo escribía → `PUT /empleados/:id` ya no puede meter basura. Test: `EmpleadoDTO.foto.test.js`.
- Única escritura canónica: `POST /uploads/empleado/:id/foto` (siempre escribe B).
- Formatos A/B: fuente única `mezclas/src/shared/validators/fotoEmpleado.js` (`FOTO_EMPLEADO_REGEX` + `parseFotoEmpleado`, commit `ece4e9c2`), consumida por `CredencialDTO`, `CredencialService` y la descarga (`UploadsService.obtenerFotoEmpleado`) → sin drift service ↔ DTO ↔ descarga.

## Prohibido

```tsx
// ❌ NUNCA: la columna NO es URL y <img> no manda Bearer → 401
<img src={empleado.foto_empleado} />
```

Usar `useImageBlob`:

```ts
import { useImageBlob } from '@/modules/credenciales/hooks/useImageBlob'
// moverlo a shared si el equipo de Empleados lo prefiere
const { url } = useImageBlob(`/uploads/empleado/${id}/foto`) // o `/uploads/${id}`
<img src={url ?? undefined} />
```

## Commits de la rama (`mezclas`, `feat/carnets-credenciales`) a traer antes de validar

```text
0e962887  fix(credenciales): param dto id_empleado en rutas carnet y qr (400 NaN)
4af81a30  fix(uploads): param dto id_empleado en foto de empleado (400 NaN)
93b2674f  fix(uploads): param dto en rutas de subida foto/logo (400 NaN)
ba51312d  fix(uploads): logo de empresa guarda en su carpeta y descarga (404)
```

Más los commits de este fix: backend `fix(uploads): descarga de foto acepta id y ruta relativa (formatos historicos)`, frontend `fix(credenciales): foto thumb dual id/ruta`.

## Checklist end-to-end

```text
[ ] Subir foto desde modal credenciales (POST /uploads/empleado/:id/foto)
[ ] Thumbnail visible en la lista de credenciales
[ ] Modal carnet muestra la foto
[ ] Diseñador: preview con foto en placeholder — DEFERRED conocido (hoy sin foto)
[ ] Imprimir carnet
```

## Estado BD (2026-12-03)

- Fotos en producción: **0** (`uploads` = 0, `empleados.foto_empleado` vacío) → el primer loop real de la historia será el primero.
