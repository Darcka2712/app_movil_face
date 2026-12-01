# Playwright Test: Module Create Flow (MASTER Role)

## Objective
Test that creating a new module from the MASTER panel works correctly and doesn't redirect to dashboard on error.

## Test Setup
- User: `master_admin`
- Password: From `frontend-v2/.env.e2E` (E2E_MASTER_PASS)
- Page: MASTER corporativo detail → "Modulos" tab → "Nuevo modulo" link

## Test Steps
1. Login as master_admin
2. Navigate to a corporativo detail page (with tab=modulos)
3. Click "Nuevo modulo" / "Create module" FAB/button
4. Fill form with valid data
5. Submit form
6. Verify one of:
   - **PASS**: Module created, navigate to module list or detail page
   - **PASS**: Validation error shown via toast, form stays open
   - **FAIL**: Redirect to dashboard without creating (the bug)

## Expected (with fix)
- onSuccess: navigate to module list or show success message
- onError: toast.error('Error al crear módulo'), form stays open

## Tests Existentes
- `tests/e2e/usuarios-sistema.spec.ts` - tests crear usuario en sistema
- `tests/e2e/rbac-company-corporativo.spec.ts` - tests RBAC rules
- `tests/e2e/permissions.spec.ts` - tests permisos por rol

## Para Ejecutar (cuando esté listo)
```bash
cd frontend-v2
# Definir credenciales en .env.e2e:
# E2E_MASTER_PASS=tu_password
npx playwright test --project=chromium
```