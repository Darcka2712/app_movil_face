# Plan: Bonos Aplicados — nombres, edición y estados

## Objetivo
Que la tabla de bonos aplicados muestre nombres (no solo IDs), que en edición se vea el nombre del empleado como texto (no select), y que el administrador pueda cambiar estados (aprobar / pagar / cancelar / rechazar).

---

## Estado actual (verificado)

### Frontend — ya implementado y compilando (tsc -b: 0 errores)

| Archivo | Cambio |
|---------|--------|
| `frontend-v2/src/modules/bonos-aplicados/pages/BonosAplicadosListPage.tsx` | Tabla muestra nombre de empleado y regla vía Map lookup. Badge de estado con color. Botones "Aprobar todos / Pagar todos / Cancelar todos" (llaman `PUT /bonos-aplicados/estado`). Banner si no hay empresa seleccionada. |
| `frontend-v2/src/modules/bonos-aplicados/pages/BonosAplicadosEditPage.tsx` | Empleado se muestra como texto readonly (no select). Solo se editan monto y regla. Tarjeta de información con todos los campos (período, fecha, detalle, estado). |
| `frontend-v2/src/modules/bonos-aplicados/hooks/useBonosAplicados.ts` | `useReglasSelect` usa `GET /bonos-reglas?activo=1` (evita el conflicto de ruta `/:id` vs `/activos` en Express). |

### Backend — ya existe, sin cambios requeridos

| Endpoint | Uso |
|----------|-----|
| `GET /bonos-aplicados` | Listado con paginación (devuelve `id_empleado`, `id_regla`, `estado`, etc.) |
| `GET /bonos-aplicados/:id` | Detalle de un bono |
| `PUT /bonos-aplicados/:id` | Actualizar monto y regla |
| `PUT /bonos-aplicados/estado` | Cambiar estado de múltiples bonos (`{ ids, nuevoEstado }`) |
| `GET /empleados/empresa/:id/select` | Lista de empleados de una empresa (requiere empresa seleccionada) |

---

## Qué falta — Backend (pendiente de implementar)

### Tarea 1: Endpoint `GET /empleados/select` sin filtro de empresa

**Por qué**: Usuarios master/sistema sin empresa seleccionada en el tenant store no pueden ver nombres de empleados. `useEmpleadosSelectAll()` llama a `/empleados/select` que no existe (solo existe `/empleados/empresa/:id/select`).

**Archivo**: `mezclas/src/modules/empleados/routes/empleados.routes.js`

**Endpoint a agregar**:
```js
router.get('/select', authenticate, loadTenantContext, asyncHandler(async (req, res) => {
  // Devuelve todos los empleados activos (sin filtro de empresa)
  // Solo para usuarios con rol SISTEMA / MASTER / supervisión global
  const result = await service.getAllForSelect(_logContext);
  return res.sendSuccess(res, result, 'Empleados para select obtenidos');
}));
```

**Validación**: Verificar que el usuario tenga permiso para ver empleados de todas las empresas (rol SISTEMA o MASTER).

### Tarea 2: Verificar orden de rutas en `bonos_reglas.routes.js`

**Por qué**: El endpoint `/bonos-reglas/activos` era capturado por `/:id` antes de llegar a su handler. Ya se mitigó en frontend usando `GET /bonos-reglas?activo=1`, pero el problema de orden de rutas persiste en el backend.

**Archivo**: `mezclas/src/modules/bonos_reglas/routes/bonos_reglas.routes.js`

**Acción**: Mover `router.get('/activos', ...)` ANTES de `router.get('/:id', ...)`.

---

## Qué falta — Frontend (pendiente de implementar)

### Tarea 3: Botones de cambio de estado por fila individual

**Por qué**: Actualmente los botones de estado (aprobar/pagar/cancelar) actúan sobre TODOS los bonos visibles. Se necesita actuar sobre un bono individual.

**Archivo**: `frontend-v2/src/modules/bonos-aplicados/pages/BonosAplicadosListPage.tsx`

**Cambio**: Agregar columna de acciones de estado en la tabla (o en rowActions) con botones por fila:
- "Aprobar" → `PUT /bonos-aplicados/estado` con `{ ids: [row.id_bono], nuevoEstado: 'APROBADO' }`
- "Pagar" → `{ ids: [row.id_bono], nuevoEstado: 'PAGADO' }`
- "Cancelar" → `{ ids: [row.id_bono], nuevoEstado: 'CANCELADO' }`

Mostrar solo los botones aplicables según el estado actual (ej: no mostrar "Pagar" si ya está PAGADO).

### Tarea 4: Filtro por estado en el listado

**Por qué**: El administrador quiere ver bonos por estado (pendientes, aprobados, etc.).

**Archivo**: `frontend-v2/src/modules/bonos-aplicados/constants/bonoAplicadoConstants.ts`

**Cambio**: Agregar filtro `estado` tipo select con opciones: PENDIENTE, APROBADO, PAGADO, CANCELADO.

---

## Plan de ejecución

| Fase | Tarea | Archivo(s) | Estado |
|------|-------|------------|--------|
| 1 | Frontend: nombres, edición, estados por lote | `BonosAplicadosListPage.tsx`, `BonosAplicadosEditPage.tsx`, `useBonosAplicados.ts` | ✅ Hecho |
| 2 | Backend: endpoint `GET /empleados/select` | `mezclas/src/modules/empleados/routes/empleados.routes.js` | Pendiente |
| 3 | Backend: orden de rutas `/activos` antes que `/:id` | `mezclas/src/modules/bonos_reglas/routes/bonos_reglas.routes.js` | Pendiente |
| 4 | Frontend: botones de estado por fila individual | `BonosAplicadosListPage.tsx` | Pendiente |
| 5 | Frontend: filtro por estado | `bonoAplicadoConstants.ts` | Pendiente |
| 6 | Pruebas: `tsc -b` + verificar en browser | Todo | Pendiente |

---

## Riesgos conocidos

1. **Sin empresa seleccionada**: Usuarios master/sistema ven IDs de empleados en lugar de nombres hasta que el backend implemente `GET /empleados/select`.
2. **Orden de rutas Express**: `/bonos-reglas/activos` conflictúa con `/bonos-reglas/:id`. Mitigado en frontend, pero ideal corregir en backend.
3. **Estado null en BD**: La columna `estado` es `allowNull: true`. El frontend muestra `—` cuando es null.

---

## Criterios de aceptación

- [ ] Tabla muestra nombre de empleado (no solo ID) cuando hay empresa seleccionada
- [ ] Tabla muestra nombre de regla (no solo ID)
- [ ] Badge de estado con color correcto (PAGADO/APROBADO/CANCELADO/PENDIENTE)
- [ ] Página de edición: empleado como texto readonly, solo editable monto y regla
- [ ] Botones "Aprobar / Pagar / Cancelar" por fila individual funcionan
- [ ] `tsc -b` pasa con 0 errores
- [ ] No hay errores 400 en red al cargar el listado
