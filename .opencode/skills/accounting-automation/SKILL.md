---
name: accounting-automation
description: >
  Automatizacion contable desde el desarrollo: reglas contables, generacion de
  polizas, clasificacion de transacciones, integracion de modulos, procesamiento
  de CFDI, OCR, idempotencia, eventos, flujos de aprobacion, deteccion de
  anomalías y pruebas automatizadas. No ejecuta operaciones financieras reales.
---

# Skill: accounting-automation

## Propósito
Guiar el diseno de automatizacion contable para FACE Nexus: generacion de polizas, clasificacion, integracion entre modulos y eventos, sin ejecutar operaciones financieras reales.

## Conocimientos cubiertos
- Reglas contables: mapeo de transacciones a cuentas y asientos.
- Generacion de polizas: crear asientos contables automaticamente desde eventos de negocio.
- Clasificacion de transacciones: asignar cuenta contable segun tipo de operacion.
- Integracion de modulos: eventos entre modulos contables (ventas, compras, nomina, inventario).
- Procesamiento de CFDI: validar y contabilizar CFDI recibidos/emitidos.
- OCR: extraccion de datos de comprobantes (soporte, no operacion real).
- Idempotencia: misma entrada no genera polizas duplicadas.
- Eventos: publicacion y consumo de eventos contables despues de commit.
- Flujos de aprobacion: quien autoriza una poliza antes de contabilizarla.
- Detección de anomalías: patrones inusuales en transacciones contables.
- Pruebas automatizadas: pruebas de reglas contables, polizas y conciliaciones.

## Integracion con FACE Nexus
- Backend: Node.js ESM + Express + Sequelize 6 + PostgreSQL 17.
- Eventos despues de commit (regla del proyecto).
- Transacciones: `DbHelper.withTransaction()` para generacion multipaso.
- Soft delete: `activo = false`.
- DTO con Zod para entradas.
- Uniqueness validada en servicio/repositorio, no en DTO.

## Limitaciones
- No ejecuta pagos ni transferencias reales.
- No emite CFDI reales.
- No opera contra BD productiva.
