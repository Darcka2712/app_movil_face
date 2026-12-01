E13-01 | Desalineación de conteo de suites de test en README.md
Evidencia: README.md dice "196 suites / 2090 tests (0 fail)". AGENTS.md dice "Suites: unit 2090/2090, integration 16/17 (440/444), e2e playwright 6/6". El número "196 suites" no coincide con ningún recuento real (unit 2090 tests no es lo mismo que 2090 suites).
Impacto: Desarrolladores pueden tener expectativas erróneas sobre cobertura de tests, potencialmente dejando código sin cubrir.
Riesgo: Medio
Regla violada: "Docs reflejan código" (checklist commit)
Causa raíz: README.md es auto-generado desde CONTEXT.md + registry.js; el conteo de suites puede estar obsoleto o usar método de conteo diferente.
Solución: Actualizar README con conteos reales de suites/tests proveniente de ejecuciones de test consistentes. Verificar qué significa "196 suites" y corregir o eliminar la afirmación.
Prioridad/Esfuerzo: P1 / XL

E13-02 | Soft delete "universal sin excepciones" contradice whitelist real en código y docs
Evidencia: CONTEXT.md regla 1: "NUNCA usar DELETE real — siempre activo = false". Sin embargo, whitelist explicit en CONTEXT.md y 06-SEGURIDAD.md: excepciones donde DELETE físico está OK - `datos_emergencia`, `empleado_banco`, `historico_empleados`, `nomina_exportaciones`. 06-SEGURIDAD.md sección 6.11 lista estas 4 tablas como excepciones. El módulo `_template` también tiene la regla "NUNCA DELETE real - usar soft delete (`activo = false`)" con esas mismas excepciones en la sección de excepciones.
Impacto: Desarrollador podría intentar delete físico en tablas de la whitelist y perder historial de auditoría crítico.
Riesgo: Alto
Regla violada: "Nunca eliminar datos sin auditoría previa" / whitelist soft-delete no documentada en todos los lugares
Causa raíz: La regla de "soft delete universal" se propagate sin resaltar las excepciones explícitas; la whitelist existe en código pero no se enfatiza suficiente en la documentación canónica.
Solución: Añadir sección explícita a CONTEXT.md y 06-SEGURIDAD.md resaltando las 4 tablas WHERE DELETE físico está permitido, y asegurar que todos los docs que mencionen soft delete también mencionen las excepciones. No quitar la regla NUNCA DELETE, solo aclara las 4 excepciones.
Prioridad/Esfuerzo: P0 / XL

E13-03 | `npm run sync:docs` gate es unidireccional y da falsa seguridad
Evidencia: `scripts/verify/sync-docs-registry.mjs` compara endpoints de registry.js (43) contra docs/13-REGLAS-API.md y reporta "In sync: true". Sin embargo, hay 250 endpoints documentados vs 43 registry - el check solo verifica que TODOS los endpoints del registry estén documentados, pero NO verifica que los endpoints documentados pertenezcan al registry (endpoints huérfanos o documentados de más). El modus operandi es: docs documentan subpaths y el check usa `isCoveredBy(d, p)` que valida si el doc path es igual o empieza con el path del registry.
Impacto: Los desarrolladores pueden pensar que la documentación de API está completa y actualizada, cuando en realidad hay 207 endpoints documentados que no corresponden a ningún módulo registry, o peor, la omisión de endpoints reales no cubiertos porque el check es solo "docs cubre registry", no "registry cubre docs".
Riesgo: Medio
Regla violada: "sync:docs pasa" es accepted como gate suficiente sin validación bidirectional
Causa raíz: El script está diseñado para validar conformidad de módulos nuevos (que todo endpoint nuevo esté documentado), no para auditar la completitud general de la documentación.
Solución: Ejecutar validación bidirectional (comparar registry contra docs y docs contra registry) o agregar un paso adicional que liste endpoints documentados que no están en registry. Considerar etiquetar el gate actual como "solo validación de nuevos módulos, no auditoría completa".
Prioridad/Esfuerzo: P1 / L

E13-04 | Script `scripts/health/check-db-status.mjs` referenciado en checklist pero no existe
Evidencia: El checklist "Antes de commit" incluye `[ ] npm run sync:docs pasa` y la documentación menciona `scripts/health/check-db-status.mjs` como ejemplo de script que "debería existir". Al inspeccionar `scripts/health/` solo existe `redis-health.mjs`; no hay `check-db-status.mjs`.
Impacto: Scripts de CI/CD o hooks de pre-commit que referencien este archivo fallarán o esperarán un archivo que no existe.
Riesgo: Bajo
Regla violada: Checklist de commit que referencia archivo inexistente
Causa raíz: Script fue mencionado/planeado en una versión anterior y quedó pendiente o fue eliminado sin actualizar la checklist.
Solución: Remover la referencia a `check-db-status.mjs` del checklist si no va a crearse, o crear el script si aún es necesario. Actualizar la documentación AGENTS.md para reflejar scripts reales.
Prioridad/Esfuerzo: P2 / XS

E13-05 | Documentación de auth frontend no especifica mecanismo cookie vs sessionStorage claramente
Evidencia: AGENTS.md y README documentan auth con JWT y cookie HTTP-only. La realidad del frontend-v2 (instance.ts usa `withCredentials: true` para cookies, client.ts también lee csrf-token de cookies). authStore.ts obtiene usuario vía `api.get<MeResponseData>(ENDPOINTS.AUTH.ME)` que usa axios con `withCredentials: true`. Sin embargo, la documentación no distingue entre: (a) cookie HTTP-only para el token de acceso (backend), vs (b) sessionStorage del navegador. El frontend usa cookies (con `withCredentials`) para mantener el session JWT, lo cual es consistente con la documentación "cookie HTTP-only", pero no documenta el uso adicional de `X-Empresa-ID` header inyectado automáticamente.
Impacto: Confusión sobre dónde vivirá el token (cookie vs almacenamiento local/session) y cómo se envían los headers extra.
Riesgo: Medio
Regla violada: Documentación inconsistente sobre el mecanismo de auth frontend
Causa raíz: La documentación se enfocó en el backend (jose, JWT) y dio por sentado el mecanismo frontend de cookies, sin documentar los headers adicionales que el inyecta el frontend (X-Empresa-ID, X-CSRF-Token).
Solución: Aclarar en la documentación frontend o en AGENTS.md que el frontend usa cookies con `withCredentials: true` para el JWT, y automáticamente inyecta `X-Empresa-ID` y `X-CSRF-Token` headers en requests mutantes. Documentar el flujo completo cookie→header injection.
Prioridad/Esfuerzo: P2 / M

E13-06 | Conteo de módulos consistente en todas partes
Evidencia: README.md dice "43 módulos · 196 suites / 2090 tests". AGENTS.md dice "43 rutas + licencia service-only = 44 dirs reales". El `src/modules/` tiene 44 directorios (incluyendo `master`, `modulos`, `_shared`, `_template`), pero los módulos "reales" de negocio son 43 (todos menos `_shared` y `_template`). registry.js tiene exactamente 43 entries con `factory: create...Module`. El `npm run sync:docs` reporta "Registry endpoints: 43". CONTEXT.md dice "43 módulos". Todo coincide.
Impacto: Ninguno - el conteo es consistente.
Riesgo: Ninguno
Regla violada: Ninguna
Causa raíz: Ninguna - todo está alineado.
Solución: Ninguna necesaria. Confirmar "OK verificados".
Prioridad/Esfuerzo: OK / —

E13-07 | DTOs Zod vs clases custom: consistente, sin discrepancia
Evidencia: CONTEXT.md regla 14: "DTOs son pure validation (Zod) — NUNCA queries DB en DTOs". src/modules/README.md: "DTOs son schemas Zod de validación pura — NUNCA ejecutan queries a la BD". El código efectivamente usa Zod schemas en todos los `src/modules/*/dto/*DTO.js`. No existe ningún DTO que ejecute queries a la BD; las validaciones que consultan BD viven en services/repositories. La convención prohibitiva "No: DTO Zod" (frente a "Service / Repository") en AGENTS.md se cumple estrictamente.
Impacto: Ninguno - la práctica está correcta y documentada.
Riesgo: Ninguno
Regla violada: Ninguna
Solución: Ninguna - confirmar "OK verificados".
Prioridad/Esfuerzo: OK / —

E13-08 | Colación PostgreSQL und-x-icu vs MySQL utf8mb4_unicode_ci: correctly documented
Evidencia: README dice "PostgreSQL 17 — UTF8 + und-x-icu". CONTEXT.md usa collation `und-x-icu` en todas las comparaciones SQL y menciona explícitamente "PostgreSQL 17 — UTF8 + und-x-icu — nombre lógico vía DB_NAME". No hay MySQL en el stack actual; el proyecto migró de MySQL a PostgreSQL 17 hace varias fases. La posible confusión del auditor (comparar `utf8mb4_unicode_ci` MySQL vs PostgreSQL) no aplica porque el proyecto usa PostgreSQL exclusivamente.
Impacto: Ninguno - la documentación es correcta para el stack actual.
Riesgo: Ninguno
Solución: Ninguna - confirmar "OK verificados".
Prioridad/Esfuerzo: OK / —

E13-09 | Credenciales demo consistentes en todos los fuentes
Evidencia: CONTEXT.md sección "Credenciales demo (después de `db:load` o `db:reset`): Login MASTER: master_admin / <MASTER_PASSWORD from .env>; Login EMPRESA: admin_demo / <MASTER_PASSWORD from .env>; Corporativo: "Grupo Demo AgroFace" (PRUEBA, vence +30 días); Empresa: "AgroFace Demo Principal" (codigo DEMO01). README.md repite exactamente lo mismo. seed-demo-data.mjs líneas 357-360 imprime exactamente estos credenciales al final del seeding. Las 3 fuentes (CONTEXT.md, README, seeders) son idénticas.
Impacto: Ninguno - las credenciales están debidamente documentadas y son consistentes.
Riesgo: Ninguno
Solución: Ninguna - confirmar "OK verificados".
Prioridad/Esfuerzo: OK / —

E13-10 | Cadena de middleware documentada coincide con implementación real
Evidencia: 13-REGLAS-API.md sección 13.2 documenta la cadena: authenticate → loadTenantContext → requireAccessLevel → checkLicencia → checkModulo('CODIGO') → permissionMiddleware → ValidationMiddleware → Controller. El código real en cada `routes/{nombre}.routes.js` de los módulos (ej. usuarios, empleados) sigue exactamente este orden. Las excepciones al checkModulo documentadas (rutas auth, master, device, uploads, roles, modulos, permisos, mis-permisos) coinciden con el código que tiene `SKIP_CONFORMITY` set en registry.js línea 131. El checkLicencia bypass master/sistema está implementado en `loadTenantContext` (E9-04). Todo es consistente.
Impacto: Ninguno - la documentación es precisa y sirve como referencia correcta.
Riesgo: Ninguno
Solución: Ninguna - confirmar "OK verificados".
Prioridad/Esfuerzo: OK / —

E13-11 | Rate limits documentados en 06-SEGURIDAD.md coinciden con implementación
Evidencia: 06-SEGURIDAD.md sección 6.4 tiene tabla completa de rate limits por ruta con límites y ventanas específicas (login: 5 intentos/15min, usuarios/*: 50/1min, sensitive ops: 5/15min, etc.). El `rateLimitMiddleware.js` implementa exactamente estos límites usando `rate-limit-redis` con store compartido cross-instancias PM2 (4 instancias comparten contador único, cambio de 2026-08-22 de `memory-store`). El código fuente efectivamente usa estos mismos valores. La auditoría 2026-08-22 documenta el migration de `memory-store` a `rate-limit-redis` justamente para que estos limites sean consistentes cross-instancia.
Impacto: Ninguno - documentación y código alineados.
Riesgo: Ninguno
Solución: Confirmar "OK verificados".
Prioridad/Esfuerzo: OK / —

E13-12 | CSRF protection documentada y implementada consistentemente
Evidencia: 06-SEGURIDAD.md sección 6.6 documenta CSRF con cookie `csrf-token` (httpOnly: false, sameSite: 'strict') y validación `cookie token === header token`. El `csrfMiddleware.js` implementa exactamente esta validación. El frontend-v2 también valida CSRF: instance.ts llama a `getCsrfToken()` y client.js lo envía en headers POST/PUT/PATCH/DELETE. El handshake cookie-header es consistente entre backend y frontend.
Impacto: Ninguno - flujo CSRF completo documentado y implementado.
Riesgo: Ninguno
Solución: Confirmar "OK verificados".
Prioridad/Esfuerzo: OK / —