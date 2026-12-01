---
name: accounting-fundamentals
description: >
  Contabilidad general para desarrollo de software. Partida doble, cargos y abonos,
  catálogo de cuentas, pólizas, asientos, libro diario, libro mayor, balanza de
  comprobación, estados financieros, periodos, cierres, reversiones y correcciones.
  Se usa para analizar requerimientos contables y validar lógica de contabilización.
---

# Skill: accounting-fundamentals

## Propósito
Proveer conocimientos de contabilidad general a los agentes de desarrollo de FACE Nexus para que analicen requisitos, diseñen reglas contables y validen la contabilización de transacciones sin operar contra bases productivas.

## Conocimientos cubiertos
- Partida doble: cada asiento tiene al menos un cargo y un abono; cargos = abonos.
- Cargos (debitos) y abonos (creditos): efecto por tipo de cuenta.
- Catálogo de cuentas: estructura jerarquica, codigos, naturaleza (deudora/acreedora).
- Póliza: conjunto de asientos con fecha, concepto, referencia y totales equilibrados.
- Asiento: cuenta, cargo, abono, fecha, periodo, comprobante.
- Libro diario: registro cronologico de asientos.
- Libro mayor: acumulado por cuenta de los asientos del diario.
- Balanza de comprobación: saldos de todas las cuentas, suma de cargos = suma de abonos.
- Estados financieros: balance general, estado de resultados, estado de cambios en capital, flujo de efectivo.
- Periodos contables: apertura, ejercicio, cierre.
- Cierres de periodo: cierre de cuentas de resultados a resultados del ejercicio.
- Reversiones: asientos de periodo anterior que se anulan en el nuevo periodo.
- Correcciones: asientos de ajuste para errores contables.
- Integridad contable: cada póliza debe cuadrar; no hay asientos huérfanos; periodos bloqueados tras cierre.

## Reglas de validacion (para agente)
1. Cada póliza: suma de cargos == suma de abonos. Si no, rechazar.
2. Cada cuenta referenciada debe existir en el catálogo de cuentas activo.
3. Un asiento no puede afectar una cuenta de periodo cerrado (excepto reversión autorizada).
4. Cada asiento requiere: fecha valida, cuenta valida, monto >= 0, lado (cargo/abono), concepto.
5. Soft delete contable: no borrar asientos, anular con asiento de reverso.

## Integracion con FACE Nexus
- Backend: Node.js ESM + Express + Sequelize 6 + PostgreSQL 17.
- Patrón modulo: service -> repository -> BD.
- Soft delete: `activo = false`, nunca DELETE físico.
- Transacciones: `DbHelper.withTransaction()` para asientos multipaso.
- FK con `ON DELETE` explícito.
- DTO con Zod para validación de entrada.

## Limitaciones
- No ejecuta operaciones financieras reales.
- No conecta a BD productiva.
- No emite CFDI ni declara impuestos (ver mexican-tax-accounting).
