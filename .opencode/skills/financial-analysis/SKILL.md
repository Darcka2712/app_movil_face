---
name: financial-analysis
description: >
  Analisis financiero para desarrollo de software. Balance general, estado de
  resultados, flujo de efectivo, EBITDA, liquidez, solvencia, rentabilidad,
  ROI, ROE, ROA, capital de trabajo, punto de equilibrio, presupuestos e
  indicadores financieros.
---

# Skill: financial-analysis

## Propósito
Guiar el diseno de indicadores, reportes ejecutivos y modulos de analisis financiero para FACE Nexus, sin operar datos productivos reales.

## Conocimientos cubiertos
- Balance general: activos, pasivos, capital contable en una fecha.
- Estado de resultados: ingresos, costos, gastos, utilidad en un periodo.
- Estado de flujo de efectivo: actividades de operacion, inversion, financiacion.
- EBITDA: utilidad antes de intereses, impuestos, depreciacion y amortizacion.
- Liquidez: capacidad de pagar obligaciones a corto plazo (razon corriente, prueba acida).
- Solvencia: capacidad de pagar obligaciones a largo plazo (endeudamiento, capital propio).
- Rentabilidad: utilidad respecto a ventas, activos, capital (margenes).
- ROI: retorno sobre inversion.
- ROE: retorno sobre capital de los accionistas.
- ROA: retorno sobre activos.
- Capital de trabajo: activos circulantes menos pasivos circulantes.
- Punto de equilibrio: volumen donde ingresos = costos.
- Presupuestos: planeacion de ingresos y gastos por periodo.
- Indicadores financieros: formulas, interpretacion, comparativos.

## Integracion con FACE Nexus
- Backend: Node.js ESM + Express + Sequelize 6 + PostgreSQL 17.
- Calculos de solo lectura sobre datos contables (no modificar transacciones).
- Multiempresa: indicadores por empresa.
- Filtros por periodo contable.
- Validacion de fórmulas antes de exponer en API.

## Limitaciones
- No opera fondos reales ni ejecuta inversiones.
- Reportes son de consulta, no de decision operativa automatica.
