# Empleado Create Wizard — Plan de Implementación

> **Goal:** Convertir `EmpleadoCreatePage` de un formulario único gigante en un wizard multi-paso: Datos Básicos → Contacto → Datos de Emergencia → (condicional) Datos Fiscales → (condicional) Datos Bancarios → Contrato. Los pasos fiscal y banco solo se muestran cuando la empresa tiene módulos de nómina/fiscales activos. Validación por paso antes de avanzar.

**Architecture:** `react-hook-form` + `zodResolver` con un resolver dinámico que reconstruye el schema zod desde `empleadoFormConfig` evaluando `visible` contra los valores actuales (mismo comportamiento que `FormBuilder`). Una sola instancia de formulario posee todos los campos; solo se renderizan los del paso actual vía `DynamicFields`. `trigger(camposDelPaso)` valida solo el paso actual antes de "Siguiente". El submit final envía payload plano a `/empleados/multi-table` (contrato backend sin cambios).

**Tech Stack:** React 19, TypeScript, Tailwind CSS 4, react-hook-form, zod, @hookform/resolvers, Zustand (`useAuthStore.moduleRegistry`).

**Spec:** Solicitud del usuario — alta de empleado en serie de pasos, validando solo los campos requeridos según los módulos asignados a la empresa.

---

## Global Constraints

- No `src/models/`, no `BaseValidator`, no `jsonwebtoken`, no prefijo `mezclas/` en código nuevo.
- Frontend path: `frontend-v2/src/modules/empleados/pages/EmpleadoCreatePage.tsx`
- Backend contract sin cambios: `POST /empleados/multi-table` acepta payload plano.
- `empleadoFormConfig` sigue siendo la única fuente de definiciones de campos; el agrupamiento por paso es preocupación de la página.
- Soft delete, `jose`, Zod, `envs`, `CustomError` aplican al backend (no hay cambios de backend necesarios).

## Review Focus

1. Los predicados `visible` condicionales (`id_area` / `id_area_produccion` dependen de `id_categoria`) deben re-evaluarse al cambiar categoría — el resolver reconstruye el schema en cada validación usando los valores actuales.
2. `trigger(camposDelPaso)` no debe requerir campos ocultos de otros pasos.
3. Strings vacíos se eliminan del payload antes del submit (comportamiento existente en `handleSubmit`).
4. `tieneNomina` se deriva de `useAuthStore().moduleRegistry` claves — si no hay módulos nómina registrados, fiscal/banco se ocultan.

---

### Task 1: Reescribir `EmpleadoCreatePage` como wizard multi-paso

**Files:**
- Modify: `frontend-v2/src/modules/empleados/pages/EmpleadoCreatePage.tsx`

**Interfaces:**
- Consumes: `useCreateEmpleado`, `useSelectCategorias`, `useSelectPuestos`, `useAreas`, `useRanchos`, `useCatalogoSelectOptions`, `empleadoFormConfig`, `DynamicFields`, `buildValidationSchema`, `zodResolver`, `useForm`, `useWatch`, `useAuthStore`
- Produces: `EmpleadoCreatePage` con wizard de pasos, validación por paso, pasos fiscal/banco condicionales

**Steps:**

- [ ] **Step 1: Implementar wizard page**

```tsx
// Crear EmpleadoCreatePage.tsx con:
// - useAuthStore().moduleRegistry -> tieneNomina (nomina/prenomina/datos_fiscales/datos_fiscales_empleado/empleado_banco)
// - allSteps: 6 pasos con key/label/icon/fields/cond
// - steps = allSteps.filter(s => s.cond ?? true)
// - useForm con resolver custom que construye FieldRule[] desde config.fields evaluando visible(watchedValues)
// - currentFields = config.fields filtrados por currentStep.fields + visible
// - goNext: trigger(currentFields.map(f.name)) -> si valida, stepIndex++
// - handleSubmit: strip empties -> createMutation.mutate(payload) -> navigate('/empleados')
// - Render: stepper (círculos numerados + línea de progreso), card con DynamicFields(currentFields), botones Anterior/Siguiente/Crear
```

- [ ] **Step 2: Verificar TypeScript**

```bash
cd frontend-v2 && npx tsc --noEmit
```
Esperado: 0 errores.

- [ ] **Step 3: Commit**

```bash
git add frontend-v2/src/modules/empleados/pages/EmpleadoCreatePage.tsx
git commit -m "feat(empleados): crear alta multi-paso con campos condicionales por modulos"
```

---

### Task 2: Verificación E2E del flujo de alta

**Files:** Ninguno (verificación manual)

**Interfaces:**
- Consumes: backend en `http://localhost:3002/api/v1`, frontend dev server en `:5173`

**Steps:**

- [ ] **Step 1: Verificación manual**

Levantar backend (`npm run dev` en `mezclas/`) y frontend (`npm run dev` en `frontend-v2/`). Navegar a `/empleados/nuevo`. Verificar:
  - Paso 1 muestra campos básicos (nombre, apellidos, género, puesto, categoría, área).
  - "Siguiente" bloquea si faltan obligatorios del paso actual.
  - Paso 2 muestra contacto; Paso 3 muestra emergencia.
  - Si hay módulos nómina: Paso 4 fiscal, Paso 5 banco, Paso 6 contrato.
  - Si no hay módulos nómina: fiscal/banco se omiten.
  - Submit crea empleado vía `/empleados/multi-table`.

- [ ] **Step 2: Commit** (solo si hubo cambios de código)

---

**Ejecución:** Native (implemento cada task en esta sesión; el plan lleva el diseño). Las tareas dependen entre sí por interfaces (Task 2 consume el output de Task 1).

¿El plan captura lo que necesitas? ¿Procedo con la implementación?