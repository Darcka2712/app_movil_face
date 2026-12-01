---
name: accounting-audit
description: >
  Auditoria contable para desarrollo de software. Control interno, segregacion de
  funciones, evidencias, trazabilidad, bitacoras, auditoria de polizas, revision de
  saldos, integridad de datos, anomalías, riesgos, duplicados y controles de acceso.
---

# Skill: accounting-audit

## Propósito
Guiar revisiones de calidad, seguridad e integridad de implementaciones contables de FACE Nexus, sin operar datos productivos.

## Conocimientos cubiertos
- Control interno: politicas y procedimientos para salvaguardar activos y datos contables.
- Segregacion de funciones: quien registra, quien autoriza y quien concilia deben ser distintos.
- Evidencias: documentos que respaldan cada asiento contable.
- Trazabilidad: rastro de cada transaccion desde el origen hasta el estado financiero.
- Bitacoras: registros de acceso, cambios y operaciones contables (quien, que, cuando).
- Auditoria de polizas: revision de que cada poliza cuadre y tenga soporte.
- Revision de saldos: comparar saldos contables contra soportes y terceros.
- Integridad de datos: constraints, FK, unicidad, sin asientos huérfanos.
- Anomalías: montos inusuales, fechas fuera de periodo, cuentas inactivas usadas.
- Riesgos: fraude, error, omision, duplicacion.
- Duplicados: misma transaccion registrada mas de una vez.
- Controles de acceso: RBAC/ABAC, quien puede crear, editar, anular polizas.

## Integracion con FACE Nexus
- Backend: Node.js ESM + Express + Sequelize 6 + PostgreSQL 17.
- Auditoria implementada en `fn_tiene_permiso` (migs 099/103) para acceso SISTEMA/MASTER.
- Soft delete y bitacoras de cambios.
- FK con `ON DELETE` explícito.
- Validaciones de negocio en servicio, no en DTO.

## Limitaciones
- No elimina datos empresariales.
- No accede a secretos sin necesidad.
- Auditoria de lectura y reporte, no ejecucion de acciones correctivas productivas.
