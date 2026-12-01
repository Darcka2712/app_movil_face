# ACCOUNTING_SECURITY_POLICY.md

Política de seguridad del ecosistema de agentes de desarrollo contable.

## Principio
Los agentes son de desarrollo (soporte a ingeniería). Nunca operan datos ni sistemas productivos.

## Permisos mínimos por categoría
- Investigación: lectura de proyecto y fuentes oficiales (SAT, DOF, Diputados).
- Lectura: archivos de código, esquemas, DTOs, migraciones, bitácoras.
- Análisis: requerimientos, reglas contables/fiscales, código contable.
- Escritura de archivos: solo archivos de diseño, documentación, DTOs propuestos, pruebas.
- Ejecución de pruebas: pruebas unitarias/integración existentes.
- Modificación de código: restringida; requiere revisión y no tocar config global.
- Delegación: solo accounting-coordinator, a subagentes reales.

## Acciones PROHIBIDAS a todos los agentes
- Ejecutar pagos o transferencias.
- Enviar declaraciones al SAT.
- Emitir CFDI reales.
- Modificar bases de datos productivas.
- Eliminar datos empresariales.
- Acceder a secretos sin necesidad.
- Modificar configuración global de OpenCode.
- Modificar MCP existentes.
- Cambiar versión de OpenCode.

## Datos sensibles
- Las variables de entorno se leen vía `envs.VAR`, nunca `process.env.VAR`.
- JWT key vía `Buffer.from(key, 'utf8')`, nunca hex.
- Auth con `jose`, nunca `jsonwebtoken`.
- Acceso SISTEMA/MASTER auditado en `fn_tiene_permiso` (migs 099/103).

## Incidente
Si una operación requiere credenciales, permisos especiales, conexión externa o autorización adicional: detener solo esa operación y documentar lo pendiente. No detener todo el trabajo.
