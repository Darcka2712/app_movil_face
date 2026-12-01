---
name: bank-reconciliation
description: >
  Conciliaciones bancarias para desarrollo de software. Importacion de movimientos
  (CSV, OFX, QIF), matching, transferencias, depositos, comisiones, diferencias,
  duplicados, movimientos pendientes, cuentas por pagar y cobrar.
---

# Skill: bank-reconciliation

## Propósito
Guiar el diseno de algoritmos y modulos de conciliacion bancaria para FACE Nexus, sin ejecutar movimientos bancarios reales.

## Conocimientos cubiertos
- Importacion de movimientos bancarios: CSV, OFX, QIF.
- Matching: emparejar movimientos bancarios con asientos contables.
- Transferencias: movimientos entre cuentas propias.
- Depositos: ingresos en cuenta bancaria.
- Comisiones: cargos bancarios.
- Diferencias: montos que no cuadran entre banco y contabilidad.
- Duplicados: mismo movimiento registrado dos veces.
- Movimientos pendientes: registrados en contabilidad pero no en banco (o viceversa).
- Cuentas por pagar: pendientes de pago a proveedores.
- Cuentas por cobrar: pendientes de cobro a clientes.
- Regla de conciliacion: saldo bancario + depositos en transito - cheques pendientes = saldo contable.

## Integracion con FACE Nexus
- Backend: Node.js ESM + Express + Sequelize 6 + PostgreSQL 17.
- Idempotencia: no reprocesar el mismo archivo de movimientos dos veces.
- Transacciones para aplicar conciliaciones (DbHelper.withTransaction).
- Soft delete: `activo = false`.
- Validacion de archivo importado con Zod.

## Limitaciones
- No transfiere fondos ni ejecuta pagos bancarios.
- No conecta a banca en línea real.
