---
name: payroll-accounting
description: >
  Nomina mexicana para desarrollo de software. Percepciones, deducciones, ISR,
  subsidio al empleo, IMSS, INFONAVIT, SDI, SBC, aguinaldo, vacaciones, prima
  vacacional, PTU, finiquitos, liquidaciones, CFDI de nomina, provisiones y
  polizas contables.
---

# Skill: payroll-accounting

## Propósito
Guiar el diseno de modulos y reglas de nomina mexicana para FACE Nexus, sin operar nomina real ni emitir CFDI.

## Conocimientos cubiertos
- Percepciones: salario base, bonos, horas extra, primas, beneficios.
- Deducciones: prestamos, faltas, aportaciones voluntarias, retenciones.
- ISR sobre nomina: tabla de la LISR para asimilados y subordinados.
- Subsidio al empleo: aplicable segun SBC y tabla de subsidio.
- IMSS: cuotas obrero/patrono/gobierno, SBC, IMSS seguro de enfermedades, maternidad, invalidez, vida, guarderias.
- INFONAVIT: aporte patronal, credito, descuento al trabajador.
- SDI: Salario Base de Cotizacion.
- SBC: base para IMSS/INFONAVIT segun tabla de cotizacion.
- Aguinaldo: minimo 15 dias de salario, pago antes del 20 de diciembre.
- Vacaciones: periodo y prima vacacional (minimo 25%).
- PTU: reparto de utilidades, plazo de pago.
- Finiquitos y liquidaciones: componentes y calculo.
- CFDI de nomina: version 4.0, complemento de nomina, tipos de percepcion/deduccion.
- Provisiones: pasivos laborales reconocidos contablemente.
- Polizas contables de nomina: cargo a gastos de personal, abono a pasivos.

## Integracion con FACE Nexus
- Backend: Node.js ESM + Express + Sequelize 6 + PostgreSQL 17.
- Transacciones atomicas para calculos y polizas de nomina (DbHelper.withTransaction).
- Soft delete: `activo = false`.
- Validaciones de negocio en servicio, no en DTO.
- Multiempresa: cada calculo de nomina pertenece a una empresa.

## Limitaciones
- No ejecuta pagos reales a empleados ni instituciones.
- No emite CFDI de nomina reales.
- No conecta a IMSS/INFONAVIT.
