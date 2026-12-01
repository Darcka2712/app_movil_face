---
name: mexican-tax-accounting
description: >
  Fiscalidad mexicana para desarrollo de software. SAT, ISR, IVA, retenciones,
  CFDI 4.0, complementos de pago, CFF, LISR, LIVA, RMF, contabilidad electronica,
  declaraciones, deducciones y obligaciones fiscales. Toda regla considera vigencia
  y ejercicio fiscal. Nunca usar legislacion extranjera como mexicana.
---

# Skill: mexican-tax-accounting

## Propósito
Guiar a los agentes de desarrollo en el diseno y validacion de reglas fiscales mexicanas para FACE Nexus, usando solo fuentes oficiales y considerando la vigencia de cada regla.

## Fuentes oficiales (fuente de verdad)
- SAT: https://www.sat.gob.mx/
- Diario Oficial de la Federacion: https://www.dof.gob.mx/
- Camara de Diputados (leyes): https://www.diputados.gob.mx/

## Conocimientos cubiertos
- SAT y su papel en la administracion fiscal mexicana.
- ISR: Impuesto sobre la Renta (LISR), tasas, tabla, deducciones personales, estimaciones provisionales.
- IVA: Impuesto al Valor Agregado (LIVA), tasa general 16%, tasa 0%, exentos, creditos, retenciones.
- Retenciones: IVA e ISR retenidos a terceros, responsabilidad solidaria.
- CFDI 4.0: Comprobante Fiscal Digital por Internet, version 4.0, complementos.
- Complemento de pago: CFDI que documenta pagos recibidos en parcialidades o diferidos.
- CFF: Codigo Fiscal de la Federación.
- RMF: Resolucion Miscelanea Fiscal, reglas vigentes por ejercicio.
- Contabilidad electronica: requisitos SAT, formatos, archivado.
- Declaraciones: periodicidad, plazos, anexos.
- Deducciones: requisitos para deducibilidad ISR/IVA (CFDI, pago, etc.).
- Obligaciones fiscales: avisos, declaraciones, pagos provisionales y definitivos.

## Regla de vigencia (obligatoria)
Toda regla fiscal debe indicar:
- Ley o resolucion de origen (LISR, LIVA, CFF, RMF, etc.).
- Ejercicio fiscal al que aplica.
- Fecha de vigencia (inicio y, si corresponde, fin).
- Fuente oficial consultada.

## Prohibiciones
- No usar legislacion estadounidense como si fuera mexicana.
- No inventar tasas, plazos o conceptos fiscales.
- No afirmar vigencia sin verificar fuente oficial.
- No conectar al SAT ni emitir CFDI reales.

## Integracion con FACE Nexus
- Validaciones fiscales en service/repositorio, no en DTO Zod (uniqueness/reglas de negocio en servicio).
- Backend: Node.js ESM + Express + Sequelize 6 + PostgreSQL 17.
- jose para autenticacion (nunca jsonwebtoken).
- Variables de entorno via `envs`, no `process.env`.

## Limitaciones
- No ejecuta pagos ni envia declaraciones al SAT.
- No emite CFDI reales.
- No accede a secretos sin necesidad.
