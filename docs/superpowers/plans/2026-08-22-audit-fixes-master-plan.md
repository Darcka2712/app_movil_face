# Plan Maestro de Ejecución — Fixes Auditoría Integral AgroFace

> **Para agentes trabajadores:** SUB-SKILL REQUERIDO: Usar `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para implementar este plan tarea por tarea. Los pasos usan checkbox (`- [ ]`) para seguimiento.

**Objetivo:** Resolver los 67 hallazgos de la auditoría integral (15 P0 críticos, 15 P1 altos, 18 P2 medios, 27 P3 bajos) y llevar el sistema a estado **Go para producción**.

**Arquitectura:** Plan por fases secuenciales con dependencias claras. Cada fase produce software funcional y testeable. Fases 1-3 son **bloqueadores Go/No-Go**. Fases 4-7 son mejoras pre/post Go-Live.

**Stack Tecnológico:** Node.js 24+ ESM + Express + PostgreSQL 17 + Sequelize 6 + Zod 4 + JWT (jose) + Redis + React 19 + Vite + TypeScript + Tailwind 4 + TanStack Query 5 + Zustand 5

---

## Restricciones Globales

- **ESM puro** en backend (`.mjs`), híbrido en modules (`.js`)
- **Factory + DI** obligatorio: Repository → Service → Controller → Routes
- **Zod DTOs** en `src/modules/*/dto/` — validación pura, sin queries BD
- **CustomError hierarchy** — NUNCA `new Error()`
- **Soft delete universal** — `activo = false` (0/1), NUNCA DELETE físico
- **JWT con `jose`** — HS256 only, UTF-8 key encoding, `token_version` invalidation
- **Multi-tenant** — Scope ABAC via `req.scope` + `empresa_modulos` única fuente
- **RBAC en BD** — `fn_tiene_permiso()` centraliza permisos + categorías por nivel
- **Tests TDD** — Test falla → Implementa → Test pasa → Commit
- **Commits atómicos** — Un fix = Un commit con mensaje convencional

---

## FASE 0: PREPARACIÓN Y DOCUMENTACIÓN (Semana 0)

### Task 0.1: Actualizar Documentación de Auditoría

**Archivos:**
- Crear: `docs/AUDITORIA-EJECUTIVA-2026-08-22.md` (reporte ejecutivo final)
- Crear: `docs/AUDITORIA-HALLAZGOS-COMPLETOS-2026-08-22.md` (lista completa 67 hallazgos)
- Actualizar: `docs/CHANGELOG.md` (añadir sección "Auditoría 2026-08-22: Fixes planificados")

- [ ] **Paso 1:** Crear reporte ejecutivo markdown con estructura estándar
- [ ] **Paso 2:** Generar lista completa de hallazgos con IDs, severidad, esfuerzo
- [ ] **Paso 3:** Actualizar CHANGELOG con versión de auditoría
- [ ] **Paso 4:** Commit docs

```bash
git add docs/AUDITORIA-*.md docs/CHANGELOG.md
git commit -m "docs: add full audit report 2026-08-22 with 67 findings"
```

### Task 0.2: Actualizar codebase-memory con Hallazgos Críticos

**Archivos:**
- Ejecutar: `codebase-memory_index_repository` (refresh index)
- Crear ADR: `codebase-memory_manage_adr` para decisiones de arquitectura

- [ ] **Paso 1:** Re-indexar repositorio completo
- [ ] **Paso 2:** Crear ADR para cada decisión crítica (PgBouncer, Read Replicas, Circuit Breaker, Versionado API)
- [ ] **Paso 3:** Taggear nodos afectados en grafo (marcar como "audit-fix-pending")

```bash
# Re-index
codebase-memory_index_repository --repo_path C:\Users\admin\Desktop\empresa --mode full

# Crear ADRs (ejemplo)
codebase-memory_manage_adr --project C-Users-admin-Desktop-empresa --mode update --sections "PgBouncer,ReadReplicas,CircuitBreaker,APIVersioning" --content "..."
```

### Task 0.3: Configurar Entorno de Desarrollo para Fixes

**Archivos:**
- Verificar: `.env.test` para tests
- Crear: `scripts/audit/verify-fix.mjs` (script verificación post-fix)
- Configurar: Git hooks pre-commit para lint + test

- [ ] **Paso 1:** Crear script verificación automatizada
- [ ] **Paso 2:** Verificar `npm test` pasa (baseline 61 suites)
- [ ] **Paso 3:** Commit config

---

## FASE 1: INFRAESTRUCTURA CRÍTICA (Semana 1-2) — BLOQUEADORES GO/NO-GO

### Task 1.1: Instalar y Configurar PgBouncer

**Archivos:**
- Crear: `docker/pgbouncer/pgbouncer.ini`
- Crear: `docker/pgbouncer/userlist.txt`
- Modificar: `docker-compose.yml` (añadir servicio pgbouncer)
- Modificar: `src/db/DatabaseConnection.mjs` (pool max: 10, host: pgbouncer:6432)
- Modificar: `ecosystem.config.js` (verificar instancias PM2)

**Interfaces:**
- Consume: PostgreSQL 17 en puerto 5432
- Produce: Conexión pool 50 vía PgBouncer puerto 6432

- [ ] **Paso 1: Test falla - Verificar conexión actual sin PgBouncer**
```bash
# Test: 4 instancias PM2 × pool 20 = 80 conexiones
node -e "
const { Sequelize } = require('sequelize');
const c = new Sequelize('postgres://postgres:pass@localhost:5432/agroface');
c.authenticate().then(() => console.log('OK')).catch(e => console.log('FAIL', e.message));
"
```

- [ ] **Paso 2: Implementar PgBouncer config**
```ini
# docker/pgbouncer/pgbouncer.ini
[databases]
agroface = host=postgres port=5432 dbname=agroface

[pgbouncer]
pool_mode = transaction
max_client_conn = 200
default_pool_size = 50
min_pool_size = 10
reserve_pool_size = 5
reserve_pool_timeout = 5
max_db_connections = 60
max_user_connections = 60
auth_type = md5
auth_file = /etc/pgbouncer/userlist.txt
log_connections = 1
log_disconnections = 1
log_pooler_errors = 1
stats_period = 60
```

- [ ] **Paso 3: Actualizar DatabaseConnection.mjs**
```javascript
// src/db/DatabaseConnection.mjs
pool: {
  max: 10,           // Reducido de 20 → PgBouncer maneja pooling
  min: 1,
  acquire: 30000,
  idle: 10000,
  evict: 10000
},
dialectOptions: {
  host: 'pgbouncer',  // Cambiar de localhost
  port: 6432,
  ...
}
```

- [ ] **Paso 4: Actualizar docker-compose.yml**
```yaml
services:
  pgbouncer:
    image: pgbouncer/pgbouncer:latest
    ports:
      - "6432:6432"
    volumes:
      - ./docker/pgbouncer:/etc/pgbouncer
    depends_on:
      - postgres
    networks:
      - agroface-network
```

- [ ] **Paso 5: Test pasa - Verificar pool reducido + PgBouncer**
```bash
# Verificar conexiones: PM2 4 × pool 10 = 40 app → PgBouncer 50 → PG 60
npm run dev &
sleep 10
curl http://localhost:3002/health/ready
```

- [ ] **Paso 6: Commit**

```bash
git add docker/pgbouncer docker-compose.yml src/db/DatabaseConnection.mjs
git commit -m "infra: add PgBouncer transaction pooling (pool 10→50, fix 80 conn limit)"
```

---

### Task 1.2: Integrar Read Replicas en BaseRepository

**Archivos:**
- Modificar: `src/core/base/BaseRepository.js` (añadir `findAllRead`, `findByIdRead`, `executeRead`)
- Modificar: `src/infrastructure/scaling/PostgresReadReplicaClient.mjs` (exportar singleton)
- Modificar: `src/server/server.mjs` (inicializar ReadReplicaClient en startup)
- Modificar: Repositorios de reportes: `AuditoriaLogsRepository`, `ReportesRepository`, `AsistenciaRepository`, `ProduccionRepository`

**Interfaces:**
- Consume: `PostgresReadReplicaClient.getReadConnection()`
- Produce: Métodos `*Read()` en repositorios que usan read replica

- [ ] **Paso 1: Test falla - Verificar que reportes usan write master**
```javascript
// Test: SELECT pg_is_in_recovery() en query de reporte → debe ser true en replica
```

- [ ] **Paso 2: Inicializar ReadReplicaClient en server.mjs**
```javascript
// src/server/server.mjs
import { createPostgresReadReplicaClient } from './infrastructure/scaling/PostgresReadReplicaClient.mjs';

export const startServer = async (options) => {
  // ... existing code ...
  
  // Inicializar Read Replicas
  const readReplicaClient = createPostgresReadReplicaClient({
    readConfigs: [
      { host: envs.DB_READ_HOST_1 || envs.DB_CONFIG.host, port: envs.DB_READ_PORT_1 || 5432 },
      { host: envs.DB_READ_HOST_2 || envs.DB_CONFIG.host, port: envs.DB_READ_PORT_2 || 5432 }
    ]
  });
  await readReplicaClient.connect();
  global.readReplicaClient = readReplicaClient;
  
  // ... rest
}
```

- [ ] **Paso 3: Añadir métodos Read en BaseRepository**
```javascript
// src/core/base/BaseRepository.js
async findAllRead(filters = {}, options = {}) {
  const readClient = global.readReplicaClient;
  if (!readClient) return this.findAll(filters, options);
  
  const sequelize = readClient.getReadConnection();
  // Usar sequelize.query con read replica
  // ... implementación
}

async findByIdRead(id, options = {}) {
  const readClient = global.readReplicaClient;
  if (!readClient) return this.findById(id, options);
  // ...
}
```

- [ ] **Paso 4: Migrar repositorios de reportes a Read Replicas**
```javascript
// src/modules/auditoria_logs/repositories/AuditoriaLogsRepository.js
async findAllMaster(where = {}, options = {}) {
  // Usar read replica para MASTER cross-tenant
  return this.findAllRead(where, options);
}

async getEstadisticasActividad(dias = 30, user) {
  // Usar read replica
  return this.findAllRead({ ... }, options);
}
```

- [ ] **Paso 5: Test pasa - Verificar SELECT pg_is_in_recovery() = true en reportes**
- [ ] **Paso 6: Commit**

```bash
git add src/core/base/BaseRepository.js src/server/server.mjs src/modules/*/repositories/*Repository.js
git commit -m "perf: integrate read replicas for reporting queries (offload master)"
```

---

### Task 1.3: Integrar Circuit Breaker en Clientes Críticos

**Archivos:**
- Modificar: `src/utils/redisCache.js` (wrapper CircuitBreaker en `get`, `set`, `getOrSet`)
- Modificar: `src/core/api/client.ts` (axios interceptor con CircuitBreaker)
- Modificar: `src/infrastructure/scaling/PostgresReadReplicaClient.mjs` (wrapper en `executeRead`)

**Interfaces:**
- Consume: `CircuitBreaker` class (`CLOSED`/`OPEN`/`HALF_OPEN`)
- Produce: Fail-fast automático + fallback

- [ ] **Paso 1: Test falla - Simular Redis caído → error sin fallback**
- [ ] **Paso 2: Wrapper RedisCache con CircuitBreaker**
```javascript
// src/utils/redisCache.js
import { CircuitBreaker, CircuitState } from '../infrastructure/scaling/CircuitBreaker.mjs';

class RedisCache {
  constructor() {
    this.circuitBreaker = new CircuitBreaker({
      failureThreshold: 5,
      successThreshold: 2,
      timeout: 30000
    });
    // ...
  }

  async get(key) {
    return this.circuitBreaker.execute(async () => {
      const client = this._getClient();
      if (!client) return null;
      const value = await client.get(key);
      return value !== null ? JSON.parse(value) : null;
    });
  }
  // ... wrapper en set, getOrSet, delete, invalidate
}
```

- [ ] **Paso 3: Wrapper axios client (frontend)**
```typescript
// frontend-v2/src/core/api/client.ts
import { CircuitBreaker } from '@/utils/CircuitBreaker'; // crear wrapper TS

const apiCircuitBreaker = new CircuitBreaker({ failureThreshold: 3, timeout: 10000 });

instance.interceptors.response.use(
  (response) => {
    apiCircuitBreaker.onSuccess();
    return response.data;
  },
  async (error) => {
    apiCircuitBreaker.onFailure();
    if (apiCircuitBreaker.getState() === 'OPEN') {
      // Fallback: cached data o error amigable
    }
    throw error;
  }
);
```

- [ ] **Paso 4: Wrapper PostgresReadReplicaClient.executeRead**
```javascript
// src/infrastructure/scaling/PostgresReadReplicaClient.mjs
async executeRead(operation, preferHealthy = true) {
  const cb = this.readCircuitBreaker || (this.readCircuitBreaker = new CircuitBreaker({...}));
  return cb.execute(async () => {
    const read = this.getReadConnection(preferHealthy);
    return await operation(read);
  });
}
```

- [ ] **Paso 5: Test pasa - Simular fallo Redis/DB → Circuit OPEN → Fallback**
- [ ] **Paso 6: Commit**

```bash
git add src/utils/redisCache.js frontend-v2/src/core/api/client.ts src/infrastructure/scaling/PostgresReadReplicaClient.mjs
git commit -m "resilience: integrate CircuitBreaker in Redis, HTTP client, and Read Replicas"
```

---

### Task 1.4: Fix `fn_tiene_permiso` — Usar `modulos_sistema` para Categoría SISTEMA

**Archivos:**
- Modificar: `sql/triggers.sql` (función `fn_tiene_permiso` líneas 43-53)

**Interfaces:**
- Consume: `modulos_sistema.categoria = 'SISTEMA'`
- Produce: Bypass SISTEMA correcto para módulos SaaS categoría SISTEMA

- [ ] **Paso 1: Test falla - Verificar bypass falla para módulos SaaS SISTEMA**
```sql
-- Test: SELECT fn_tiene_permiso(usuario_sistema_id, 'logs_sistema', 'READ', empresa_id);
-- Esperado: TRUE (módulo existe en modulos_sistema con categoria='SISTEMA')
-- Actual: FALSE (busca en modulos tabla RBAC legacy)
```

- [ ] **Paso 2: Fix trigger SQL**
```sql
-- sql/triggers.sql líneas 43-53
IF v_rol_codigo = 'SISTEMA' THEN
    -- Verificar si el módulo solicitado es de categoría SISTEMA en modulos_sistema
    SELECT ms.categoria INTO v_nivel_acceso
    FROM modulos_sistema ms
    WHERE ms.codigo = p_modulo AND ms.activo = 1;
    
    IF v_nivel_acceso = 'SISTEMA' THEN
        RETURN TRUE;
    END IF;
    -- Para módulos no-SISTEMA, continuar con validación normal (empresa_modulos + RBAC)
END IF;
```

- [ ] **Paso 3: Aplicar migración**
```bash
psql -U postgres -d agroface -f sql/triggers.sql
```

- [ ] **Paso 4: Test pasa - Verificar bypass para logs_sistema, soporte_global, auditoria_sistema, metricas_globales**
- [ ] **Paso 6: Commit**

```bash
git add sql/triggers.sql
git commit -m "fix: fn_tiene_permiso uses modulos_sistema for SISTEMA category bypass (fix RBAC-001)"
```

---

### Task 1.5: Fix `checkModulo` — Validar `empresa_modulos` ANTES de Bypass SISTEMA

**Archivos:**
- Modificar: `src/middlewares/checkModulo.js` (mover validación antes del bypass)

**Interfaces:**
- Consume: `licenciaService.moduloActivoEmpresa()`
- Produce: 403 si módulo no activo en empresa, incluso para SISTEMA (salvo cat SISTEMA)

- [ ] **Paso 1: Test falla - Usuario SISTEMA accede a módulo NO SISTEMA sin licencia**
- [ ] **Paso 2: Fix middleware**
```javascript
// src/middlewares/checkModulo.js
export const checkModulo = (moduloCodigo) => {
  return async (req, res, next) => {
    try {
      const user = req.user;
      if (!user) return res.status(401).json({...});

      // 1. Primero verificar si el módulo es categoría SISTEMA
      const { ModuloSistema } = await import('../schema/modulos_sistema.js');
      const moduloSistema = await ModuloSistema.findOne({
        where: { codigo: moduloCodigo, activo: 1 },
        attributes: ['categoria']
      });
      
      const esModuloSistema = moduloSistema?.categoria === 'SISTEMA';

      // 2. Bypass SISTEMA SOLO para módulos categoría SISTEMA
      if (user.nivel_acceso === 'sistema' && esModuloSistema) {
        return next();
      }

      // 3. Para MASTER y SISTEMA (módulos NO SISTEMA): validar empresa_modulos
      if (user.nivel_acceso === 'master') {
        return next();
      }

      // 4. Validación normal empresa_modulos (existente)
      const empresaIds = req.scope?.empresas?.length
        ? req.scope.empresas
        : (user.id_empresa ? [user.id_empresa] : []);

      if (!empresaIds.length) {
        return res.status(403).json({...});
      }

      let moduloDisponible = false;
      for (const empresaId of empresaIds) {
        const activo = await licenciaService.moduloActivoEmpresa(empresaId, moduloCodigo);
        if (activo) { moduloDisponible = true; break; }
      }

      if (!moduloDisponible) {
        return res.status(403).json({...});
      }

      next();
    } catch (error) {
      next(error);
    }
  }
};
```

- [ ] **Paso 3: Test pasa - SISTEMA bloqueado en módulos NO SISTEMA sin licencia**
- [ ] **Paso 4: Commit**

```bash
git add src/middlewares/checkModulo.js
git commit -m "fix: checkModulo validates empresa_modulos before SISTEMA bypass (fix RBAC-002/BACK-005)"
```

---

### Task 1.6: Fix `sanitizationMiddleware` — Reemplazar Regex por `sanitize-html`

**Archivos:**
- Modificar: `src/middlewares/sanitizationMiddleware.js`
- Instalar: `npm install sanitize-html`

**Interfaces:**
- Consume: `sanitize-html` con whitelist estricta
- Produce: Inputs sanitizados sin bypass XSS

- [ ] **Paso 1: Test falla - Payload XSS bypass actual regex**
```bash
# Payload: <img src=x onerror=alert(1)> → pasa regex actual
```

- [ ] **Paso 2: Instalar dependencia + Fix middleware**
```bash
npm install sanitize-html
```

```javascript
// src/middlewares/sanitizationMiddleware.js
import sanitizeHtml from 'sanitize-html';

const sanitizeOptions = {
  allowedTags: [],           // Sin tags HTML
  allowedAttributes: {},     // Sin atributos
  allowedIframeHostnames: [],
  disallowedTagsMode: 'discard',
  enforceHtmlBoundary: true
};

export const sanitizeInputs = (req, res, next) => {
  const sanitize = (obj) => {
    if (typeof obj === 'string') {
      return sanitizeHtml(obj, sanitizeOptions);
    }
    if (Array.isArray(obj)) return obj.map(sanitize);
    if (obj && typeof obj === 'object') {
      const cleaned = {};
      for (const [key, value] of Object.entries(obj)) {
        cleaned[key] = sanitize(value);
      }
      return cleaned;
    }
    return obj;
  };

  if (req.body) req.body = sanitize(req.body);
  if (req.query) req.query = sanitize(req.query);
  if (req.params) req.params = sanitize(req.params);
  next();
};
```

- [ ] **Paso 3: Test pasa - Payloads XSS bloqueados**
- [ ] **Paso 4: Commit**

```bash
git add src/middlewares/sanitizationMiddleware.js package.json package-lock.json
git commit -m "security: replace sanitizationMiddleware regex with sanitize-html (fix SEC-001/BACK-003)"
```

---

### Task 1.7: Remover `id_empresa` de 42 Schemas CREATE (OpenAPI + Zod)

**Archivos:**
- Modificar: `src/utils/swaggerSchemas.json` (remover `id_empresa` de todos `*Create` schemas)
- Modificar: DTOs Zod en `src/modules/*/dto/*DTO.js` (remover `id_empresa` de CreateDTOs)
- Regenerar: `npm run openapi:generate` (actualizar `generated/client.ts`)

**Interfaces:**
- Consume: `X-Empresa-ID` header + `req.scope.empresas[0]` en controller
- Produce: API contracts sin `id_empresa` en CREATE

- [ ] **Paso 1: Test falla - POST `/api/empleados` con `id_empresa` ajeno → 201 (vulnerable)**
- [ ] **Paso 2: Fix swaggerSchemas.json** (script automatizado)
```bash
# Script: quitar id_empresa de todos los schemas *Create
node scripts/audit/remove-id_empresa-from-create-schemas.mjs
```

- [ ] **Paso 3: Fix Zod DTOs** (ejemplo `EmpleadoDTO.js`)
```javascript
// ANTES
export class EmpleadoCreateDTO {
  static schema = z.object({
    id_empresa: z.coerce.number().int().min(1),  // ELIMINAR
    ...
  })
}

// DESPUÉS
export class EmpleadoCreateDTO {
  static schema = z.object({
    // id_empresa resuelto en controller desde req.scope/X-Empresa-ID
    codigo_empleado: z.string().trim().min(2).max(20).transform(v => v.toUpperCase()),
    ...
  })
}
```

- [ ] **Paso 4: Fix controllers para resolver id_empresa**
```javascript
// src/modules/empleados/controllers/EmpleadoController.js
async create(req, res, _logContext) {
  const empresaId = req.headers['x-empresa-id'] 
    ? parseInt(req.headers['x-empresa-id']) 
    : req.scope?.empresas?.[0] 
    || req.user?.id_empresa;
  
  if (!empresaId) {
    throw new ForbiddenError('No se pudo determinar la empresa');
  }
  
  const result = await this.service.create({
    ...req.body,
    id_empresa: empresaId
  }, _logContext);
  // ...
}
```

- [ ] **Paso 5: Regenerar cliente Orval**
```bash
cd frontend-v2 && npm run openapi:generate
```

- [ ] **Paso 6: Test pasa - POST sin id_empresa en body → 201; con id_empresa ajeno → 400/403**
- [ ] **Paso 7: Commit**

```bash
git add src/utils/swaggerSchemas.json src/modules/*/dto/*DTO.js src/modules/*/controllers/*Controller.js frontend-v2/src/core/api/generated/
git commit -m "security: remove id_empresa from CREATE schemas/API contracts (fix API-001/BACK-001/SEC-002)"
```

---

### Task 1.8: Fix N+1 en `PuestoRepository.obtenerEstadisticas` + `UsuarioRepository`

**Archivos:**
- Modificar: `src/modules/puestos/repositories/PuestoRepository.js` (líneas 173-188)
- Modificar: `src/modules/usuarios/repositories/UsuarioRepository.js` (líneas 116-129)

**Interfaces:**
- Consume: Sequelize `literal` → reemplazar por `JOIN` + `GROUP BY`
- Produce: Una query única vs N+1

- [ ] **Paso 1: Test falla - Medir queries ejecutadas (EXPLAIN ANALYZE)**
- [ ] **Paso 2: Fix PuestoRepository.obtenerEstadisticas**
```javascript
// ANTES: Subquery por fila (N+1)
// DESPUÉS: JOIN + GROUP BY
async obtenerEstadisticas(idCategoria = null, id_empresa = null) {
  const whereClause = idCategoria ? { id_categoria: idCategoria } : {};
  const categoriaWhere = { activo: 1 };
  if (id_empresa) {
    categoriaWhere[Op.or] = [{ id_empresa: null }, { id_empresa }];
  }

  const [stats] = await this.model.sequelize.query(`
    SELECT 
      p.id_puesto,
      p.nombre_puesto,
      p.id_categoria,
      c.nombre_categoria,
      c.orden_visual,
      COUNT(e.id_empleado) as total_empleados
    FROM puestos p
    INNER JOIN categorias_empleados c ON c.id_categoria = p.id_categoria AND c.activo = 1
    LEFT JOIN empleados e ON e.id_puesto = p.id_puesto AND e.activo = 1
    WHERE p.activo = 1
      ${idCategoria ? 'AND p.id_categoria = :idCategoria' : ''}
      ${id_empresa ? 'AND (c.id_empresa IS NULL OR c.id_empresa = :idEmpresa)' : ''}
    GROUP BY p.id_puesto, p.nombre_puesto, p.id_categoria, c.nombre_categoria, c.orden_visual
    ORDER BY c.orden_visual, c.nombre_categoria, p.nombre_puesto
  `, {
    replacements: { idCategoria, idEmpresa: id_empresa },
    type: this.model.sequelize.QueryTypes.SELECT
  });

  return {
    total_puestos: stats.length,
    puestos_activos: stats.filter(s => s.total_empleados >= 0).length, // todos activos por WHERE
    detalle_por_categoria: stats
  };
}
```

- [ ] **Paso 3: Fix UsuarioRepository.findWithFilters** (include Rol → attributes only)
```javascript
// Evitar include completo si solo se necesitan campos específicos
include: [{
  model: Rol,
  as: 'rol',
  attributes: ['nombre_rol', 'codigo_rol', 'nivel_acceso'],
  required: excludeMaster,
  where: excludeMaster ? { nivel_acceso: { [Op.ne]: 'master' } } : {}
}]
```

- [ ] **Paso 4: Test pasa - EXPLAIN ANALYZE muestra 1 query vs N+1**
- [ ] **Paso 5: Commit**

```bash
git add src/modules/puestos/repositories/PuestoRepository.js src/modules/usuarios/repositories/UsuarioRepository.js
git commit -m "perf: fix N+1 queries in PuestoRepository.obtenerEstadisticas and UsuarioRepository.findWithFilters"
```

---

### Task 1.9: Fix Redis Cache `invalidate` — `UNLINK` + Pipeline Batch

**Archivos:**
- Modificar: `src/utils/redisCache.js` (método `invalidate`)

**Interfaces:**
- Consume: `client.scanIterator` → reemplazar por `UNLINK` + pipeline
- Produce: Invalidación no bloqueante

- [ ] **Paso 1: Test falla - Invalidar 10k keys → bloquea event loop >1s**
- [ ] **Paso 2: Fix invalidate con UNLINK + pipeline**
```javascript
// src/utils/redisCache.js
async invalidate(pattern) {
  const client = this._getClient();
  if (!client) return 0;
  try {
    let deleted = 0;
    const pipeline = client.multi();
    
    for await (const key of client.scanIterator({ MATCH: pattern, COUNT: 1000 })) {
      pipeline.unlink(key);  // UNLINK = async delete, no bloquea
      deleted++;
      
      // Ejecutar pipeline cada 1000 keys
      if (deleted % 1000 === 0) {
        await pipeline.exec();
        pipeline = client.multi();
      }
    }
    
    // Ejecutar resto
    if (deleted % 1000 !== 0) {
      await pipeline.exec();
    }
    
    return deleted;
  } catch (err) {
    logger.warn('Redis invalidate error', { pattern, error: err.message });
    return 0;
  }
}
```

- [ ] **Paso 3: Test pasa - Invalidar 10k keys < 100ms sin bloqueo**
- [ ] **Paso 4: Commit**

```bash
git add src/utils/redisCache.js
git commit -m "perf: redisCache.invalidate uses UNLINK + pipeline batch (fix SCALE-005)"
```

---

### Task 1.10: Rate Limit → Redis Store Compartido

**Archivos:**
- Instalar: `npm install rate-limit-redis`
- Modificar: `src/middlewares/rateLimitMiddleware.js` (usar `RedisStore`)
- Modificar: `src/config/redis.config.mjs` (exportar cliente para rate limit)

**Interfaces:**
- Consume: Cliente Redis compartido
- Produce: Rate limit real cross-instancias PM2

- [ ] **Paso 1: Test falla - 4 instancias PM2 → rate limit 4x permisivo**
- [ ] **Paso 2: Instalar + Configurar RedisStore**
```bash
npm install rate-limit-redis
```

```javascript
// src/middlewares/rateLimitMiddleware.js
import { RedisStore } from 'rate-limit-redis';
import { getRedisClient } from '../config/redis.config.mjs';

const redisClient = getRedisClient();

const createLimiter = (config) => {
  const { skipDev = false, ...rateLimitConfig } = config;
  return rateLimit({
    skip: skipDev ? () => isDev : undefined,
    keyGenerator: getRateLimitKey,
    store: new RedisStore({
      sendCommand: (...args) => redisClient.sendCommand(args),
    }),
    ...rateLimitConfig
  });
};
```

- [ ] **Paso 3: Test pasa - 4 instancias PM2 → rate limit compartido**
- [ ] **Paso 4: Commit**

```bash
git add src/middlewares/rateLimitMiddleware.js package.json package-lock.json
git commit -m "perf: rate limiting uses shared Redis store (fix SCALE-008)"
```

---

### Task 1.11: Feature Flags → Redis Backend + Pub/Sub Sync

**Archivos:**
- Modificar: `src/infrastructure/feature-flags/FeatureFlagClient.mjs` (implementar `RedisFeatureFlagClient`)
- Modificar: `src/infrastructure/feature-flags/FlagCache.mjs` (usar Redis)
- Modificar: `src/infrastructure/feature-flags/FlagMiddleware.mjs` (Pub/Sub invalidation)

**Interfaces:**
- Consume: Redis + Pub/Sub `feature:flag:changed`
- Produce: Flags consistentes en 4 instancias PM2

- [ ] **Paso 1: Test falla - Flag activado en instancia 1 → no visible en 2,3,4**
- [ ] **Paso 2: Implementar RedisFeatureFlagClient**
```javascript
// src/infrastructure/feature-flags/RedisFeatureFlagClient.mjs
import { FeatureFlagClient } from './FeatureFlagClient.mjs';
import { getRedisClient } from '../../config/redis.config.mjs';

export class RedisFeatureFlagClient extends FeatureFlagClient {
  constructor(options = {}) {
    super({ provider: 'redis', ...options });
    this.redis = getRedisClient();
    this.pubsub = this.redis.duplicate();
    this.channel = 'feature:flag:changed';
  }

  async initialize() {
    await this.pubsub.subscribe(this.channel, (message) => {
      const { flagKey } = JSON.parse(message);
      this.flags.delete(flagKey); // Invalidar cache local
    });
    this.initialized = true;
  }

  async isEnabled(flagKey, context = {}) {
    const cached = this.flags.get(flagKey);
    if (cached) return this.evaluateTargeting(cached, context);
    
    const data = await this.redis.get(`feature:${flagKey}`);
    if (!data) return false;
    
    const flag = JSON.parse(data);
    this.flags.set(flagKey, flag);
    return this.evaluateTargeting(flag, context);
  }

  async setFlag(flagKey, flag) {
    await this.redis.set(`feature:${flagKey}`, JSON.stringify(flag));
    await this.pubsub.publish(this.channel, JSON.stringify({ flagKey }));
  }
}
```

- [ ] **Paso 3: Test pasa - Flag activado en instancia 1 → visible en 2,3,4 < 100ms**
- [ ] **Paso 4: Commit**

```bash
git add src/infrastructure/feature-flags/
git commit -m "feat: Feature Flags Redis backend + Pub/Sub sync across PM2 instances (fix SCALE-006)"
```

---

### Task 1.12: `sqlTraceHook` Threshold 1000ms + Percentiles Prometheus

**Archivos:**
- Modificar: `src/utils/sqlTraceHook.js` (threshold + percentiles)
- Modificar: `src/utils/prometheusMetrics.js` (añadir histogram percentiles)

**Interfaces:**
- Consume: `dbQueryDuration` histogram
- Produce: Métricas P50/P95/P99 + slow query log > 1s

- [ ] **Paso 1: Test falla - Queries 201ms loggeadas como "slow" (ruido)**
- [ ] **Paso 2: Fix sqlTraceHook**
```javascript
// src/utils/sqlTraceHook.js
const SLOW_QUERY_THRESHOLD_MS = 1000;  // 200 → 1000
let queryCount = 0;
let slowQueryCount = 0;
const durations = []; // Para percentiles (mantener últimas 10000)

export function initSqlTrace(sequelize) {
  sequelize.addHook('beforeQuery', (options) => {
    options._startTime = Date.now();
  });

  sequelize.addHook('afterQuery', (options) => {
    const duration = Date.now() - (options._startTime || Date.now());
    queryCount++;
    durations.push(duration);
    if (durations.length > 10000) durations.shift(); // Rolling window

    // Record to Prometheus
    try {
      const model = options.instance?.constructor?.name || options.model?.name || 'raw';
      const operation = options.type || 'query';
      dbQueryDuration.observe({ model, operation }, duration);
    } catch { /* ignore */ }

    // Log slow queries (> 1s)
    if (duration > SLOW_QUERY_THRESHOLD_MS) {
      slowQueryCount++;
      const sql = options.sql?.substring(0, 200) || 'N/A';
      logger.warn('Slow SQL query', {
        duration_ms: duration,
        sql,
        threshold_ms: SLOW_QUERY_THRESHOLD_MS
      });
    }
  });
}

export function getSqlStats() {
  const sorted = [...durations].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)] || 0;
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
  const p99 = sorted[Math.floor(sorted.length * 0.99)] || 0;
  
  return {
    total_queries: queryCount,
    slow_queries: slowQueryCount,
    slow_query_rate: queryCount > 0 ? ((slowQueryCount / queryCount) * 100).toFixed(2) + '%' : '0%',
    p50_ms: p50,
    p95_ms: p95,
    p99_ms: p99
  };
}
```

- [ ] **Paso 3: Añadir histogram percentiles en Prometheus**
```javascript
// src/utils/prometheusMetrics.js
const dbQueryDuration = new client.Histogram({
  name: 'db_query_duration_seconds',
  help: 'Database query duration in seconds',
  labelNames: ['model', 'operation'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10],  // Añadir buckets > 1s
});
```

- [ ] **Paso 4: Test pasa - Métricas P50/P95/P99 en /metrics + slow queries > 1s loggeadas**
- [ ] **Paso 5: Commit**

```bash
git add src/utils/sqlTraceHook.js src/utils/prometheusMetrics.js
git commit -m "observability: sqlTraceHook threshold 1s + percentiles P50/P95/P99 (fix SCALE-007)"
```

---

### Task 1.13: Fix Roles SISTEMA — Auditoría 4 Roles God Mode + Seed Matrix

**Archivos:**
- Modificar: `scripts/seeders/seed-roles-permisos.mjs` (extender MATRIX para 3 roles SISTEMA)
- Modificar: `scripts/seeders/seed-roles.mjs` (verificar roles SISTEMA creados)
- Auditar: Roles existentes en BD

**Interfaces:**
- Consume: `MATRIX` object con config para `SUPER_SISTEMA`, `AUDITOR`, `SOPORTE_N1`
- Produce: Permisos correctos por rol SISTEMA

- [ ] **Paso 1: Test falla - Auditar permisos actuales vs intención**
```sql
-- Verificar: SUPER_SISTEMA 200 perms (casi MASTER) → ¿intencional?
-- AUDITOR 4 perms (solo SISTEMA) → ¿necesita READ en auditoria_logs, reportes?
-- SOPORTE_N1 69 perms (incluye MASTER category) → ¿excesivo?
```

- [ ] **Paso 2: Extender MATRIX en seed-roles-permisos.mjs**
```javascript
// scripts/seeders/seed-roles-permisos.mjs
const MATRIX = {
  // ... existing ...
  SUPER_SISTEMA: {
    type: 'groups',
    groups: [
      { systems: ['USUARIOS', 'ORGANIZACION', 'RRHH', 'NOMINA', 'ADMINISTRACION', 'REPORTES', 'PAQUETES', 'SISTEMA_AGRICOLA', 'MEZCLAS'], acciones: ALL_ACCIONES },
      // Excluir MASTER category modules
    ]
  },
  AUDITOR: {
    type: 'groups',
    groups: [
      { systems: ['SISTEMA', 'REPORTES', 'ADMINISTRACION'], acciones: ['READ', 'EXPORT'] },
      { modules: ['auditoria_logs', 'auditoria_sistema', 'metricas_globales', 'logs_sistema'], acciones: ['READ'] }
    ]
  },
  SOPORTE_N1: {
    type: 'groups',
    groups: [
      { systems: ['USUARIOS', 'ORGANIZACION', 'RRHH'], acciones: ['CREATE', 'READ', 'UPDATE'] },
      { systems: ['NOMINA', 'ADMINISTRACION', 'REPORTES'], acciones: ['READ'] }
    ]
  }
};
```

- [ ] **Paso 3: Re-ejecutar seeder**
```bash
cd mezclas && node scripts/seeders/seed-roles-permisos.mjs
```

- [ ] **Paso 4: Test pasa - Verificar permisos por rol**
- [ ] **Paso 4: Commit**

```bash
git add scripts/seeders/seed-roles-permisos.mjs
git commit -m "fix: audit and fix SISTEMA roles permissions (fix RBAC-003/RBAC-008/RBAC-009)"
```

---

### Task 1.14: Categorías Permitidas Dinámicas — Endpoint + Frontend Sync

**Archivos:**
- Crear: `src/modules/master/services/CategoriaService.js` (endpoint `/api/master/categorias-por-nivel`)
- Crear: `src/modules/master/routes/master.routes.js` (añadir ruta GET)
- Modificar: `src/services/PermissionTreeService.js` (consumir endpoint dinámico)
- Modificar: `frontend-v2/src/core/permissions/PermissionProvider.tsx` (fetch dinámico)

**Interfaces:**
- Consume: BD `modulos` tabla categorías únicas
- Produce: `GET /api/master/categorias-por-nivel` → `{ nivel_acceso: string[] }`

- [ ] **Paso 1: Test falla - Categorías hardcoded en BD + Frontend**
- [ ] **Paso 2: Crear servicio + endpoint**
```javascript
// src/modules/master/services/CategoriaService.js
export class CategoriaService {
  async getCategoriasPorNivel() {
    const { Modulo } = await import('../../schema/modulos.js');
    const categorias = await Modulo.findAll({
      where: { activo: 1 },
      attributes: [[this.sequelize.fn('DISTINCT', this.sequelize.col('categoria')), 'categoria']],
      raw: true
    });
    
    const todas = categorias.map(c => c.categoria);
    
    return {
      master: todas,
      sistema: todas.filter(c => c !== 'MASTER'), // SISTEMA ve todo menos MASTER
      corporativo: ['RRHH','NOMINA','ORGANIZACION','USUARIOS','ADMINISTRACION','SISTEMA_AGRICOLA','MEZCLAS'],
      empresa: ['RRHH','NOMINA','ORGANIZACION','USUARIOS','ADMINISTRACION','SISTEMA_AGRICOLA','MEZCLAS'],
      area_produccion: ['RRHH','NOMINA','ORGANIZACION','USUARIOS','ADMINISTRACION','SISTEMA_AGRICOLA','MEZCLAS'],
      sector: ['RRHH','NOMINA','ORGANIZACION','USUARIOS','ADMINISTRACION','SISTEMA_AGRICOLA','MEZCLAS']
    };
  }
}
```

- [ ] **Paso 3: Frontend - PermissionProvider fetch dinámico**
```typescript
// frontend-v2/src/core/permissions/PermissionProvider.tsx
const fetchCategorias = async () => {
  const response = await api.get('/api/master/categorias-por-nivel');
  if (response.success) {
    setCategoriasPorNivel(response.data);
  }
};
```

- [ ] **Paso 4: Test pasa - Categorías vienen de BD, no hardcoded**
- [ ] **Paso 5: Commit**

```bash
git add src/modules/master/services/CategoriaService.js src/modules/master/routes/master.routes.js src/services/PermissionTreeService.js frontend-v2/src/core/permissions/PermissionProvider.tsx
git commit -m "feat: dynamic categories by access level from DB (fix RBAC-004/RBAC-005)"
```

---

### Task 1.15: Versionado API `/api/v1/` + Frontend Proxy Update

**Archivos:**
- Modificar: `src/modules/registry.js` (prefijo `/api/v1/` en todos los paths)
- Modificar: `frontend-v2/vite.config.js` (proxy `/api/v1/` → `localhost:3002`)
- Modificar: `frontend-v2/src/core/api/endpoints.ts` (prefijo `/api/v1/`)
- Regenerar: `npm run openapi:generate` (frontend)

**Interfaces:**
- Consume: Rutas actuales `/api/*`
- Produce: Rutas versionadas `/api/v1/*`

- [ ] **Paso 1: Test falla - Rutas actuales sin versionado**
- [ ] **Paso 2: Prefijar registry.js**
```javascript
// src/modules/registry.js
const MODULES = [
  { path: '/api/v1/usuarios', factory: createUsuarioModule },
  { path: '/api/v1/empresas', factory: createEmpresaModule },
  // ... todos los paths con /api/v1/
];
```

- [ ] **Paso 3: Frontend vite.config.js proxy**
```javascript
// frontend-v2/vite.config.js
proxy: {
  '/api/v1': {
    target: 'http://localhost:3002',
    changeOrigin: true,
  },
}
```

- [ ] **Paso 3: Frontend endpoints.ts**
```typescript
// frontend-v2/src/core/api/endpoints.ts
const BASE = '/api/v1';
export const ENDPOINTS = {
  AUTH: { LOGIN: `${BASE}/usuarios/login`, ... },
  // ...
};
```

- [ ] **Paso 4: Regenerar cliente Orval**
```bash
cd frontend-v2 && npm run openapi:generate
```

- [ ] **Paso 5: Test pasa - Todas las requests van a `/api/v1/*`**
- [ ] **Paso 6: Commit**

```bash
git add src/modules/registry.js frontend-v2/vite.config.js frontend-v2/src/core/api/endpoints.ts frontend-v2/src/core/api/generated/
git commit -m "feat: API versioning /api/v1/ prefix (fix API-002)"
```

---

## FASE 2: SEGURIDAD Y MULTI-TENANT (Semana 3-4)

### Task 2.1: Fix `AUDITOR` Role — Agregar Permisos READ Mínimos

**Archivos:**
- Modificar: `scripts/seeders/seed-roles-permisos.mjs` (MATRIX AUDITOR)

- [ ] **Paso 1: Fix MATRIX AUDITOR**
```javascript
AUDITOR: {
  type: 'groups',
  groups: [
    { systems: ['SISTEMA', 'REPORTES', 'ADMINISTRACION'], acciones: ['READ', 'EXPORT'] },
    { modules: ['auditoria_logs', 'auditoria_sistema', 'metricas_globales', 'logs_sistema', 'reportes'], acciones: ['READ', 'EXPORT'] }
  ]
}
```

- [ ] **Paso 2: Re-ejecutar seeder + Test**
```bash
cd mezclas && node scripts/seeders/seed-roles-permisos.mjs
```

- [ ] **Paso 3: Commit**

```bash
git commit -m "fix: AUDITOR role permissions - add READ on auditoria_logs, reportes (fix RBAC-008)"
```

---

### Task 2.2: Fix `SOPORTE_N1` Role — Remover Permisos MASTER Excesivos

**Archivos:**
- Modificar: `scripts/seeders/seed-roles-permisos.mjs` (MATRIX SOPORTE_N1)

- [ ] **Paso 1: Fix MATRIX SOPORTE_N1**
```javascript
SOPORTE_N1: {
  type: 'groups',
  groups: [
    { systems: ['USUARIOS', 'ORGANIZACION', 'RRHH'], acciones: ['CREATE', 'READ', 'UPDATE'] },
    { systems: ['NOMINA', 'ADMINISTRACION', 'REPORTES'], acciones: ['READ'] }
    // ELIMINAR: MASTER category (acciones, modulos, configuracion, master_corporativos, master_dashboard, permisos, licenciamiento, paquetes_modulos)
  ]
}
```

- [ ] **Paso 2: Re-ejecutar seeder + Test**
- [ ] **Paso 3: Commit**

```bash
git commit -m "fix: SOPORTE_N1 role - remove excessive MASTER permissions (fix RBAC-009)"
```

---

### Task 2.3: Extender `MATRIX` Seed para 3 Roles SISTEMA

**Archivos:**
- Modificar: `scripts/seeders/seed-roles-permisos.mjs` (añadir `SUPER_SISTEMA`, `AUDITOR`, `SOPORTE_N1` a MATRIX)

- [ ] **Paso 1:** Añadir los 3 roles a MATRIX (ver Task 1.13)
- [ ] **Paso 2:** Re-ejecutar seeder completo
- [ ] **Paso 3:** Verificar permisos en BD
- [ ] **Paso 4: Commit**

```bash
git commit -m "feat: extend seed-roles-permisos MATRIX for 3 SISTEMA roles (fix RBAC-006)"
```

---

### Task 2.4: Mapear Todos Módulos RBAC a SaaS o Marcar `requires_saas: false`

**Archivos:**
- Modificar: `sql/migrations/XXX-mapear-modulos-rbac-saas.sql` (nueva migración)
- Modificar: `src/services/PermissionTreeService.js` (lógica `_resolveSaasToRbac`)

**Interfaces:**
- Consume: `modulos_sistema_modulos` tabla puente
- Produce: Todos los módulos RBAC mapeados o marcados explícitamente

- [ ] **Paso 1: Auditar módulos sin mapeo**
```sql
SELECT m.clave, m.categoria 
FROM modulos m 
LEFT JOIN modulos_sistema_modulos msm ON msm.id_modulo = m.id_modulo
WHERE m.activo = 1 AND msm.id_modulo IS NULL;
```

- [ ] **Paso 2: Crear migración con mapeos faltantes**
- [ ] **Paso 3: Actualizar PermissionTreeService para usar `requires_saas` flag**
- [ ] **Paso 4: Test + Commit**

```bash
git commit -m "fix: map all RBAC modules to SaaS or mark requires_saas:false (fix RBAC-007)"
```

---

## FASE 3: API & FRONTEND SYNC (Semana 5-6)

### Task 3.1: Generar Response Schemas en OpenAPI

**Archivos:**
- Modificar: `src/utils/swaggerSchemas.json` (añadir `*Response`, `*ListResponse`, `*PaginationResponse`)
- Regenerar: `npm run openapi:generate`

- [ ] **Paso 1:** Definir schemas de respuesta base
- [ ] **Paso 2:** Añadir a todos los módulos
- [ ] **Paso 3:** Regenerar cliente Orval
- [ ] **Paso 4: Commit**

```bash
git commit -m "feat: add OpenAPI response schemas (ListResponse, PaginationResponse) (fix API-006)"
```

---

### Task 3.2: Documentar Device Endpoints en Swagger

**Archivos:**
- Modificar: `src/modules/device/routes/device.routes.js` (añadir `@swagger` JSDoc)
- Modificar: `src/utils/swagger.js` (añadir security scheme `apiKey`)

- [ ] **Paso 1:** Documentar `X-Device-Key` auth scheme
- [ ] **Paso 2:** Documentar endpoints `/api/device/asistencia/entrada`, `/salida`, `/produccion`
- [ ] **Paso 3:** Commit

```bash
git commit -m "docs: document device IoT endpoints with X-Device-Key auth (fix API-011)"
```

---

### Task 3.3: Generar `lazyImportsMap` Dinámico desde `moduleRegistry`

**Archivos:**
- Modificar: `frontend-v2/src/core/permissions/lazyImportsMap.ts` (eliminar hardcode, generar desde `moduleRegistry`)
- Modificar: `frontend-v2/src/core/store/authStore.ts` (fetchModuleRegistry → generar lazyImportsMap)

**Interfaces:**
- Consume: `moduleRegistry` dinámico del backend
- Produce: `lazyImportsMap` generado en runtime

- [ ] **Paso 1: Eliminar hardcode `lazyImportsMap.ts`**
- [ ] **Paso 2: Generar en `authStore.fetchModuleRegistry()`**
```typescript
// frontend-v2/src/core/store/authStore.ts
async fetchModuleRegistry() {
  const response = await api.get<{ modulos: CatalogoModulo[] }>(ENDPOINTS.MASTER.MODULOS_CATALOGO);
  if (response.success && response.data?.modulos) {
    const registry: Record<string, ModuleManifest> = {};
    const lazyImportsMap: Record<string, { list, create, detail, edit }> = {};
    
    for (const m of response.data.modulos) {
      if (!m.implemented) continue;
      // ... existing registry logic ...
      
      // Generar lazyImportsMap dinámico
      const basePath = `@/modules/${m.clave.replace(/_/g, '-')}/pages`;
      const pascalCase = m.clave.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('');
      
      lazyImportsMap[m.clave] = {
        list: () => import(`${basePath}/${pascalCase}ListPage`),
        create: m.lazy_import_create ? () => import(m.lazy_import_create) : undefined,
        detail: m.lazy_import_detail ? () => import(m.lazy_import_detail) : undefined,
        edit: m.lazy_import_edit ? () => import(m.lazy_import_edit) : undefined,
      };
    }
    
    set({ moduleRegistry: registry, lazyImportsMap, isModuleRegistryLoaded: true });
  }
}
```

- [ ] **Paso 3: Eliminar `lazyImportsMap.ts` estático**
- [ ] **Paso 4: Commit**

```bash
git add frontend-v2/src/core/store/authStore.ts frontend-v2/src/core/permissions/lazyImportsMap.ts
git rm frontend-v2/src/core/permissions/lazyImportsMap.ts  # si se elimina completamente
git commit -m "feat: generate lazyImportsMap dynamically from moduleRegistry (fix FE-005)"
```

---

## FASE 4: ESCALABILIDAD ADICIONAL (Semana 7-8)

### Task 4.1: Particionado Tablas Grandes (`auditoria_logs`, `asistencia`, `produccion`)

**Archivos:**
- Crear: `sql/migrations/XXX-particionar-tablas-grandes.sql`

**Interfaces:**
- Consume: PostgreSQL 17 native partitioning
- Produce: Tablas particionadas por mes/año

- [ ] **Paso 1: Crear migración particionado `auditoria_logs`**
```sql
-- sql/migrations/XXX-particionar-auditoria-logs.sql
-- 1. Crear tabla particionada nueva
CREATE TABLE auditoria_logs_partitioned (LIKE auditoria_logs INCLUDING ALL)
PARTITION BY RANGE (fecha_hora);

-- 2. Crear particiones por mes (últimos 24 meses + futuro)
CREATE TABLE auditoria_logs_2024_01 PARTITION OF auditoria_logs_partitioned
  FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');
-- ... repetir por mes

-- 3. Migrar datos (en transacción, off-peak)
-- 4. Renombrar tablas (swap)
-- 5. Recrear índices en particiones
```

- [ ] **Paso 2: Idem para `asistencia` (por `fecha`) y `produccion` (por `fecha`)**
- [ ] **Paso 3: Test en staging + Commit**

```bash
git commit -m "db: partition auditoria_logs, asistencia, produccion by month (perf improvement)"
```

---

### Task 4.2: Migrar a `DistributedCache` + `RedisClusterClient` si Redis Cluster

**Archivos:**
- Modificar: `src/utils/redisCache.js` (migrar a `DistributedCache`)
- Verificar: `src/infrastructure/scaling/RedisClusterClient.mjs` config

**Interfaces:**
- Consume: Redis Cluster config
- Produce: HA Redis nativo

- [ ] **Paso 1:** Verificar si Redis Cluster en producción
- [ ] **Paso 2:** Si sí, migrar `RedisCache` → `DistributedCache`
- [ ] **Paso 3:** Commit

```bash
git commit -m "perf: migrate to DistributedCache + RedisClusterClient for HA (if cluster)"
```

---

## FASE 5: CONSISTENCIA Y DOCUMENTACIÓN FINAL (Semana 9)

### Task 5.1: Agregar FK `modulos.menu_group` → `menu_groups.clave`

**Archivos:**
- Crear: `sql/migrations/XXX-fk-modulos-menu_group.sql`

- [ ] **Paso 1:** Verificar `menu_groups` tabla existe
- [ ] **Paso 2:** Crear migración FK
```sql
ALTER TABLE modulos 
ADD CONSTRAINT fk_modulos_menu_group 
FOREIGN KEY (menu_group) REFERENCES menu_groups(clave) 
ON DELETE SET NULL ON UPDATE CASCADE;
```

- [ ] **Paso 3: Commit**

```bash
git commit -m "db: add FK modulos.menu_group -> menu_groups.clave (fix CONS-003)"
```

---

### Task 5.2: Fix `openapi-spec.json` Encoding (Binario → JSON Válido)

**Archivos:**
- Regenerar: `npm run openapi:generate` (backend)

- [ ] **Paso 1:** Identificar causa corrupción (encoding UTF-8 vs binario)
- [ ] **Paso 2:** Regenerar especificación
```bash
cd mezclas && node scripts/generate-openapi.mjs  # o script existente
```

- [ ] **Paso 3:** Verificar JSON válido
```bash
node -e "console.log(JSON.parse(require('fs').readFileSync('frontend-v2/openapi-spec.json', 'utf8')))"
```

- [ ] **Paso 4: Commit**

```bash
git add frontend-v2/openapi-spec.json
git commit -m "fix: regenerate openapi-spec.json with valid UTF-8 encoding (fix API-003)"
```

---

### Task 5.3: Actualizar Documentación Completa Post-Fixes

**Archivos:**
- Actualizar: `CONTEXT.md` (versión, fixes aplicados)
- Actualizar: `README.md` (nuevas features: PgBouncer, Read Replicas, Circuit Breaker, Versionado)
- Actualizar: `docs/06-SEGURIDAD.md` (fixes sanitization, Circuit Breaker, rate limit Redis)
- Actualizar: `docs/13-REGLAS-API.md` (versionado v1, response schemas)
- Actualizar: `docs/04-BASE-DATOS.md` (PgBouncer, Read Replicas, particionado)
- Crear: `docs/ARQUITECTURA-ESCALABILIDAD.md` (nuevo doc)

- [ ] **Paso 1:** Actualizar cada doc con cambios aplicados
- [ ] **Paso 2:** Commit docs

```bash
git commit -m "docs: update all documentation post-audit fixes (PgBouncer, Read Replicas, Circuit Breaker, v1 API, etc.)"
```

---

## FASE 6: GO/NO-GO VALIDATION (Semana 9)

### Task 6.1: Penetration Testing Básico

**Archivos:**
- Ejecutar: `npm run security:audit` (si existe) o `OWASP ZAP` / `k6`

- [ ] **Paso 1:** Ejecutar OWASP ZAP baseline scan
- [ ] **Paso 2:** Ejecutar k6 load test (100 VUs, 5 min)
- [ ] **Paso 3:** Verificar 0 vulnerabilidades críticas/altas

---

### Task 6.2: Load Testing con k6

**Archivos:**
- Crear: `scripts/load-test/k6-script.js`

- [ ] **Paso 1:** Script k6 con escenarios: login, listar empleados, crear nómina, reportes
- [ ] **Paso 2:** Ejecutar 100 VUs × 5 min
- [ ] **Paso 3:** Verificar: p95 < 500ms, error rate < 0.1%, 0 timeouts

---

### Task 6.3: Disaster Recovery Drill

**Archivos:**
- Documentar: `docs/RUNBOOK-DISASTER-RECOVERY.md`

- [ ] **Paso 1:** Simular fallo PostgreSQL master → failover a replica
- [ ] **Paso 2:** Simular fallo Redis → Circuit Breaker OPEN → fallback
- [ ] **Paso 3:** Simular fallo PgBouncer → reconexión automática
- [ ] **Paso 4:** Documentar runbook

---

### Task 6.4: Go/No-Go Review Final

**Archivos:**
- Crear: `docs/GO-NO-GO-REVIEW-2026-08-XX.md`

- [ ] **Paso 1:** Checklist final de 15 bloqueadores
- [ ] **Paso 2:** Firma de leads (Backend, Frontend, DevOps, Security, DB)
- [ ] **Paso 3:** Decisión Go/No-Go documentada
- [ ] **Paso 4: Commit final**

```bash
git commit -m "chore: Go/No-Go review complete - APPROVED FOR PRODUCTION"
```

---

## ORDEN DE EJECUCIÓN Y DEPENDENCIAS

```mermaid
graph TD
    A[Fase 0: Prep] --> B[Fase 1: Infra Crítica]
    B --> C1[Task 1.1 PgBouncer]
    B --> C2[Task 1.2 Read Replicas]
    B --> C3[Task 1.3 Circuit Breaker]
    C1 --> D[Fase 2: Seguridad]
    C2 --> D
    C3 --> D
    D --> E1[Task 1.4 fn_tiene_permiso]
    D --> E2[Task 1.5 checkModulo]
    D --> E3[Task 1.6 Sanitization]
    D --> E4[Task 1.7 id_empresa removal]
    D --> E5[Task 1.8 N+1 fix]
    D --> E6[Task 1.9 Redis invalidate]
    D --> E7[Task 1.10 Rate Limit Redis]
    D --> E8[Task 1.11 Feature Flags Redis]
    D --> E9[Task 1.12 sqlTraceHook]
    D --> E10[Task 1.13 Roles SISTEMA]
    D --> E11[Task 1.14 Categorías dinámicas]
    D --> E12[Task 1.15 Versionado API]
    E1 --> F[Fase 3: API/Frontend]
    E2 --> F
    E3 --> F
    E4 --> F
    E5 --> F
    E6 --> F
    E7 --> F
    E8 --> F
    E9 --> F
    E10 --> F
    E11 --> F
    E12 --> F
    F --> G[Fase 4: Escalabilidad]
    G --> H[Fase 5: Consistencia]
    H --> I[Fase 6: Go/No-Go]
```

---

## CRONOGRAMA RESUMIDO

| Semana | Fases | Entregables Críticos |
|--------|-------|---------------------|
| 0 | Fase 0 | Docs actualizados, codebase-memory refresh, baseline tests |
| 1-2 | Fase 1 | **PgBouncer, Read Replicas, Circuit Breaker, fn_tiene_permiso, checkModulo, sanitization, id_empresa, N+1, Redis invalidate, Rate Limit Redis, Feature Flags Redis, sqlTraceHook, Roles SISTEMA, Categorías dinámicas, Versionado API** |
| 3-4 | Fase 2 | **AUDITOR role, SOPORTE_N1 role, MATRIX seed, Mapeo RBAC-SaaS** |
| 5-6 | Fase 3 | **Response schemas OpenAPI, Device docs, lazyImportsMap dinámico** |
| 7-8 | Fase 4 | **Particionado tablas, DistributedCache (si cluster)** |
| 9 | Fase 5-6 | **FK menu_group, openapi-spec fix, Docs completas, PenTesting, Load Test, DR Drill, Go/No-Go** |

---

## EJECUCIÓN: DOS OPCIONES

**Opción 1: Subagent-Driven (Recomendado)**
- Un subagent fresco por task
- Review entre tasks
- Iteración rápida

**Opción 2: Inline Execution**
- Ejecutar tasks en esta sesión
- Batch execution con checkpoints

**¿Cuál prefieres?** Si Subagent-Driven, invoco `superpowers:subagent-driven-development`. Si Inline, invoco `superpowers:executing-plans`.

---

*Plan generado: 2026-08-22 | Total tasks: ~50 | Estimated effort: 4.5 meses / 2-3 ingenieros senior + 1 DevOps*