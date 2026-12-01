# ACCOUNTING_SKILLS_INVENTORY.md

Inventario de las 9 skills del ecosistema de desarrollo contable.

## Skills instaladas (nivel proyecto: .opencode/skills/)

| # | Skill | Clasificación | Dominio | Origen |
|---|---|---|---|---|
| 1 | accounting-fundamentals | DESARROLLADA | Contabilidad general | Spec del prompt |
| 2 | mexican-tax-accounting | DESARROLLADA | Fiscalidad mexicana | Spec + fuentes normativas mexicanas |
| 3 | payroll-accounting | DESARROLLADA | Nómina mexicana | Spec del prompt |
| 4 | cost-accounting | DESARROLLADA | Contabilidad de costos | Spec del prompt |
| 5 | financial-analysis | DESARROLLADA | Análisis financiero | Spec del prompt |
| 6 | bank-reconciliation | DESARROLLADA | Conciliaciones bancarias | Spec del prompt |
| 7 | accounting-audit | DESARROLLADA | Auditoría contable | Spec del prompt |
| 8 | accounting-automation | DESARROLLADA | Automatización contable (desarrollo) | Spec del prompt |
| 9 | accounting-system-design | DESARROLLADA | Arquitectura ERP contable | Spec + convenciones FACE Nexus |

## Repositorios de skills contables — estado de investigación (contenido inspeccionado)

### A. Repositorios pendientes de identificación de URL (NO instalados, NO inspeccionados)

| Referencia | Estado | Acción requerida |
|---|---|---|
| OpenAccountants — referencias de fiscalidad | URL pendiente | Identificar repositorio exacto y verificar contenido |
| Tidyflow Accounting Firm Skills — procesos de despachos contables | URL pendiente | Localizar repositorio y evaluar reutilización |

### B. Repositorios identificados con URL — CONTENIDO INSPECCIONADO (NO instalados)

Tener el nombre/dominio NO demuestra que el contenido se haya revisado. Cada repo fue consultado y su README/estructura leída antes de clasificar.

| Repositorio | URL | Licencia | Contenido inspeccionado | Clasificación | Motivo |
|---|---|---|---|---|---|
| Open Accountant Skills | https://github.com/openaccountant/skills | MIT | 44 skills finanzas EE. UU.: P&L, budgeting, tax prep (IRS Schedule C), debt payoff, import-transactions (CSV/OFX/QIF), bank-sync, sales-tax-nexus (EE. UU.) | ADAPTAR (solo estructura SKILL.md) | Reglas fiscales de EE. UU., no mexicanas. No instalar como skill de reglas fiscales. Útil solo como referencia de formato. |
| Receiptor AI Bookkeeping Skills | https://github.com/Receiptor-AI/bookkeeping-skills | MIT | bookkeeping-setup, receipt-processing, expense-categorization, bank-reconciliation, monthly-close, tax-prep. Jurisdicción baseline = Estados Unidos (us.md). Schedule C, 1099, estimated taxes. | ADAPTAR (solo estructura bank-reconciliation / receipt-processing) | Reglas de EE. UU., no mexicanas. No instalar como skill de reglas fiscales mexicanas. |
| ERP·AI Skills | https://github.com/erphq/skills | MIT | 251 SKILL.md. departments: finance-accounting (GL, AP, AR, fixed assets, budgeting, close, consolidation, tax), human-resources (payroll). Frontmatter: name, description, version, metadata.author/domain/type/scope. | ADAPTAR (estructura finance-accounting / human-resources payroll) | Contenido ERP general, no específico México. No instalar como reglas fiscales mexicanas. |

### C. Fuente de reglas fiscales mexicanas identificada (referencia, NO skill instalable)

| Fuente | URL | Contenido | Estado |
|---|---|---|---|
| OpenAccountants (repo real: openaccountants/openaccountants) | https://github.com/openaccountants/openaccountants | Carpeta `skills/mexico/` con reglas fiscales mexicanas. Calidad tier 2 (sin sign-off de contador). Cada skill cita fuente primaria. | Referencia solo para mexican-tax-accounting. No es skill OpenCode instalable directamente (carece de secciones del spec de agente). Licencia por verificar. |

### D. Documentación oficial de OpenCode (versión instalada: v2.0.29)

| Documento | URL |
|---|---|
| Agentes | https://opencode.ai/docs/agents/ |
| Skills | https://opencode.ai/docs/skills/ |
| Herramientas | https://opencode.ai/docs/tools/ |
| Configuración | https://opencode.ai/docs/config/ |
| Repositorio oficial | https://github.com/anomalyco/opencode |

### E. Tidyflow — RECHAZADO (no es repo de skills)

Tidyflow (tidyflow.com) es producto comercial SaaS de práctica de gestión para despachos contables, no un repositorio de skills OpenCode. No se instala.

## Criterio de clasificación aplicado
- REUTILIZAR: skill existente que cubre la necesidad sin cambios.
- ADAPTAR: skill existente con ajustes a FACE Nexus.
- DESARROLLADA: skill nueva escrita desde el spec y contexto de FACE Nexus.
- RECHAZADA: skill que no aplica o introduce riesgo.

Todas las 9 skills del ecosistema están DESARROLLADAS desde el spec. Ninguna skill externa se instaló. Las skills externas se clasificaron como ADAPTAR solo para referencia de estructura; ninguna se instaló porque su contenido fiscal es de EE. UU. o ERP general, no reglas fiscales mexicanas vigentes.

## Limitaciones
- Las skills son de conocimiento para desarrollo; no ejecutan operaciones financieras.
- No se instaló contenido de repositorios externos.
- Ninguna skill externa declarada como validada para reglas fiscales mexicanas hasta revisar su contenido contra fuentes oficiales (SAT/DOF/Diputados/IMSS/INFONAVIT).
