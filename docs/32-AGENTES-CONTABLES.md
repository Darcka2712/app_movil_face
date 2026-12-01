# ACCOUNTING_AGENTS.md

Agentes de desarrollo del ecosistema contable de FACE Nexus (OpenCode, nivel proyecto: .opencode/agents/).

## Agentes instalados (9 + 1 coordinador)

| # | Agente | Rol | Skills asociadas |
|---|---|---|---|
| 1 | accountant | Especialista contable general | accounting-fundamentals, accounting-system-design |
| 2 | tax-specialist | Especialista fiscal mexicano | mexican-tax-accounting, accounting-fundamentals |
| 3 | payroll-specialist | Especialista nómina mexicana | payroll-accounting, mexican-tax-accounting, accounting-fundamentals |
| 4 | cost-analyst | Analista de costos | cost-accounting, accounting-fundamentals, financial-analysis |
| 5 | financial-analyst | Analista financiero | financial-analysis, accounting-fundamentals, cost-accounting |
| 6 | accounting-auditor | Auditor contable y técnico | accounting-audit, accounting-fundamentals, bank-reconciliation |
| 7 | reconciliation-specialist | Especialista conciliaciones | bank-reconciliation, accounting-fundamentals, accounting-audit |
| 8 | accounting-architect | Arquitecto software contable | accounting-system-design, accounting-fundamentals, accounting-automation, accounting-audit |
| 9 | accounting-coordinator | Coordinador de especialistas | Todas las 9 skills contables |

## Matriz de delegación
| Solicitud | Agentes delegados |
|---|---|
| Diseño de pólizas | accountant, accounting-architect |
| Reglas fiscales | tax-specialist, accountant |
| Desarrollo de nómina | payroll-specialist, tax-specialist, accountant |
| Costos de producción | cost-analyst, financial-analyst |
| Estados financieros | accountant, financial-analyst |
| Conciliación bancaria | reconciliation-specialist, accounting-auditor |
| Auditoría contable | accounting-auditor, accountant |
| Diseño del módulo contable | accounting-architect, accountant, accounting-auditor |
| Revisión integral | accounting-coordinator + especialistas necesarios |

## Reglas de delegación
- Selectiva: no convocar a todos los agentes para cada solicitud.
- El coordinador invoca subagentes reales de OpenCode (no simula).
- Cada agente tiene herramientas y restricciones definidas en su archivo .md.

## Restricciones comunes a todos los agentes
- No ejecutar operaciones financieras reales.
- No conectar a BD productiva.
- No emitir CFDI ni enviar declaraciones.
- No modificar configuración global de OpenCode ni agentes existentes.
- No duplicar skills ni agentes.
