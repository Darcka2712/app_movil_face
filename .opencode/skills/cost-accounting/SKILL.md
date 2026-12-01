---
name: cost-accounting
description: >
  Contabilidad de costos para desarrollo de software. Costos directos e indirectos,
  fijos y variables, centros de costos, costeo por procesos y por ordenes,
  estandar y real, mermas, rendimientos, inventarios, costos agrícolas, empaque
  e industriales.
---

# Skill: cost-accounting

## Propósito
Guiar el diseno de modulos y reglas de contabilidad de costos para FACE Nexus, enfocado a entornos agrícolas e industriales.

## Conocimientos cubiertos
- Costos directos: atribuibles directamente a un producto o centro de costo.
- Costos indirectos: no atribuibles directamente, requieren reparto.
- Costos fijos: no varían con el volumen (renta, salarios fijos, depreciacion).
- Costos variables: varían con el volumen (materia prima, jornal, energia).
- Costos de producción: suma de costos directos e indirectos de producir.
- Centros de costos: unidades organizativas que acumulan costos.
- Costeo por procesos: para produccion continua/homogenea.
- Costeo por ordenes: para produccion por pedido/lote.
- Costeo estándar: costos predeterminados vs reales, variaciones.
- Costeo real: costos reales incurridos.
- Mermas: perdas de material en produccion, tratamiento contable.
- Rendimientos: output esperado vs input de materia prima.
- Inventarios: materias primas, en proceso, productos terminados.
- Costos agrícolas: siembra, cosecha, fincas, ciclos productivos.
- Costos de empaque: materiales y mano de obra de empaque.
- Costos industriales: transformacion, plantas, maquinaria.

## Integracion con FACE Nexus
- Backend: Node.js ESM + Express + Sequelize 6 + PostgreSQL 17.
- Multiempresa y multitenant: costos aislados por empresa.
- Soft delete: `activo = false`.
- Reglas de negocio en servicio, validacion de entrada con Zod.
- Transacciones para cierre de centros de costo y asignaciones.

## Limitaciones
- No ejecuta compras ni pagos a proveedores.
- No ajusta inventarios fisicos reales.
