# FACE Mobile API Contracts (verified against backend-main)

Base URL: EXPO_PUBLIC_API_BASE_URL (default http://localhost:3002/api/v1)

## Envelope
Success: { success: true, message?, data, pagination?, timestamp }
Failure: { success: false, error?, message, timestamp? }

## Auth (user JWT)
| Method | Path | Auth | Notes |
|--------|------|------|-------|
| POST | /usuarios/login | none (CSRF public) | body {user,password} → data.token (access). Cookies also set. |
| POST | /usuarios/refresh | cookie refresh_token only + CSRF header/cookie (not in CSRF PUBLIC_PATHS) | see ADR-012 |
| POST | /usuarios/logout | Bearer or cookie | clears cookies server-side; CSRF public |
| GET | /usuarios/me | Bearer | data = LoginUser shape |

## Device (X-Device-Key, CSRF bypassed)
| Method | Path | Permission | Body |
|--------|------|------------|------|
| GET | /device/empleados | empleados READ | — |
| GET | /device/info | none (config del propio device) | → { id_dispositivo, nombre, tipo_registro, asignaciones: [{tipo:'area'\|'area_produccion', id}] } |
| GET | /device/sectores | sectores READ | ?id_area_produccion= — debe estar en la cobertura del device (403 si no) |
| GET | /device/cultivos | cultivos READ | ?id_sector= opcional — sin param: unión de TODAS las áreas del device; con param: cultivos del sector (valida cobertura) |
| GET | /device/items | item_destajo READ | catálogo empresa entera |
| POST | /device/produccion | produccion CREATE | { codigo XOR id_empleado, id_sector, id_cultivo?, id_item, cantidad, timestamp? } — `id_item` SIEMPRE obligatorio (define el pago); `id_cultivo` requerido solo si el sector tiene cultivos (D5); el sector debe caer en un área del device; `id_area_produccion` de la fila = área del sector (spec 2026-12-02) |
| POST | /device/entrada | asistencia CREATE | XOR id_empleado\|codigo + optional timestamp + optional metodo_registro (manual\|tarjeta\|qr\|biometrico) |
| POST | /device/salida | asistencia CREATE | same |
| POST | /device/sync | asistencia CREATE (batch, offline) | X-Device-Key; body { events: [{ eventId, employeeId?, codigo?, eventType, occurredAt, deviceId, metodo_registro?, kind?, id_sector?, id_cultivo?, id_item?, cantidad? }] } max 100. `kind` ausente = asistencia (kiosk, retrocompat); `kind: 'produccion'` exige id_sector + id_item + cantidad (D5 se valida en backend). Dedupe por eventId estable. Responde { results: [{ eventId, status, serverRecordId?, errorCode?, message? }] }. Ver ADR-020. |

Origin/method split (mig 377): `asistencia.origen_registro` ∈ dashboard|dispositivo (server-set); `metodo_registro` = real method (qr/manual/biometrico/tarjeta, NULL=unknown in legacy). Device punches set origen=dispositivo. See ADR-017.

Note: routes are flat under `/device/*` (asistenciaRouter mounted without subpath). Backend swagger comments saying `/device/asistencia/*` are stale.

Device key provisioned by admin: POST /api/v1/dispositivos (web JWT).
No self-registration endpoint.

## Error codes seen
UNAUTHORIZED, INVALID_TOKEN, TOKEN_REVOKED, FORBIDDEN,
CSRF_TOKEN_MISSING, CSRF_TOKEN_INVALID,
API key messages on device 401.
