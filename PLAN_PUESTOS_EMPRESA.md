# Plan: search de puestos respete filters.id_empresa (multi-empresa) — COMPLETADO

## Objetivo
Que `GET /api/puestos/search` (y `GET /api/puestos`) filtre por `id_empresa` cuando el frontend lo envíe, validando que el usuario tenga acceso a esa empresa (scope).

## Cambios realizados
1. `mezclas/src/modules/puestos/repositories/PuestoRepository.js` — `findWithPaginationScoped` ahora aplica `id_empresa` al `where` de `puestos` (columna real, mig 308), no solo al join de categoría.
2. `mezclas/src/modules/puestos/services/PuestoService.js` — `search` valida que `filters.id_empresa` esté dentro del scope del usuario (ForbiddenError si no); MASTER puede filtrar por cualquier empresa; pasa `filters` completo al repo.
3. `mezclas/src/schema/puestos.js` — agregada columna `id_empresa` al modelo (estaba desactualizada vs mig 308) + índice.
4. `mezclas/src/modules/puestos/test/PuestoService.test.js` — 5 tests nuevos de search con empresa.

## Pruebas
- PuestoService.test.js: 34 tests, todos verdes.
- PuestoRepository.test.js: 28 tests, todos verdes.
- Total puestos: 86/86 verdes.
- `node --check` OK en los 4 archivos JS modificados.

## Criterios de aceptación cumplidos
- Corporativo con empresas [1,2] que filtra `id_empresa=2` → repo recibe `{..., id_empresa: 2}`.
- Corporativo que filtra `id_empresa=99` (fuera de scope) → ForbiddenError, no llama al repo.
- MASTER puede filtrar por cualquier `id_empresa`.
- Sin filtro → comportamiento anterior (scope del actor).

## Riesgo residual
Ninguno identificado. Backend y frontend ahora consistentes: frontend envía `id_empresa` en filtros (categorías y puestos) y selector de empresa al crear (categorías; puestos heredan de categoría).
