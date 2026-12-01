# DOCUMENTO MAESTRO DE REFERENCIA — Sistema AgroFace v4.4.0

> Generado: 2026-07-01
> Propósito: Contexto inicial completo para cualquier agente que necesite entender el sistema sin haberlo visto antes

---

## 1. RESUMEN EJECUTIVO DEL SISTEMA

**AgroFace** es un sistema de gestión agrícola empresarial (ERP agrícola) construido como API REST con Node.js/Express y PostgreSQL 17. Es 100% backend — no existe frontend (sin React, Vue, ni ningún framework UI). La API sirve datos a un frontend externo vía endpoints REST documentados con Swagger.

### Stack fundamental
- **Runtime**: Node.js >21.6.2, ESM puro (`import/export`), módulos `.mjs` para config y entry point, `.js` para módulos de negocio
- **Framework**: Express 4.21.2
- **ORM**: Sequelize 6.37.3 con queries raw para operaciones complejas
- **Base de datos**: PostgreSQL 17, collation `und-x-icu`, charset UTF8
- **Auth**: JWT vía `jose` (HS256), Redis para blacklist + token version check
- **Cache**: Redis 7 (TTL 900s por defecto)
- **Validación**: Zod 4.4.3
- **Logs**: Winston 3.11.0 con rotación diaria de archivos
- **Procesos**: PM2 5.4.3 en modo cluster (4 instancias)
- **Testing**: Jest 29.7.0 — 56 suites, 872 tests, coverage thresholds 60/65/70%
- **Linting**: ESLint 9.22.0 flat config (`eslint.config.mjs`)
- **Monitoreo**: Prometheus (`prom-client` 15.1.3) + Grafana (dashboard auto-provisionado)

### Tamaño del código
| Métrica | Valor |
|---------|-------|
| Archivos `.js` en `src/` | 410 |
| Archivos `.mjs` en `src/` | 6 |
| Archivos SQL de migración | 15 |
| Archivos de test | 56 |
| Módulos de negocio activos | 38 |
| Servicios | 67 |
| Controladores | 41 |
| Rutas | 39 archivos, ~220 endpoints |
| Middlewares | 17 |
| Repositorios | 38 |
| Schemas/models Sequelize | 38 |
| Tablas en BD | 37 |

### Estado de madurez
El sistema está en producción (v4.4.0). Tiene Docker Compose con 7 servicios (postgres, redis, app, nginx, prometheus, grafana, backup-cron), PM2 en cluster, logging estructurado, monitoreo Prometheus/Grafana, y 872 tests automatizados. La arquitectura en capas (Route→Controller→Service→Repository→Model) es consistente. Se han completado recientemente refactorizaciones mayores: migración de Joi a Zod, migración de jsonwebtoken a jose, extracción de AuthService, y descomposición de 5 god services.

---

## 2. STACK Y CONFIGURACIÓN

### 2.1 Dependencias de Producción (21)

| Paquete | Versión | Propósito real |
|---------|---------|----------------|
| express | 4.21.2 | Framework HTTP |
| sequelize | 6.37.3 | ORM — definición de modelos y relaciones |
| pg | 8.20.0 | Driver PostgreSQL |
| jose | 5.9.6 | JWT (sign/verify) |
| redis | 4.7.1 | Cliente Redis — caché + token blacklist |
| winston | 3.11.0 | Logger estructurado |
| winston-daily-rotate-file | 5.0.0 | Rotación diaria de archivos de log |
| zod | 4.4.3 | Validación de schemas |
| multer | 1.4.5-lts.1 | Upload de archivos |
| bcrypt | 5.1.1 | Hashing de contraseñas |
| helmet | 8.0.0 | Seguridad HTTP (headers) |
| cors | 2.8.5 | CORS |
| compression | 1.7.4 | Compresión gzip |
| cookie-parser | 1.4.7 | Parseo de cookies |
| express-rate-limit | 7.5.0 | Rate limiting |
| prom-client | 15.1.3 | Métricas Prometheus |
| swagger-jsdoc | 6.2.8 | Generación de spec Swagger |
| swagger-ui-express | 5.0.1 | UI de Swagger |
| nodemailer | 6.9.16 | Correo electrónico |
| pm2 | 5.4.3 | Process manager |
| pdfkit | 0.17.1 | Generación de PDFs |
| he | 1.2.0 | Escape de entidades HTML |

### 2.2 Variables de Entorno

| Variable | Propósito | Default |
|----------|-----------|---------|
| PORT | Puerto del servidor | 3002 |
| MODE | Modo (development/production) | development |
| DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME | Conexión PostgreSQL | localhost/5432/-/-/agroface |
| SECRET_JWT_KEY | Clave JWT | - (obligatoria) |
| REDIS_HOST/REDIS_PORT/REDIS_DB/REDIS_TTL/REDIS_PASSWORD | Conexión Redis | localhost/6379/0/900/- |
| FRONTEND_URL | URL frontend para CORS | https://solicitudmezclas.portalrancho.com.mx |
| CSRF_ENABLED | Protección CSRF | true |
| FEATURE_FLAGS_ENABLED | Feature flags | true |
| PROMETHEUS_PORT/GRAFANA_PORT | Monitoreo | 9090/3001 |

### 2.3 Docker Compose (7 servicios)
postgres:17-alpine, redis:7-alpine, app (build local), nginx:alpine, prom/prometheus:v2.55.0, grafana/grafana:11.3.0, backup-cron (node:24-alpine)

### 2.4 Scripts Clave
`npm start` (producción), `npm run dev` (hot-reload), `npm test` (unit), `npm run test:all` (completo), `npm run seed:all` (seeders), `npm run migrate` (migraciones), `npm run docker:up` (Docker)

---

## 3. ESQUEMA DE BASE DE DATOS COMPLETO

### 3.1 Dominios (37 tablas)

**Estructura Corporativa**: corporativo → empresas → ranchos → sectores (+ tipos_sector), areas

**RRHH**: categorias_empleados → puestos → empleados → contratos, datos_emergencia, datos_fiscales_empleado, empleado_banco, historico_empleados

**Catálogos**: catalogos (polimórfico: tipo + codigo)

**Producción**: asistencia, produccion, item_destajo, precio_destajo, cultivos, variedades

**Nómina**: nomina_periodos, nomina, nomina_exportaciones, bonos_reglas, bonos_aplicados

**RBAC**: sistemas → modulos → permisos → roles_permisos → roles → usuarios + usuarios_empresas + usuarios_ranchos (ABAC), acciones

**Auditoría**: auditoria_logs

**IoT**: dispositivos

### 3.2 Triggers (4)
- `tr_validar_asistencia`: valida empleado/empresa/categoría/rancho-area según es_campo
- `tr_validar_produccion`: valida FK, cantidad>0, precio>=0, **calcula total = cantidad * precio_unitario**
- `tr_empleado_categoria_coherente`: valida puesto.categoría = empleado.categoría
- `tr_set_updated_at`: actualiza updated_at en 26+ tablas

### 3.3 Stored Procedure (1)
`sp_calcular_nomina(p_id_empresa, p_periodo_inicio, p_periodo_fin, p_tipo_nomina)`

### 3.4 Migraciones: 32 archivos SQL en orden cronológico (init → triggers → 001-032)

---

## 4. INVENTARIO DE SERVICIOS (67)

### Base (3)
BaseService, BaseRepository, BaseController — CRUD genérico + hooks + eventos

### Transversales (2)
PermissionService, PermissionTreeService

### Módulo único (servicio simple)
areas, catalogos, categorias, contratos, corporativo, dispositivos, empresas, item_destajo, modulos, nomina_periodos, permisos, precio_destajo, produccion, puestos, ranchos, roles, sectores, sistemas, tipos_sector, uploads, variedades, bonos_reglas, bonos_aplicados, nomina

### Descompuestos (sub-servicios extraídos)
- **acciones** (3): AccionesService + ValidationService + ReportService
- **auditoria_logs** (5): AuditoriaLogsService + QueriesService + ReportService + AnalyticsService + AuditService
- **cultivos** (3): CultivoService + TipoCultivoService + VariedadService
- **datos_emergencia** (4): DatosEmergenciaService + QueriesService + ValidationService + ReportService
- **datos_fiscales** (4): DatosFiscalesService + QueriesService + ValidationService + ReportService
- **datos_fiscales_empleado** (4): Main + Queries + Validation + Report
- **empleado_banco** (4): Main + Queries + Validation + Report
- **historico_empleados** (3): Main + Queries + Report
- **nomina_exportaciones** (4): Main + Queries + FileService + Report
- **device** (2 standalone): DeviceAsistenciaService, DeviceProduccionService
- **usuarios** (3): UsuarioService + AuthService + ABACService

### Standalone (no extienden BaseService)
24 servicios: todos los sub-servicios extraídos + device + auth + ABAC

---

## 5. INVENTARIO DE CONTROLADORES (41)

Todos extienden BaseController excepto:
- DeviceAsistenciaController (standalone, asyncHandler manual)
- DeviceProduccionController (standalone, asyncHandler manual)

Controllers con lógica extra: EmpleadoController (24 endpoints, upserts multi-tabla), AuditoriaLogsController (28 endpoints), UsuarioController (login/refresh/reset/logout), RolesController (clone + sync + tree), NominaPeriodosController (estados + cierre + pago)

---

## 6. INVENTARIO COMPLETO DE RUTAS (~220 endpoints)

### Resumen por módulo

| Prefijo | Endpoints | Módulo |
|---------|-----------|--------|
| /api/usuarios | 16 | usuarios (login, CRUD, ABAC, password reset) |
| /api/empleados | 24 | empleados (CRUD, search, multi-table, upserts) |
| /api/auditoria | 28 | auditoria_logs (20 getters, CRUD, export, limpiar) |
| /api/roles | 9 | roles (CRUD, clone, sync perms, tree) |
| /api/sistemas | 10 | sistemas (CRUD, estadisticas, cache) |
| /api/nomina-periodos | 11 | nomina_periodos (CRUD, estados, procesos) |
| /api/device | 7 | device (asistencia/produccion IoT, X-Device-Key) |
| Bonus: /api/ | 5 | health, docs, etc. |
| Resto (31 módulos) | 5-8 c/u | CRUD estándar |

### Patrón de middleware (rutas protegidas)
```
authenticate → loadTenantContext → requireAccessLevel(N) →
[readRateLimit/writeRateLimit/sensitiveOperationRateLimit] →
[sanitizeFormData] → [validateRequest(DTO)] →
permissionMiddleware(module, action) → controller.method
```

### Rutas sin auth (4)
POST /api/usuarios/login, /refresh, /request-password-reset, /reset-password

### Rutas device (X-Device-Key en vez de JWT, 7)
POST /api/device/asistencia/entrada, /asistencia/salida, /produccion
GET /api/device/empleados, /produccion/hoy, /cultivos, /items

---

## 7. INVENTARIO DE MIDDLEWARES (17)

| Middleware | Ubicación | Rol |
|-----------|-----------|-----|
| authMiddleware | Global | JWT verify + Redis blacklist + token_version |
| multiTenantMiddleware | Global | Inyecta id_empresa/id_rancho desde JWT. Exporta requireAccessLevel() |
| dataScopeMiddleware | Global | Carga ABAC scope (empresas/ranchos asignados) |
| permissionMiddleware | Rutas | Verifica fn_tiene_permiso(). Bypass MASTER |
| ValidationMiddleware | POST/PUT | Valida body contra Zod schema |
| sanitizationMiddleware | POST/PUT | Limpia XSS/SQL injection |
| rateLimitMiddleware | Rutas | 4 limiters: read(100/m), write(20/m), sensitive(5/m), auth(10/m) |
| correlationMiddleware | Global | X-Correlation-ID |
| cors | Global | CORS |
| error500Middleware | Global (último) | Handler errores + sqlState 45000 → 422 |
| validateJsonMiddleware | Global | Content-Type check |
| csrfMiddleware | Global (condicional) | CSRF double-submit cookie |
| cacheMiddleware | Roles/Sistemas | Redis cache con TTL |
| uploadMiddleware | /api/uploads | Multer config |
| authenticateDevice | /api/device | X-Device-Key auth (no JWT) |
| prometheusMiddleware | Global | Métricas HTTP |

---

## 8. INVENTARIO DE UTILS (15)

asyncHandler, dbHelper, logger, hierarchy (NIVEL_ACCESO, tieneAutoridad), retryOperation (CircuitBreaker), cacheManager, featureFlags, swagger, tokenBlacklist, redisCache, prometheusMetrics, constants, cacheKeyBuilder, DatabasePoolMonitor, MaintenanceService

**Código muerto**: Ninguna función util sin referencia de import encontrada.

---

## 9. PATRONES REALES

| Patrón | Estado | Detalle |
|--------|--------|---------|
| Arquitectura | ✅ Consistente | Route→Controller→Service→Repository→Model |
| DI | ✅ Factory pattern | createXxxModule() en cada index.js, registrado en registry.js |
| Errores | ✅ Consistente | 15 clases CustomError, NUNCA new Error() |
| Respuesta API | ✅ Consistente | { success, data } / { success, message } |
| Multitenant | ✅ Consistente | Filtro id_empresa en services + scope ABAC |
| Transacciones | ⚠️ Parcial | Algunas multi-tabla sin transacción |
| Validación | ✅ Dual | Zod en middleware + validación negocio en service |
| Nomenclatura | ✅ Consistente | PascalCase clases, camelCase vars, snake_case BD |
| Soft delete | ✅ Universal | activo = 0/1 en todas las tablas |
| Rate limiting | ✅ Completo | 4 niveles de rate limit |
| Cache | ✅ Redis | Middleware específico para roles/sistemas |
| Sub-service delegation | ✅ Post-refactor | Auto-binding via prototype iteration |

---

## 10. FRONTEND

**No existe.** Proyecto 100% backend. Consumido por frontend externo.

---

## 11. FLUJOS CRÍTICOS TRAZADOS (3 completos en documento completo)

1. **Login**: POST /api/usuarios/login → sanitizeFormData → authRateLimit → AuthService (bcrypt, jose JWT, Redis)
2. **Producción IoT**: POST /api/device/produccion → authenticateDevice → DeviceProduccionService (valida device, empleado, asistencia, cultivo, item) → trigger calcula total
3. **Crear empleado**: POST /api/empleados → middleware chain completa → EmpleadoService (valida categoría, rancho/area, puesto, unicidad)

---

## 12. MAPA DE DEPENDENCIAS

**Módulos dios**: EmpleadoService (importado por 6 módulos), core/base/* (todos), CustomError (todos), EventEmitter (~25)

**Dependencias circulares**: No detectadas (lazy imports evitan ciclos)

**Módulos aislados**: corporativo, tipos_sector, uploads

---

## 13. GLOSARIO

| Término | Significado |
|---------|------------|
| Corporativo | Nivel raíz de jerarquía. Dueño de empresas |
| Empresa | Entidad legal/fiscal |
| Rancho | Unidad productiva agrícola |
| Sector | División física dentro de rancho (parcela) |
| Cultivo | Plantación específica |
| Destajo | Pago por unidad producida |
| Asistencia | Registro entrada/salida |
| Dispositivo | IoT para asistencia/producción |
| Catálogo | Tabla polimórfica para valores enumerados |

---

## 14. PREGUNTAS ABIERTAS

1. Frontend externo no presente en este repo — ¿dónde está?
2. CI/CD en `.github/` no auditado
3. BD de producción asume mismo esquema que migraciones
4. Feature flags activos en producción no verificados

---

*Documento Maestro de Referencia v1.0 — 2026-07-01*
*AgroFace v4.4.0 — Auditoría de Reconocimiento Total*
