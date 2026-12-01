# Design — Reglas de dependencia entre módulos SaaS

**Fecha:** 2026-10-11
**Estado:** Aprobado (brainstorming)
**Decisión de alcance:** Opción B — rechazo explícito en paquetes Y toggle manual. Sin cascada automática.

---

## 1. Regla de negocio

Algunos módulos SaaS solo operan si sus dependientes están activos en la empresa:

| Módulo     | Requiere            | Motivo                                                            |
| ---------- | ------------------- | ----------------------------------------------------------------- |
| ASISTENCIA | DISPOSITIVOS        | El check-in del empleado se registra vía tablet/terminal IoT      |
| PRODUCCION | ASISTENCIA, DISPOSITIVOS | Producción se registra vía dispositivo y exige asistencia previa (ya validada en `ProduccionService`: `El empleado no tiene asistencia registrada en la fecha indicada`) |

El seed actual del paquete BASICO (migración 052) incluye ASISTENCIA+PRODUCCION pero NO DISPOSITIVOS — inconsistente con estas reglas. ESTANDAR y PREMIUM ya incluyen DISPOSITIVOS.

## 2. Fuente única de dependencias

Constante en código (no tabla — las dependencias son reglas de arquitectura del producto, cambiarlas requiere deploy):

```js
// src/modules/licencia/services/ModuleDependencyService.js
export const MODULO_DEPENDENCIAS = {
  ASISTENCIA: ['DISPOSITIVOS'],
  PRODUCCION: ['ASISTENCIA', 'DISPOSITIVOS'],
}
```

Servicio con 3 validaciones puras (sin DB, sin I/O):

```js
validarActivacion(actuales: string[], aActivar: string[])
// Para cada módulo en aActivar: sus deps deben estar en (actuales ∪ aActivar)
// Error: "Para activar 'PRODUCCION' primero activa: ASISTENCIA, DISPOSITIVOS"

validarDesactivacion(actuales: string[], aDesactivar: string[])
// Ningún módulo activo restante (actuales − aDesactivar) puede depender de lo que se quita
// Error: "No se puede desactivar 'DISPOSITIVOS' porque 'ASISTENCIA' depende de él"

validarPaqueteCompleto(modulos: string[])
// Clausura: para cada módulo en modulos, sus deps ⊆ modulos
// Error: "El paquete debe incluir: ASISTENCIA, DISPOSITIVOS (requeridos por PRODUCCION)"
```

**Regla de alcance:** validar solo el delta de la operación. Estado pre-existente roto no bloquea operaciones no relacionadas.

## 3. Puntos de validación (4 caminos)

### A. CRUD de paquetes — `PaqueteModuloService` (`mezclas/src/modules/paquetes-modulos/services/PaqueteModuloService.js`)

| Método               | Validación                                                        |
| -------------------- | ----------------------------------------------------------------- |
| `agregarModulos`     | `validarPaqueteCompleto(existentes ∪ nuevos)` antes del write     |
| `reemplazarModulos`  | `validarPaqueteCompleto(nuevos)` antes del write                  |
| `quitarModulo`       | `validarPaqueteCompleto(restantes)` antes del write               |

### B. Aplicar paquete — `PaqueteModuloService.aplicarAEmpresa`

Antes del batch insert: fetch de `empresa_modulos` activos actuales de la empresa → `validarActivacion(actuales, codigosDelPaquete)`. Rechaza 400 si el paquete activa PRODUCCION y ni el paquete ni la empresa traen ASISTENCIA/DISPOSITIVOS.

### C. Toggle manual — `CorporativoModuleService.toggleModuloEmpresa` (`mezclas/src/modules/master/services/CorporativoModuleService.js`)

- `activo=true` → `validarActivacion(actuales, [codigo])`
- `activo=false` → `validarDesactivacion(actuales, [codigo])`

Validación ANTES del `if (this.repository?.toggleModuloEmpresa)` — común a ambos caminos (repository inyectado o query directa).

### D. Recálculo automático — NO se toca

`ModuleConfigService.aplicarConfiguracionModulos` (motor required/forbidden por config de empresa: tipo_nomina, áreas, sector) queda intacto. Sus required vienen de configuración, no de dependencias intrínsecas. Meter validación ahí rompería recálculos existentes sin relación. Si surge, es task aparte.

## 4. Migración — `sql/migrations/260-modulo-dependencias-dispositivos.sql`

Datos de prueba → la migración repara en vez de dejar estados rotos:

**(a) Seed BASICO** — agregar DISPOSITIVOS:
```sql
INSERT INTO paquetes_modulos_items (id_paquete, id_modulo_sistema, activo)
SELECT p.id_paquete, ms.id_modulo_sistema, 1
FROM paquetes_modulos p, modulos_sistema ms
WHERE p.clave = 'BASICO' AND ms.codigo = 'DISPOSITIVOS'
ON CONFLICT (id_paquete, id_modulo_sistema) DO NOTHING;
```

**(b) Reparar empresas rotas:**
```sql
-- Empresas con ASISTENCIA o PRODUCCION activos sin DISPOSITIVOS → activar DISPOSITIVOS
INSERT INTO empresa_modulos (id_empresa, id_modulo_sistema, activo, origen)
SELECT DISTINCT em.id_empresa, disp.id_modulo_sistema, 1, 'auto-dependencia'
FROM empresa_modulos em
JOIN modulos_sistema ms ON ms.id_modulo_sistema = em.id_modulo_sistema
CROSS JOIN modulos_sistema disp ON disp.codigo = 'DISPOSITIVOS'
WHERE em.activo = 1 AND ms.codigo IN ('ASISTENCIA', 'PRODUCCION')
ON CONFLICT (id_empresa, id_modulo_sistema) DO UPDATE SET activo = 1;

-- Empresas con PRODUCCION activo sin ASISTENCIA → activar ASISTENCIA
INSERT INTO empresa_modulos (id_empresa, id_modulo_sistema, activo, origen)
SELECT DISTINCT em.id_empresa, asis.id_modulo_sistema, 1, 'auto-dependencia'
FROM empresa_modulos em
JOIN modulos_sistema ms ON ms.id_modulo_sistema = em.id_modulo_sistema
CROSS JOIN modulos_sistema asis ON asis.codigo = 'ASISTENCIA'
WHERE em.activo = 1 AND ms.codigo = 'PRODUCCION'
ON CONFLICT (id_empresa, id_modulo_sistema) DO UPDATE SET activo = 1;
```

**(c) Verificación** — bloque DO$$ + RAISE NOTICE (patrón del repo).

## 5. Tests

- **Unit `ModuleDependencyService.test.js`** (nuevo): activación OK/bloqueada, desactivación OK/bloqueada (quitar DISPOSITIVOS con ASISTENCIA activa), paquete completo/incompleto, cadena PRODUCCION → ASISTENCIA + DISPOSITIVOS.
- **Unit `PaqueteModuloService.test.js`** (extender): `agregarModulos` rechaza set incompleto; `quitarModulo` rechaza quitar dependiente; `aplicarAEmpresa` rechaza incompatible con estado actual.
- **Unit `CorporativoModuleService.test.js`** (extender): toggle activar sin deps → ValidationError; toggle desactivar con dependientes → ValidationError.

## 6. Frontend

Sin cambio obligatorio. Los 400 se muestran vía interceptor/toast existente en master y paquetes. Nice-to-have (fuera de scope): auto-marcar dependientes en `PaqueteModuloModal`.

## 7. Docs

- `src/modules/paquetes-modulos/README.md` — sección "Reglas de dependencia".
- `docs/11-REGLAS-DE-NEGOCIO.md` — línea equivalente.

## 8. Fuera de scope

- Cascada automática al desactivar (rechazada — efectos ocultos con datos reales).
- Tabla editable de dependencias (YAGNI).
- Dependencias AREAS_ADMIN ↔ AREAS_PRODUCCION (catálogos, no regla dura).
- Validación en `recalcularModulosEmpresa`.
- UI de auto-marcar dependientes en paquetes.
