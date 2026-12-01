# ACCOUNTING_AI_ECOSYSTEM.md

Ecosistema de agentes de desarrollo contable para FACE Nexus (OpenCode).

## Alcance
- Agentes de desarrollo de OpenCode exclusivamente.
- NO agentes funcionales dentro de FACE Nexus.
- NO conexión a bases de datos productivas.
- NO servicios de IA dentro del SaaS.
- NO APIs de agentes funcionales.
- NO automatizaciones contables operativas.

## Componentes instalados (nivel proyecto)
- 9 skills: `.opencode/skills/{nombre}/SKILL.md`
- 9 agentes: `.opencode/agents/{nombre}.md`
- 1 coordinador: `accounting-coordinator` (usa todas las skills)
- Documentación: esta carpeta raíz

## Configuración conservada
- Config global (`C:\Users\admin\.config\opencode`): sin modificaciones.
- Agentes existentes del proyecto: sin eliminar ni duplicar.
- MCP existentes: sin modificar.
- Versión de OpenCode: v2.0.29 (sin cambios).

## Stack y convenciones de FACE Nexus respetadas
- Node.js ESM + Express + PostgreSQL 17 + Sequelize 6.
- Validación: Zod 4.4.3. Auth: jose. Transacciones: DbHelper.withTransaction().
- Soft delete: `activo = false`. Response: `{success, data}`.
- Patrón módulo: service → repository → BD. DI por constructor/factory.

## Uso
Invocar al agente necesario por nombre, o al coordinador para revisión integral que delegue a especialistas reales.
