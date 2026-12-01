# Runbook de Recuperación ante Desastres

## Escenarios de Fallo

### 1. Fallo PostgreSQL Master
**Detección:** Health check `/health/ready` falla, métricas `db_connection_errors` incrementan
**Acción:**
1. Verificar PostgreSQL accesible: `docker compose -f mezclas/docker-compose.yml exec postgres pg_isready -U postgres -d agroface`
2. Si contenedor caído: `docker compose -f mezclas/docker-compose.yml restart postgres`
3. Si datos corruptos: Restaurar desde backup (ver sección "Restore PostgreSQL desde Backup")
4. Verificar app recuperada: `curl http://localhost:3002/health/ready`

### 2. Fallo Redis
**Detección:** Circuit Breaker OPEN, métricas `redis_errors` incrementan, cache hit rate cae a 0%
**Acción:**
1. Circuit Breaker abre automáticamente (fallback a sin cache)
2. Investigar causa raíz (memoria, red, OOM): `docker compose -f mezclas/docker-compose.yml logs redis`
3. Reiniciar Redis: `docker compose -f mezclas/docker-compose.yml restart redis`
4. Verificar Circuit Breaker CLOSED tras recuperación: `curl -H "Authorization: Bearer <token>" http://localhost:3002/health/metrics | grep circuitState`

### 3. Fallo PgBouncer
**Detección:** Connection pool exhausted, timeouts en queries, `/health/ready` reporta database DOWN
**Acción:**
1. Verificar logs: `docker compose -f mezclas/docker-compose.yml logs pgbouncer`
2. Reiniciar: `docker compose -f mezclas/docker-compose.yml restart pgbouncer`
3. Verificar pool: `docker compose -f mezclas/docker-compose.yml exec pgbouncer psql -U postgres -c "SHOW POOLS"`
4. Verificar app recuperada: `curl http://localhost:3002/health/ready`

### 4. Fallo Aplicación (Node.js)
**Detección:** Health check `/health/live` falla, 5xx errors, métricas `http_requests_total{status=~"5.."}` incrementan
**Acción:**
1. Verificar logs: `docker compose -f mezclas/docker-compose.yml logs app`
2. Reiniciar: `docker compose -f mezclas/docker-compose.yml restart app`
3. Verificar: `curl http://localhost:3002/health/live`

### 5. Fallo Nginx (Reverse Proxy)
**Detección:** Puerto 80/443 no responde, 502 Bad Gateway
**Acción:**
1. Verificar logs: `docker compose -f mezclas/docker-compose.yml logs nginx`
2. Reiniciar: `docker compose -f mezclas/docker-compose.yml restart nginx`
3. Verificar: `curl -I http://localhost/health/live`

## Procedimientos de Recuperación

### Restore PostgreSQL desde Backup
```bash
# Desde backup más reciente (local)
docker compose -f mezclas/docker-compose.yml exec -T postgres pg_restore -U postgres -d agroface /backups/agroface_latest.dump

# Desde archivo local en host
docker cp /ruta/backup.dump agroface-postgres:/tmp/backup.dump
docker compose -f mezclas/docker-compose.yml exec -T postgres pg_restore -U postgres -d agroface /tmp/backup.dump

# Desde S3 (requiere AWS CLI configurado)
aws s3 cp s3://mezclas-backups/db-backups/agroface_2026-08-22T02-00-00.dump /tmp/restore.dump
docker cp /tmp/restore.dump agroface-postgres:/tmp/restore.dump
docker compose -f mezclas/docker-compose.yml exec -T postgres pg_restore -U postgres -d agroface /tmp/restore.dump
```

### Verificación Post-Recuperación
```bash
# Verificar integridad referencial (constraints no validadas)
docker compose -f mezclas/docker-compose.yml exec -T postgres psql -U postgres -d agroface -c "
SELECT conname, conrelid::regclass, confrelid::regclass 
FROM pg_constraint 
WHERE contype = 'f' AND convalidated = false;
"

# Verificar conteos principales
docker compose -f mezclas/docker-compose.yml exec -T postgres psql -U postgres -d agroface -c "
SELECT 'auditoria_logs' as tabla, count(*) FROM auditoria_logs
UNION ALL SELECT 'asistencia', count(*) FROM asistencia
UNION ALL SELECT 'produccion', count(*) FROM produccion
UNION ALL SELECT 'empleados', count(*) FROM empleados
UNION ALL SELECT 'empresas', count(*) FROM empresas
UNION ALL SELECT 'usuarios', count(*) FROM usuarios;
"

# Verificar health checks
curl http://localhost:3002/health/live
curl http://localhost:3002/health/ready
curl -H "Authorization: Bearer <token>" http://localhost:3002/health/metrics
```

### Verificación de Circuit Breaker Redis
```bash
# Obtener token de autenticación (ajustar credenciales)
TOKEN=$(curl -s -X POST http://localhost:3002/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@agroface.com","password":"password123"}' | jq -r .token)

# Verificar estado circuit breaker
curl -H "Authorization: Bearer $TOKEN" http://localhost:3002/health/metrics | jq '.cache.circuitState'

# Forzar reset si necesario
curl -X POST -H "Authorization: Bearer $TOKEN" http://localhost:3002/api/admin/cache/reset-circuit
```

## Escalación y Contactos

| Nivel | Contacto | Tiempo Respuesta | Escenarios |
|-------|----------|------------------|------------|
| 1 - On-call DevOps | [devops-oncall@empresa.com] | 15 min | Reinicio servicios, failover básico |
| 2 - DBA Primary | [dba-primary@empresa.com] | 30 min | Corrupción datos, restore backup, réplicas |
| 3 - DevOps Lead | [devops-lead@empresa.com] | 1 hora | Arquitectura, decisiones críticas |
| 4 - Security Team | [security@empresa.com] | 2 horas | Brechas, acceso no autorizado |

## Pruebas Programadas

| Prueba | Frecuencia | Responsable | Script |
|--------|------------|-------------|--------|
| DR Drill básico | Mensual (primer lunes) | DevOps On-call | `scripts/disaster-recovery/dr-drill.sh` |
| Backup restore test | Trimestral | DBA | `scripts/backup/restore-db.mjs` |
| Full failover test | Semestral | DevOps Lead | Manual + `dr-drill.sh` extendido |
| Circuit breaker test | Mensual | DevOps On-call | `scripts/disaster-recovery/test-circuit-breaker.sh` |

## Runbook de Ejecución DR Drill

### Pre-requisitos
- Acceso a servidor Docker host
- Docker Compose v2+
- Credenciales DB/Redis en `.env`
- Token admin válido para endpoints autenticados

### Ejecución
```bash
cd /ruta/proyecto/empresa
chmod +x scripts/disaster-recovery/dr-drill.sh
./scripts/disaster-recovery/dr-drill.sh
```

### Criterios de Éxito
- [ ] PostgreSQL stop/start: app detecta y recupera (< 30s)
- [ ] Redis stop/start: circuit breaker abre/cierra correctamente
- [ ] PgBouncer stop/start: pool se restablece
- [ ] Integridad datos: conteos coinciden pre/post
- [ ] Métricas Prometheus: expuestas y actualizadas

### Rollback Plan
Si drill causa inestabilidad prolongada (> 5 min):
1. `docker compose -f mezclas/docker-compose.yml restart`
2. Verificar todos los health checks
3. Documentar incidente en post-mortem

## Métricas Clave de Observabilidad

| Métrica | Umbral Alerta | Acción |
|---------|---------------|--------|
| `db_connection_errors` | > 5/min | Investigar PostgreSQL/PgBouncer |
| `redis_errors_total` | > 10/min | Verificar Redis, circuit breaker |
| `http_requests_total{status=~"5.."}` | > 1% | Verificar app logs |
| `circuit_breaker_state{state="open"}` | = 1 | Redis degradado, investigar |
| `pgbouncer_pool_usage` | > 80% | Escalar pool o investigar leaks |

## Apéndice: Comandos Útiles

```bash
# Ver estado todos los servicios
docker compose -f mezclas/docker-compose.yml ps

# Logs recientes (últimas 100 líneas)
docker compose -f mezclas/docker-compose.yml logs --tail=100 -f

# Entrar a contenedor PostgreSQL
docker compose -f mezclas/docker-compose.yml exec postgres psql -U postgres -d agroface

# Backup manual inmediato
docker compose -f mezclas/docker-compose.yml exec backup-cron /usr/local/bin/node /app/scripts/backup/backup-db.mjs

# Ver métricas Prometheus crudas
curl http://localhost:3002/metrics

# Ver dashboards Grafana
open http://localhost:3001 (admin/admin)
```