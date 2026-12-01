# Analysis: master_admin permission grants in tabla permisos

## Flujo de permisos en el sistema

### 1. Backend genera el arbol_permisos

El backend (`AuthService.login`, línea 186) construye el árbol de permisos:

```javascript
const arbolPermisos = await this.permissionTreeService.buildUserTree(usuario.id_usuario)
```

Luego el token JWT incluye `arbol_permisos` en la respuesta.

### 2. Frontend construye el array `permisos`

En `authStore.ts`, la función `flattenArbolPermisos` (línea 81-93):

```javascript
function flattenArbolPermisos(tree: ArbolPermisos): Permiso[] {
  const result: Permiso[] = [];
  for (const sistema of tree) {
    for (const modulo of sistema.modulos) {
      for (const accion of modulo.acciones) {
        if (accion.asignado) {
          result.push({ modulo: modulo.clave, accion: accion.clave });
        }
      }
    }
  }
  return result;
}
```

Este array `permisos` se guarda en el Zustand store y se usa en `useCan()`:

```javascript
const can = (modulo: string, accion: string): boolean => {
  if (!isModuleRegistryLoaded) return false;
  const manifest = moduleRegistry[modulo];
  if (!manifest?.implemented) return false;  // ← SI implemented=false, falla antes
  const moduleHasAction = manifest.actions?.includes(accion) ?? false;
  const hasGrant = permisos.some((p) => p.modulo === modulo && p.accion === accion);
  return moduleHasAction && hasGrant;
};
```

### 3. ¿Qué rutas master requieren?

Del archivo `master.routes.js`:

| Ruta | Permiso necesario |
|------|-------------------|
| `/master/corporativos` (GET) | `permissionMiddleware('master_corporativos', 'READ', permissionService)` |
| `/master/corporativos` (POST/crear) | `permissionMiddleware('master_corporativos', 'CREATE', permissionService)` |
| `/master/corporativos/:id` (PUT/actualizar) | `permissionMiddleware('master_corporativos', 'UPDATE', permissionService)` |
| `/master/corporativos/:id` (DELETE) | `permissionMiddleware('master_corporativos', 'DELETE', permissionService)` |
| `/master/dashboard` (GET) | `permissionMiddleware('master_dashboard', 'READ', permissionService)` |
| `/master/empresas` (POST/crear) | `permissionMiddleware('empresas', 'CREATE', permissionService)` |
| etc. |

### Posibles causas por las que master_admin no tiene grants

#### Causa A: El usuario no tiene permisos en la BD

El `arbol_permisos` del usuario viene de la base de datos. Si el usuario `master_admin` no tiene entradas en la tabla `permisos` (o en el árbol de permisos asociado a su rol), entonces `permisos` en el frontend estará vacío.

**Verificación**: Revisar la tabla `permisos` o el árbol de permisos del usuario master_admin en la BD.

#### Causa B: El módulo no está marcado como `implemented`

Si `frontend_implementado = 0` o `NULL` en la tabla `modulos`, entonces `useCan()` retorna `false` de inmediato (línea 9):

```javascript
if (!manifest?.implemented) return false;  // Fallo cerrado
```

Esto sucede ANTES de verificar si el usuario tiene el grant. Así que incluso con permisos en la BD, los formularios fallan porque `implemented` es `false`.

**Solución ya dada**: `UPDATE modulos SET frontend_implementado = 1 WHERE clave IN ('master_corporativos', 'sistema', 'modulos', 'dashboard')`

#### Causa C: El módulo existe en el catálogo pero sin acciones asignadas

El `manifest.actions` debe incluir la acción requerida. Si el módulo master_corporativos no tiene la acción 'CREATE' definida en su schema, entonces `moduleHasAction = false`.

**Verificación**: Revisar que en el `moduleManifest.ts` o el catálogo backend, `master_corporativos` tenga la acción 'CREATE' definida.

#### Causa D: El rol del usuario no tiene los permisos correspondientes

El usuario `master_admin` tiene rol `MASTER`. Pero el sistema de permisos trabaja con `codigo_rol`. Si el rol `MASTER` no tiene los permisos `master_corporativos-CREATE`, `master_corporativos-UPDATE`, etc. en la tabla `permisos`, el usuario no podrá acceder.

**Verificación**: Revisar el `arbol_permisos` que se recibe para master_admin.

### Pasos para diagnosticar y arreglar

#### Paso 1: Ya aplicado - Marcar módulos como implementados
Ejecutar:
```sql
UPDATE modulos SET frontend_implementado = 1 
WHERE clave IN ('master_corporativos', 'sistema', 'modulos', 'dashboard');
```

#### Paso 2: Verificar permisos en la BD

Ejecutar una query para ver qué permisos tiene el usuario master_admin:

```sql
-- Ver árbol de permisos del usuario
SELECT u.username, a.clave as accion, m.clave as modulo
FROM usuarios u
JOIN usuario_permisos up ON u.id_usuario = up.id_usuario
JOIN permisos p ON up.id_permiso = p.id_permiso
JOIN modulos m ON p.id_modulo = m.id_modulo
JOIN acciones a ON p.id_accion = a.id_accion
WHERE u.username = 'master_admin'
ORDER BY m.clave, a.clave;
```

#### Paso 3: Si falta algún permiso, asignarlo

Si la query del Paso 2 muestra que master_admin le falta algún permiso (p. ej. `master_corporativos-CREATE`), hay dos opciones:

1. **A través de la API**: Usar el endpoint correspondiente para asignar permisos (si existe).
2. **Directo en BD**: Insertar registros en `usuario_permisos` o `permisos` tables.

#### Paso 4: Reiniciar sesión

Después de cualquier cambio en permisos, hacer logout y login nuevo para que el frontend reconstruya el `useAuthStore` y el `moduleRegistry`.

### Resumen

Si ya ejecutaste el Paso 1 (actualizar `frontend_implementado`) y los formularios master aún no funcionan, el siguiente paso es verificar la **Tabla de permisos en la BD** para asegurarte de que master_admin tenga grants como:
- `master_corporativos-CREATE`
- `master_corporativos-UPDATE` 
- `master_corporativos-DELETE`
- `master_dashboard-READ`

Estos permisos vienen determinados por el rol del usuario (`MASTER`) y cómo fueron configurados en la base de datos durante el seeding o migraciones.