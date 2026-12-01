---
name: accounting-system-design
description: >
  Arquitectura de sistemas contables ERP para desarrollo. Modularidad, multiempresa,
  multitenant, catalogo contable, polizas, asientos, periodos, cierres, reversiones,
  transacciones, APIs, integridad referencial, seguridad RBAC/ABAC, auditoria,
  integraciones, eventos y consistencia de datos. Conoce las convenciones de FACE Nexus.
---

# Skill: accounting-system-design

## Propósito
Traducir requerimientos contables en diseños tecnicos compatibles con el stack y patrones de FACE Nexus.

## Conocimientos cubiertos
- Arquitectura modular: modulos independientes con interfaces claras (service/repository/controller/routes/dto).
- Multiempresa: datos isolados por empresa, misma instancia.
- Multitenant: isolates logicos entre inquilinos.
- Catalogo contable: cuentas, codigos, naturaleza, jerarquia.
- Polizas y asientos: estructura, equilibrio, referencia.
- Periodos contables: apertura, ejercicio, cierre, bloqueo.
- Cierres y reversiones: cierre de ejercicios, asientos de reverso.
- Transacciones: atomicidad en operaciones contables multipaso.
- APIs: endpoints REST, validacion, respuesta estandar {success, data}.
- Integridad referencial: FK con ON DELETE explícito, no orfanos.
- Seguridad: RBAC y ABAC, jose para auth, permisos por modulo.
- Auditoria: bitacoras, trazabilidad, acceso SISTEMA/MASTER.
- Integraciones: eventos, webhooks, modulos externos.
- Consistencia de datos: soft delete, transacciones, validaciones.

## Convenciones tecnicas de FACE Nexus (obligatorias)
- Stack: Node.js ESM + Express + PostgreSQL 17 + Sequelize 6.
- Backend entry: src/app.mjs, src/server/server.mjs.
- DB: src/db/DatabaseConnection.mjs.
- Validacion: Zod 4.4.3 en src/modules/{mod}/dto/.
- Auth: jose (nunca jsonwebtoken), JWT key via Buffer.from(key,'utf8').
- Env vars: envs.VAR, nunca process.env.VAR.
- Errores: CustomError, nunca new Error().
- Transaccion: DbHelper.withTransaction(), nunca sequelize.transaction() manual.
- DI: constructor/factory, nunca new Dep() interno.
- Capas: Controller -> Service -> Repository -> PostgreSQL.
- Soft delete: activo = false, nunca DELETE físico.
- Response: {success, data}.
- Paginacion: page/pageSize/hasNext/hasPrev.
- Async: asyncHandler, no try/catch manual.
- FK: ON DELETE explícito.
- Eventos: despues de commit.
- IdParamDTO para parametros de ruta.
- Uniqueness: servicio/repositorio, no DTO.

## Estructura de modulo estandar
src/modules/{nombre}/
├── controllers/{Nombre}Controller.js
├── services/{Nombre}Service.js
├── repositories/{Nombre}Repository.js
├── routes/{nombre}.routes.js
├── dto/index.js, dto/{Nombre}DTO.js
├── test/{Nombre}Service.test.js
└── index.js

## Integracion con el ecosistema
- El agente accounting-architect usa esta skill para disenar modulos contables.
- Los demas agentes validan que sus propuestas respeten estas convenciones.

## Limitaciones
- No imponer tecnologias nuevas.
- No reemplazar componentes existentes sin analizar utilidad.
- No inventar modulos ni funcionalidades.
