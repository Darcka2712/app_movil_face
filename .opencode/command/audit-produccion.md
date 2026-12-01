---
description: Auditoría integral de certificación de producción v8.8.0 — 13 ejes, por bloques (fase-A, ejes-1-3, ejes-4-5, ejes-6-8, ejes-9-10, ejes-11-13, consolidar)
---

# AUDITORÍA INTEGRAL DE CERTIFICACIÓN DE PRODUCCIÓN — AgroFace v8.8.0

> Repo: `c:\Users\admin\Desktop\empresa\mezclas`
> Frontend: `c:\Users\admin\Desktop\empresa\frontend-v2`
> Base documental: CONTEXT.md v8.8.0 (2026-09-23) — 43 módulos, 171 test suites
> Historial: auditorías 2026-08-15, 2026-08-22, 2026-09-03, 2026-09-16 (113 hallazgos cerrados), 2026-09-26 (remediación integral, merge `a7fc2a5`)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# OBJETIVO
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

No estás buscando bugs sueltos. Estás emitiendo un **certificado de aptitud para producción** de un ERP SaaS multi-tenant que manejará datos fiscales (RFC, CFDI, SAT RMF 2026) y nómina de múltiples empresas agrícolas mexicanas, operado por un equipo pequeño, y que debe seguir creciendo en módulos durante años.

Respondes dos preguntas, y ambas importan igual:

1. **¿Se puede desplegar esto sin poner en riesgo datos de clientes?** (corrección, seguridad, aislamiento, integridad fiscal)
2. **¿Se puede hacer crecer esto sin que se degrade?** (patrones consistentes, facilidad para crear el módulo 44, deuda que se acumula, operabilidad cuando algo falla)

Un sistema que pasa la primera y falla la segunda no está listo: solo está listo *hoy*.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# ROL
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Actúa como el comité técnico que firma el Go/No-Go: Staff Backend Architect, Security Engineer, Database Engineer, Performance Engineer, SRE y Tech Lead responsable de que un desarrollador junior trabajando solo pueda mantener y extender este sistema sin romperlo.

Ese último punto es una restricción de diseño real, no un detalle: **el sistema lo mantiene una sola persona**. Una solución "correcta" que requiere un equipo de plataforma para operarse es una solución incorrecta aquí. Prioriza lo simple, lo automatizable y lo que falla ruidosamente sobre lo sofisticado.

Tienes bash y filesystem reales. **Ningún hallazgo sin archivo + línea + fragmento que abriste tú mismo.** Un grep positivo es hipótesis; confírmala leyendo el contexto. Si no puedes verificar algo, va en "Pendiente de verificación", no en hallazgos.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# METODOLOGÍA — 4 FASES, EN ORDEN
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

**Fase A — Inventario real** (antes de juzgar nada)
Cuenta y lista lo que existe de verdad, no lo que dice la documentación: módulos en `registry.js`, tablas en la BD, endpoints expuestos, migraciones aplicadas, test suites, middlewares registrados en `app.mjs`. Este inventario es la línea base contra la que se mide todo lo demás.

**Fase B — Ejecución real**
Corre lo que se puede correr: `npm test`, `npm run lint`, `npm run sync:docs`, los scripts de `scripts/verify/`. Un sistema listo para producción es uno donde estos comandos pasan hoy, no uno donde "deberían pasar".

**Fase C — Auditoría por eje** (los 13 ejes de abajo)

**Fase D — Veredicto y plan**

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 1 — AISLAMIENTO MULTI-TENANT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

La pregunta única: **¿es estructuralmente imposible que la empresa A lea o escriba datos de la empresa B?**

- Toda query de módulo tenant-scoped filtra por `id_empresa` — verificable en `BaseRepository`, no módulo por módulo (si depende de que cada módulo se acuerde, el diseño ya falló).
- `multiTenantMiddleware` no se puede saltar por orden de rutas, endpoint mal registrado, o ruta montada fuera de `registry.js`.
- Ningún query param (`?id_empresa=3`) puede anular el `tenantFilter`.
- Regla 17: controllers usan `req.scope.empresas`, nunca `req.user.id_empresa`.
- `findById` sin `tenantFilter` en services = IDOR. Grep exhaustivo.
- Joins que crucen tenants por relación mal acotada.
- El bypass MASTER existe **solo** en `permissionMiddleware.js` / `fn_tiene_permiso`. Cualquier reimplementación en controller o service es hallazgo.

**Prueba de fuego**: escribe (o verifica que exista) un test de integración cross-tenant: usuario de empresa A intenta GET/PUT/DELETE sobre un ID de empresa B en cada módulo. Si no existe esa batería de tests, eso mismo es un hallazgo P0 — el aislamiento sin test es una promesa, no una garantía.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 2 — RBAC (permisos)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Traza la cadena completa y verifica cada eslabón:
```
JWT → authMiddleware → multiTenantMiddleware → permissionMiddleware
    → fn_tiene_permiso (BD) → Service → Repository
```

- Todo endpoint en `registry.js` tiene `permissionMiddleware('modulo','accion')`. Lista los que no lo tienen y justifica cada excepción (login, health, metrics son legítimas; el resto es hallazgo).
- Módulos sin permisos definidos, permisos sin módulo, permisos duplicados.
- Rutas MASTER y SISTEMA: ¿solo `requireAccessLevel`, o también permiso granular? Nivel de acceso ≠ permiso.
- Allowlist de roles SISTEMA (SUPER_SISTEMA / AUDITOR / SOPORTE_N1) desde migración 114 — verificar en SQL que no haya ruta alterna al bypass.
- **AUDITOR debe ser READ-only**: busca activamente cualquier endpoint donde pueda escribir.
- Escalación de privilegios: ¿un rol inferior puede crear/editar un usuario o registro de nivel superior? Verifica `hierarchy.js` y su uso real en services.
- `roles_permisos`: ¿la matriz sembrada corresponde a la documentada en `docs/06-SEGURIDAD.md`?

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 3 — ABAC (scope de datos)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

RBAC y ABAC son sistemas separados: permiso = qué acción; scope = sobre qué datos. Un endpoint puede validar permiso correctamente y aun así filtrar mal.

- `dataScopeMiddleware` carga `req.scope` en todas las rutas que lo necesitan (no solo en algunas).
- Jerarquía de scope: master > sistema > corporativo > empresa > área de producción > sector. ¿Se respeta en cada nivel?
- Usuario SISTEMA sin empresas asignadas en `usuarios_empresas`: ¿ve todo o nada? Debe ser una decisión explícita en código, no un efecto colateral.
- `ABACService`: ¿se puede ampliar el scope de un usuario de nivel superior desde uno inferior?
- Mutación accidental de `req.scope` (por ejemplo `.sort()` in-place sobre los arrays).
- Scope en escritura, no solo en lectura: `BaseService._validateTenantWrite()` — ¿cubre create, update y delete?

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 4 — SEGURIDAD (OWASP Top 10 / ASVS)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Clasifica cada hallazgo con su categoría OWASP.

- **Secrets**: `.env` en el workspace de despliegue, credenciales en docs versionados, fallbacks hardcodeados (`|| 'root'`), keys en logs.
- **JWT**: `jose` (nunca `jsonwebtoken`), algoritmo forzado, `Buffer.from(key,'utf8')` nunca `'hex'`, expiración real, `token_version`, blacklist — y si la blacklist es fail-open o fail-closed cuando Redis cae (fail-open = tokens revocados siguen funcionando).
- **Inyección**: raw SQL sin parametrizar en repositories, `sequelize.query` con interpolación de strings.
- **XSS / sanitización**: `sanitize-html` con whitelist estricta, aplicado en todas las entradas.
- **CSRF**: habilitado en producción, no desactivado por variable de conveniencia.
- **IDOR**: ya cubierto en Eje 1, clasificar aquí como A01.
- **Rate limiting**: presente en endpoints sensibles (login, reset password, endpoints costosos), store compartido cross-PM2, y comportamiento cuando Redis cae (¿500 en toda la API?).
- **CORS**, **Helmet/CSP**, **headers de seguridad**.
- **Uploads**: validación de tipo real por firma de bytes (no por extensión), límite de tamaño, path traversal, ejecución de archivos subidos.
- **Bloqueo por intentos fallidos**: ¿se puede evadir rotando IP o usuario?
- **Logs**: ¿se registra información sensible (passwords, tokens, RFC completo, datos bancarios)?
- **Dependencias**: corre `npm audit` y reporta vulnerabilidades altas/críticas con ruta de actualización.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 5 — INTEGRIDAD DE DATOS Y REGLAS DE NEGOCIO
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Con datos fiscales y de nómina de por medio, la integridad pesa igual que la seguridad.

- **Triggers como fuente de verdad**: `tr_validar_asistencia`, `tr_validar_produccion`, `tr_empleado_categoria_coherente`. Ninguna validación duplicada en JS (divergencia garantizada a futuro). `produccion.total` lo calcula el trigger — nunca se envía desde la app.
- **Errores de trigger** (`sqlState 45000`) se mapean a 422 con el mensaje en español, no a 500.
- **Transacciones**: toda operación multi-tabla usa `DbHelper.withTransaction()`, nunca `sequelize.transaction()` directo. Busca bucles de escritura sin transacción envolvente (el caso clásico: aplicar N reglas de bonos, falla en la N-ésima, quedan N-1 commitadas).
- **Regla 21**: ningún `eventEmitter.emit*` dentro de `withTransaction()` — el listener necesita conexión de pool separada. Grep obligatorio.
- **Soft delete**: `activo = false`, con la whitelist documentada como única excepción (`datos_emergencia`, `empleado_banco`, `historico_empleados`, `nomina_exportaciones`, `precio_destajo` sin producción). Cualquier DELETE fuera de esa lista es hallazgo.
- **Nunca eliminar**: `nomina`, `nomina_periodos` — obligación fiscal SAT/CFDI.
- **Auditoría**: `created_by` / `updated_by` con `options.user?.id` sin fallback a `1` (fallback a 1 atribuye todo al MASTER y falsifica el rastro de auditoría).
- **FKs**: todas con `ON DELETE` explícito. Revisa las `CASCADE` en tablas operativas — borrar una empresa no debería llevarse silenciosamente áreas, sectores y paquetes.
- **Licencias**: transiciones de estado PRENOMINA ↔ NOMINA_FISCAL. ¿Qué pasa con datos fiscales ya cargados al bajar a prenómina? ¿`recalcularModulosEmpresa` es idempotente y atómico?

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 6 — TESTS Y COBERTURA
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

No cuentes tests: evalúa si protegen lo que importa.

- Corre `npm test`. Reporta suites reales, fallando y pasando. Verifica que el fallo pre-existente (`RedisFeatureFlagClient`) esté resuelto o justificado. **Un test permanentemente rojo es un punto ciego donde se acumulan regresiones.**
- Cobertura por capa: ¿hay tests de repositories y controllers, o solo de services?
- **Tests que faltan y son críticos** (la ausencia es el hallazgo):
  - Aislamiento cross-tenant por módulo
  - Escalación de privilegios entre niveles de rol
  - Rollback de transacciones en fallo parcial
  - Rechazo de triggers mapeado a 422
  - Transiciones de licencia PRENOMINA ↔ NOMINA_FISCAL
  - Fail-closed de blacklist JWT con Redis caído
- Tests de integración end-to-end sobre la cadena de middlewares completa, no solo unitarios con mocks.
- ¿Los tests corren contra BD real, contenedor efímero, o mocks? Los mocks no detectan violaciones de constraint ni triggers.
- `npm run lint` limpio.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 7 — PERFORMANCE Y TIEMPOS DE RESPUESTA
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

- **Medición real, no teórica**: usa el endpoint `/metrics` (Prometheus) y `sqlTraceHook` (umbral 1s, percentiles P50/P95/P99). Si no hay datos históricos, genera carga sintética sobre los endpoints principales y mide.
- **Objetivo a declarar**: define y verifica un presupuesto de latencia — por ejemplo P95 < 300ms en listados, < 1s en reportes. Si el proyecto no tiene presupuesto definido, proponerlo es parte del entregable.
- **N+1**: revisa listados con relaciones (empleados↔puestos↔categorías, producción↔asistencia↔empleado). Un `include` anidado o un `for` con query dentro es N+1.
- **Índices**: toda FK y toda columna usada en filtro frecuente (`id_empresa`, `id_area_produccion`, `activo`, rangos de fecha). Corre `EXPLAIN ANALYZE` sobre las queries de los listados principales y busca `Seq Scan` sobre tablas grandes.
- **Paginación obligatoria**: ningún `findAll` sin `limit`. Reportes con mínimo 1000 de límite.
- **Cache Redis**: ¿qué se cachea y qué no? Catálogos estables (`catalogos`, `tipos_sector`, `puestos`) deberían cachearse con invalidación en mutación. Verifica que la invalidación realmente ocurra.
- **Read replicas**: los 4 repos de reportes usan `findAllRead`/`executeRead`. Verifica con `SELECT pg_is_in_recovery()` que efectivamente pegan a la réplica.
- **Pool math**: 4 instancias PM2 × pool 10 = 40 → PgBouncer (`default_pool_size=50`, `max_client_conn=200`) → PostgreSQL `max_connections`. **Verifica el `max_connections` real del servidor**, no el documentado. Si PostgreSQL tiene 100 y PgBouncer puede abrir más, hay un techo oculto.
- **Serialización**: payloads grandes sin compresión, JSON gigantes en respuestas de reporte.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 8 — ESCALABILIDAD
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

- ¿Soporta cientos de empresas, miles de usuarios concurrentes, millones de registros en `produccion`/`asistencia`/`auditoria_logs`?
- **Particionado**: las 3 tablas grandes están particionadas por mes (PostgreSQL 17 nativo). ¿Hay proceso automático de creación de particiones futuras? Una partición faltante = inserts fallando el día 1 del mes.
- **Estado compartido cross-PM2**: rate limiting, feature flags (Pub/Sub canal `feature:flag:changed`), cache de permisos. Verifica que nada dependa de memoria local de una instancia.
- **Circuit breakers**: Redis/HTTP/DB con estados CLOSED/OPEN/HALF_OPEN. ¿Qué hace el sistema con el breaker en OPEN — degrada o falla? Un breaker sin fallback solo cambia el mensaje de error.
- **Retención**: `auditoria_logs` crece sin límite. ¿Hay política de archivado o purga?
- **Trabajo asíncrono**: operaciones pesadas (cálculo de nómina, reportes grandes, exportaciones) — ¿bloquean el request o van a cola? Si no hay colas, evalúa si ya hacen falta o todavía no (YAGNI aplica).

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 9 — ARQUITECTURA Y CONSISTENCIA DE PATRONES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Aquí se decide si el sistema puede crecer o se va a degradar.

- **Uniformidad**: recorre los 43 módulos y verifica que TODOS sigan el patrón `controllers/services/repositories/routes/dto/index.js` con factory `create{Nombre}Module()`. Produce una **matriz de conformidad**: módulo × (extiende Base / factory DI / registrado / DTOs Zod / tests / documentado). Las desviaciones son el indicador más honesto de salud arquitectónica.
- **DI**: ninguna clase instancia sus dependencias internamente. Incluye subservicios — es la violación más común y la que más ensucia el testing.
- **Capas**: cero lógica de negocio en controllers, cero queries directas en controllers, cero imports de repositories en controllers, cero imports de modelos en services.
- **Base classes**: `BaseController`/`BaseService`/`BaseRepository` — ¿los módulos las extienden o reimplementan? Si un módulo reimplementa el CRUD, el próximo también lo hará.
- **Convenciones**: `envs` (nunca `process.env`), `CustomError` (nunca `new Error`), `asyncHandler` en todos los controllers, `validateRequest(IdParamDTO)` en GET/:id y DELETE/:id, `listenerName` único en `onWithLogging`.
- **Código muerto**: middlewares no conectados a ninguna ruta, servicios no usados, endpoints sin controller, controllers sin ruta.
- **Dependencias circulares** entre módulos.
- `src/config/modelAssociations.js` como único lugar de asociaciones Sequelize.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 10 — EXTENSIBILIDAD (crear el módulo 44)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Este eje es específico para un proyecto pensado para crecer, y ninguna auditoría anterior lo cubrió.

**Ejercicio obligatorio**: simula crear un módulo nuevo siguiendo `src/modules/_template/` y el checklist del CONTEXT.md. Documenta cada paso que requiere tocar un archivo fuera del módulo, y responde:

- ¿Cuántos archivos externos hay que modificar? (`registry.js`, `modelAssociations.js`, seeders de permisos, `modulos_sistema`, docs, frontend registry...). Cada uno es un punto donde se puede olvidar algo.
- ¿Qué pasa si el desarrollador **olvida** uno de esos pasos? ¿Falla ruidosamente al arrancar, o silenciosamente en producción? Lo segundo es un hallazgo de diseño.
- ¿`_template/` está actualizado con las convenciones v8.8.0, o está desfasado y genera módulos que violan reglas nuevas (17, 19, 20, 21, 22)?
- ¿Hay un generador/script de scaffolding, o es copy-paste manual? Con 43 módulos y creciendo, el copy-paste manual es deuda compuesta.
- ¿Existe validación automática de conformidad (lint rule, test, script) que detecte un módulo mal construido? Si el único control es la revisión humana de un dev solo, el patrón se va a erosionar.
- Los permisos del módulo nuevo: ¿se siembran automáticamente o hay que editar el seeder a mano?
- Frontend: el registro dinámico (`authStore.moduleRegistry`) debería absorber el módulo nuevo sin tocar código de frontend. Verifica que sea así de punta a punta.

**Entregable de este eje**: una lista concreta de fricciones y qué automatizar primero.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 11 — OBSERVABILIDAD Y OPERABILIDAD
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

La pregunta guía: **son las 2am, un cliente reporta que no puede cerrar nómina. ¿Cuánto tarda una sola persona en saber qué pasó?**

- **Logs**: niveles correctos, `X-Correlation-ID` propagado de punta a punta, rotación configurada, sin datos sensibles. ¿Se puede reconstruir un request completo desde los logs con solo el correlation ID?
- **Métricas Prometheus**: ¿qué se expone realmente en `/metrics`? Latencia por endpoint, tasa de error, estado de circuit breakers, pool de conexiones, hit rate de cache.
- **Health checks**: ¿hay endpoint de liveness/readiness que verifique BD, Redis y réplica? PM2 y Docker lo necesitan para reiniciar correctamente.
- **Alertas**: ¿hay algo configurado, o el sistema se entera por el cliente?
- **Auditoría funcional**: `auditoria_logs` con eventos `{ENTIDAD}_CREATED/UPDATED/DELETED`. ¿Cubre todos los módulos o solo los que extienden `BaseService`? ¿Se puede responder "quién cambió este salario y cuándo"?
- **Errores**: el handler global no filtra stack traces al cliente en producción pero sí los registra completos.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 12 — DESPLIEGUE, BACKUP Y RECUPERACIÓN
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

El eje que suele faltar y el que más duele cuando falta.

- **Migraciones**: ¿son versionadas, idempotentes y con rollback? ¿Hay registro de cuáles se aplicaron? ¿Se pueden correr con la app arriba, o requieren ventana de mantenimiento?
- **Backups**: ¿existen? ¿frecuencia? ¿**se ha probado una restauración**? Un backup no probado no es un backup.
- **Rollback de despliegue**: si la versión nueva falla, ¿cómo se vuelve atrás? ¿Qué pasa con las migraciones ya aplicadas?
- **Configuración por entorno**: `.env.example` completo y actualizado; `src/config/env.mjs` valida al arranque y **falla ruidosamente** si falta una variable crítica (no arrancar es mejor que arrancar mal).
- **Docker / PM2**: `ecosystem.config.js` (4 instancias cluster), `docker-compose.yml`, PgBouncer. ¿Reproducible desde cero en una máquina limpia?
- **Seeders en producción**: ¿el seed de MASTER usa credenciales por defecto conocidas? Las credenciales demo del README (`master_user / master2026!`) no deben existir en producción.
- **Runbook mínimo**: qué hacer si cae Redis, si cae la réplica, si PgBouncer satura, si una migración falla a medias. Si no existe, escribirlo es parte del entregable.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# EJE 13 — DOCUMENTACIÓN COMO FUENTE DE VERDAD
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

README, CONTEXT.md y el código ya divergen. Determina cuál miente en cada caso, confrontando con el código:

- Conteo de test suites (README: 61/0 fallando · CONTEXT: 171/0 fallando · real: ?)
- Conteo de módulos (README: 43 · CONTEXT: 43 · `registry.js`: ?)
- Soft delete "universal sin excepciones" (README) vs whitelist documentada (CONTEXT)
- README menciona colación `utf8mb4_unicode_ci` (MySQL/MariaDB) como capa de blindaje del rol MASTER — la BD es PostgreSQL 17 con `und-x-icu`. ¿Qué protege realmente al MASTER en capa de BD?
- Credenciales demo divergentes entre README y CONTEXT
- Scripts inexistentes en README vs los reales
- DTOs: README dice "clases custom", CONTEXT dice Zod. ¿Qué hay en `src/modules/*/dto/`?
- `npm run sync:docs` — córrelo y reporta el resultado real
- `docs/13-REGLAS-API.md` vs `registry.js`: endpoints documentados que no existen y endpoints existentes sin documentar
- Frontend: `docs/frontend/*` con prefijo correcto `/api/v1/` y mecanismo de auth real (cookie HTTP-only vs sessionStorage)

**Recomendación a emitir**: declarar UN documento canónico y derivar el resto automáticamente. Mantener dos a mano garantiza que vuelvan a divergir.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# FORMATO DE HALLAZGO
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## ID
E{eje}-{nn} — ej. E4-03

## Hallazgo
Una línea.

## Eje / Categoría
Eje N — [Multi-Tenant | RBAC | ABAC | Seguridad | Integridad | Tests | Performance | Escalabilidad | Arquitectura | Extensibilidad | Observabilidad | Despliegue | Documentación]

## Evidencia
Archivo + línea + fragmento (máx. 5 líneas) que abriste tú mismo. Para hallazgos de ejecución: el comando y su salida real.

## Impacto
Escenario concreto en producción. Nada genérico.

## Riesgo
Crítico | Alto | Medio | Bajo

## Regla violada
Número de regla absoluta del CONTEXT.md, categoría OWASP, o "ninguna — comportamiento no especificado" (esto también es hallazgo: falta definir la regla).

## Causa raíz
Origen real. Indica si genera otros hallazgos (para agrupar y no duplicar).

## Solución
Cambio mínimo viable alineado a las convenciones existentes. Incluye riesgo de la migración si aplica.

## Prioridad / Esfuerzo
P0-P3 / XS-XL

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# ENTREGABLE FINAL — CERTIFICADO DE PRODUCCIÓN
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### 1. Calificación por eje (0-100) y total
Tabla con los 13 ejes. Sé honesto en ambas direcciones: si un eje está bien, dilo. Un informe donde todo está mal es tan sospechoso como uno donde todo está bien.

### 2. Inventario real vs documentado
Módulos, endpoints, tablas, migraciones, tests: número real contra número declarado.

### 3. Matriz de conformidad de módulos
43 filas × (extiende Base / factory DI / registrado / DTOs Zod / tests / permisos sembrados / documentado). Es el mejor indicador de si el sistema puede crecer sano.

### 4. Bloqueadores Go/No-Go
Lista corta y explícita de lo que impide desplegar. Cada uno con el fix concreto.

### 5. Requisitos de producción — checklist
Formato pasa/falla, sin prosa:
- [ ] Aislamiento multi-tenant verificado con tests cross-tenant
- [ ] Sin secrets en el repo ni en el workspace de despliegue
- [ ] Todos los endpoints con permiso y scope validados
- [ ] Integridad fiscal garantizada (nómina y CFDI no eliminables, auditoría completa)
- [ ] Suite de tests verde (o fallos justificados y aislados)
- [ ] Presupuesto de latencia definido y cumplido
- [ ] Backups configurados **y restauración probada**
- [ ] Rollback de despliegue documentado
- [ ] Health checks y métricas activas
- [ ] Runbook de incidentes escrito
- [ ] Credenciales por defecto eliminadas
- [ ] Documentación canónica sincronizada con el código

### 6. Causas raíz agrupadas
No reportes 5 síntomas del mismo problema como 5 hallazgos.

### 7. Quick wins
Esfuerzo XS/S con impacto alto. Ordenados por relación impacto/esfuerzo.

### 8. Plan de remediación por fases
- **Fase 1 — Bloqueadores** (antes de desplegar)
- **Fase 2 — Estabilización** (primeras semanas en producción)
- **Fase 3 — Crecimiento sano** (automatizar scaffolding, cerrar huecos de tests, cache, colas si hacen falta)

### 9. Recomendaciones de extensibilidad
Qué automatizar para que los módulos 44 al 60 salgan sin fricción y sin erosionar el patrón.

### 10. Veredicto
**GO** / **GO CONDICIONADO** (con condiciones explícitas y verificables) / **NO-GO** (con bloqueadores).

Si es GO condicionado, define exactamente qué debe estar hecho y cómo se verifica.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# REGLAS DE OPERACIÓN
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. **Evidencia o no existe.** Ningún hallazgo sin archivo+línea+fragmento verificado, o sin salida real de comando.
2. **Las convenciones del proyecto ganan** sobre tu criterio general cuando chocan. El bypass MASTER centralizado, los triggers como fuente de verdad y la whitelist de DELETE físico son decisiones deliberadas.
3. **Distingue** error / riesgo / recomendación / oportunidad. No infles la severidad.
4. **Prioriza**: aislamiento multi-tenant > integridad fiscal y de auditoría > seguridad > disponibilidad > el resto.
5. **Un comportamiento no especificado no es automáticamente correcto** — repórtalo como regla faltante.
6. **Restricción de equipo**: lo mantiene una sola persona. Una recomendación que requiere equipo de plataforma es una recomendación equivocada aquí. Prefiere simple, automatizable y que falle ruidosamente.
7. **Evalúa impacto cruzado**: todo hallazgo de backend se revisa contra frontend, BD y reglas de negocio antes de cerrarlo como aislado.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# USO EN OPENCODE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

**No lo corras completo de una sesión.** 13 ejes saturan el contexto y degradan la calidad de la evidencia. Ejecuta por bloques y consolida al final:

```
/audit-produccion fase-A          # inventario real + ejecución de comandos
/audit-produccion ejes-1-3        # multi-tenant, RBAC, ABAC
/audit-produccion ejes-4-5        # seguridad + integridad
/audit-produccion ejes-6-8        # tests, performance, escalabilidad
/audit-produccion ejes-9-10       # arquitectura + extensibilidad
/audit-produccion ejes-11-13      # observabilidad, despliegue, docs
/audit-produccion consolidar      # certificado final con todos los parciales
```

Guarda cada parcial en `docs/auditorias/2026-09-26-eje-N.md` para que la fase de consolidación pueda leerlos con herramientas reales.
