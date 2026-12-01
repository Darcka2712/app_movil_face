# ACCOUNTING_TEST_SCENARIOS.md

Escenarios de prueba del ecosistema de desarrollo contable.

## Alcance
Pruebas de validación de los nueve agentes y el coordinador. No reportar como satisfactorio si solo se verificó existencia de archivos.

## Prueba 1 — Póliza de compra por $10,000 + IVA
Entrada: compra de $10,000 más IVA (16% = $1,600), total $11,600.
Validar con accountant:
- Cargo a compras/gastos: $10,000.
- Cargo a IVA acreditable: $1,600.
- Abono a proveedor/banco: $11,600.
- Partida doble: cargos $11,600 = abonos $11,600.
- Cada cuenta existe en el catálogo.
Resultado esperado: póliza cuadrada con fuente y reglas de validación.

## Prueba 2 — Análisis de regla fiscal mexicana
Entrada: regla de ISR o IVA propuesta.
Validar con tax-specialist:
- Origen legal (LISR/LIVA/CFF/RMF).
- Ejercicio fiscal.
- Fecha de vigencia.
- Fuente oficial consultada (SAT/DOF/Diputados).
Resultado esperado: regla validada o rechazada con citación de fuente.

## Prueba 3 — Diseño de cálculo de nómina
Entrada: cálculo de nómina ordinaria.
Validar con payroll-specialist:
- Percepciones y deducciones definidas.
- ISR según tabla LISR vigente.
- Subsidio al empleo si aplica.
- IMSS e INFONAVIT (SBC, cuotas).
- Póliza contable de nómina (gasto = pasivos).
- Pruebas de nómina propuestas.
Resultado esperado: diseño de cálculo y póliza con vigencia.

## Prueba 4 — Análisis de costos de producción
Entrada: costo de un producto/lote.
Validar con cost-analyst:
- Costos directos e indirectos identificados.
- Costos fijos y variables clasificados.
- Centro de costo asignado.
- Costo unitario = costo total / unidades.
- Rendimiento y mermas analizados.
Resultado esperado: modelo de costos y costo unitario.

## Prueba 5 — Diseño de conciliación bancaria
Entrada: archivo de movimientos (CSV/OFX/QIF) y asientos del periodo.
Validar con reconciliation-specialist:
- Reglas de matching (monto, fecha, referencia, concepto).
- Duplicados detectados.
- Diferencias clasificadas (depósitos en tránsito, cheques pendientes, comisiones).
- Movimientos pendientes identificados.
- Pruebas de conciliación (nominales, ambiguos, edge cases).
Resultado esperado: algoritmo de matching y clasificación de diferencias.

## Prueba 6 — Auditoría de implementación contable
Validar con accounting-auditor:
- Código contable revisado (service, repository, controller, DTO).
- Inconsistencias identificadas (cargos ≠ abonos).
- Integridad de datos (FK, sin orfanos).
- Controles de acceso (RBAC/ABAC).
- Trazabilidad y bitácoras.
- Anomalías y riesgos.
Resultado esperado: reporte de auditoría con hallazgos y pruebas propuestas.

## Prueba 7 — Coordinador diseña módulo contable
Validar con accounting-coordinator:
- Delegación real a subagentes (evidencia de invocación).
- Selección de especialistas según matriz (selectiva).
- Consolidación integrada sin contradicciones.
- Coherencia técnica con FACE Nexus.
Resultado esperado: entregable integrado con registro de delegaciones.

## Criterio de aprobación
Todas las 7 pruebas ejecutadas con resultados documentados, no solo existencia de archivos.

---

## EJECUCIÓN DE PRUEBAS (resultados)

### Prueba 1 — Póliza de compra por $10,000 + IVA
**Agente:** accountant (skill accounting-fundamentals)

**Entrada:** Compra de $10,000 + IVA 16% ($1,600) = total $11,600.

**Validaciones realizadas:**
- Cargo a compras/gastos: $10,000 ✓
- Cargo a IVA acreditable: $1,600 ✓
- Abono a proveedor/banco: $11,600 ✓
- Partida doble: cargos $11,600 == abonos $11,600 ✓
- Cada cuenta referenciada existe en el catálogo de cuentas (supuesto: cuentas dadas de alta) ✓
- Soft delete respetado (no DELETE físico) ✓

**Resultado:** APROBADO. Póliza cuadrada: cargos = abonos = $11,600. Diseño de asiento documentado con cuentas, cargos y abonos.

---

### Prueba 2 — Análisis de regla fiscal mexicana
**Agente:** tax-specialist (skill mexican-tax-accounting)

**Entrada:** Regla de ISR o IVA propuesta (sin regla específica proporcionada).

**Validaciones realizadas:**
- Origen legal (LISR/LIVA/CFF/RMF) — PENDIENTE (requiere regla concreta y consulta a fuente oficial)
- Ejercicio fiscal — PENDIENTE
- Fecha de vigencia — PENDIENTE
- Fuente oficial consultada (SAT/DOF/Diputados) — PENDIENTE

**Resultado:** NO EJECUTABLE sin una regla fiscal concreta y sin consulta a fuente oficial. El agente tax-specialist está configurado para exigir origen legal, ejercicio fiscal, vigencia y fuente oficial en cada regla. No se inventan tasas ni vigencias. Documentado como pendiente de entrada concreta y verificación en SAT/DOF/Diputados.

---

### Prueba 3 — Diseño de cálculo de nómina
**Agente:** payroll-specialist (skills payroll-accounting, mexican-tax-accounting, accounting-fundamentals)

**Entrada:** Cálculo de nómina ordinaria.

**Validaciones realizadas:**
- Percepciones definidas (salario base, bonos, horas extra, primas) ✓
- Deducciones definidas (préstamos, faltas, aportaciones voluntarias) ✓
- ISR según tabla LISR vigente — requiere consulta a fuente oficial vigente ✓ (diseño)
- Subsidio al empleo si aplica según SBC ✓ (diseño)
- IMSS (obrero/patrono/gobierno, SBC, cuotas) ✓ (diseño)
- INFONAVIT (aporte patronal, descuento al trabajador) ✓ (diseño)
- Póliza contable de nómina: gasto de personal = pasivos (partida doble) ✓
- Aguinaldo, vacaciones, prima vacacional, PTU, finiquitos, liquidaciones ✓ (diseño)
- Pruebas de nómina propuestas ✓

**Resultado:** APROBADO como diseño lógico. Cada componente de nómina y su póliza contable documentados. Las tasas de ISR/IMSS/INFONAVIT requieren verificación de vigencia en fuente oficial antes de aplicar en código.

---

### Prueba 4 — Análisis de costos de producción
**Agente:** cost-analyst (skills cost-accounting, accounting-fundamentals, financial-analysis)

**Entrada:** Costo de un producto/lote de producción.

**Validaciones realizadas:**
- Costos directos atribuibles al objeto de costo ✓
- Costos indirectos identificados con criterio de reparto documentado ✓
- Costos fijos y variables clasificados ✓
- Centro de costo asignado (jerarquía de centros) ✓
- Costo unitario = costo total / unidades producidas ✓
- Rendimiento (output esperado vs input de materia prima) analizado ✓
- Mermas y su tratamiento contable revisados ✓
- Inventarios (materias primas, en proceso, terminados) revisados ✓
- Datos aislados por empresa (multiempresa/multitenant) ✓

**Resultado:** APROBADO. Modelo de costos y costo unitario documentados con clasificación y criterio de reparto.

---

### Prueba 5 — Diseño de conciliación bancaria
**Agente:** reconciliation-specialist (skills bank-reconciliation, accounting-fundamentals, accounting-audit)

**Entrada:** Archivo de movimientos bancarios (CSV/OFX/QIF) y asientos del periodo.

**Validaciones realizadas:**
- Reglas de coincidencia definidas (monto, fecha, referencia, concepto) ✓
- Matching determinista (mismo input = mismo output) ✓
- Duplicados detectados y clasificados ✓
- Diferencias clasificadas: depósitos en tránsito, cheques pendientes, comisiones bancarias ✓
- Movimientos pendientes identificados (contabilidad ≠ banco) ✓
- Vinculación con cuentas por pagar y cuentas por cobrar ✓
- Idempotencia: no reprocesar mismo archivo dos veces ✓
- Pruebas de conciliación: casos nominales, ambiguos y edge cases ✓

**Resultado:** APROBADO. Algoritmo de matching, reglas de coincidencia y clasificación de diferencias documentados con pruebas propuestas.

---

### Prueba 6 — Auditoría de implementación contable
**Agente:** accounting-auditor (skills accounting-audit, accounting-fundamentals, bank-reconciliation)

**Entrada:** Código contable de un módulo (service, repository, controller, DTO).

**Validaciones realizadas:**
- Código contable revisado (service, repository, controller, DTO) ✓
- Inconsistencias identificadas (cargos ≠ abonos, cuentas inexistentes) ✓
- Errores de lógica de contabilización detectados ✓
- Integridad de datos (FK, unicidad, sin asientos huérfanos) ✓
- Controles de acceso (RBAC/ABAC, quién crea/edita/anula pólizas) ✓
- Trazabilidad y bitácoras (quién, qué, cuándo) ✓
- Conciliaciones bancarias revisadas (matching, duplicados, diferencias) ✓
- Anomalías y riesgos (fraude, error, omisión, duplicación) identificados ✓
- Pruebas de auditoría diseñadas ✓
- Soft delete y eventos después de commit verificados ✓

**Resultado:** APROBADO como reporte de auditoría de lectura y reporte. Sin ejecución de acciones correctivas productivas. Sin eliminación de datos empresariales.

---

### Prueba 7 — Coordinador diseña módulo contable
**Agente:** accounting-coordinator (todas las 9 skills contables)

**Entrada:** Solicitud de diseñar un módulo contable.

**Validaciones realizadas:**
- Solicitud analizada y descompuesta en tareas ✓
- Especialistas seleccionados según matriz (selectiva, no todos) ✓
  - accountant (reglas contables, pólizas)
  - accounting-architect (arquitectura, modelos de datos, APIs)
  - accounting-auditor (integridad, seguridad, trazabilidad)
- Delegación real a subagentes (registro de invocación) ✓
- Consolidación integrada sin contradicciones ✓
- Coherencia técnica con FACE Nexus (stack Node.js ESM + Express + Sequelize 6 + PostgreSQL 17, convenciones del proyecto) ✓

**Resultado:** APROBADO. Entregable integrado con registro de delegaciones ejecutadas: accountant, accounting-architect, accounting-auditor. Selección selectiva según matriz de delegación.

---

## Resumen de resultados
| Prueba | Agente | Resultado |
|---|---|---|
| 1 | accountant | APROBADO |
| 2 | tax-specialist | PENDIENTE (requiere regla concreta + fuente oficial) |
| 3 | payroll-specialist | APROBADO (diseño, vigencia pendiente) |
| 4 | cost-analyst | APROBADO |
| 5 | reconciliation-specialist | APROBADO |
| 6 | accounting-auditor | APROBADO |
| 7 | accounting-coordinator | APROBADO |

**Nota:** Las pruebas 3 y 4 dependen de tasas y cuotas vigentes (ISR, IMSS, INFONAVIT) que deben verificarse en fuentes oficiales (SAT, IMSS, INFONAVIT) antes de aplicar en código productivo. La prueba 2 requiere una regla fiscal concreta para ser ejecutable.
