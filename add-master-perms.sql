-- Agregar permisos master_admin a módulos master
-- Primero, obtenemos los IDs necesarios

-- Paso 1: Verificar IDs de módulos y acciones (opcional)
-- SELECT id_modulo, clave FROM modulos WHERE clave LIKE 'master%' OR clave = 'modulos';
-- SELECT id_accion, clave FROM acciones WHERE clave IN ('CREATE','READ','UPDATE','DELETE','EXPORT');

-- Paso 2: Insertar permisos en la tabla 'permisos' y asignarlos a master_admin

-- 1. Permisos para master_corporativos (CREATE, READ, UPDATE, DELETE)
-- Reemplazar los IDs con los correctos de tu BD
INSERT INTO permisos (id_modulo, id_accion, grant, deny)
SELECT m.id_modulo, a.id_accion, true, false
FROM modulos m, acciones a
WHERE m.clave = 'master_corporativos' AND a.clave IN ('CREATE','READ','UPDATE','DELETE')
ON CONFLICT DO NOTHING;

-- 2. Permisos para master_dashboard (READ)
INSERT INTO permisos (id_modulo, id_accion, grant, deny)
SELECT m.id_modulo, a.id_accion, true, false
FROM modulos m, acciones a
WHERE m.clave = 'master_dashboard' AND a.clave = 'READ'
ON CONFLICT DO NOTHING;

-- 3. Permisos para modulos (CREATE, READ, UPDATE, DELETE, EXPORT)
INSERT INTO permisos (id_modulo, id_accion, grant, deny)
SELECT m.id_modulo, a.id_accion, true, false
FROM modulos m, acciones a
WHERE m.clave = 'modulos' AND a.clave IN ('CREATE','READ','UPDATE','DELETE','EXPORT')
ON CONFLICT DO NOTHING;

-- 4. Permisos para sistema (CREATE, READ, UPDATE, DELETE, EXPORT)
INSERT INTO permisos (id_modulo, id_accion, grant, deny)
SELECT m.id_modulo, a.id_accion, true, false
FROM modulos m, acciones a
WHERE m.clave = 'sistema' AND a.clave IN ('CREATE','READ','UPDATE','DELETE','EXPORT')
ON CONFLICT DO NOTHING;

-- 5. Asignar estos permisos a master_usuario
-- Reemplazar el ID del usuario si es diferente
INSERT INTO usuario_permisos (id_usuario, id_permiso, grant, deny)
SELECT 
  (SELECT id_usuario FROM usuarios WHERE username = 'master_admin'),
  p.id_permiso,
  true,
  false
FROM permisos p
WHERE p.id_permiso IN (
  -- Los permisos recién insertados para master_corporativos
  SELECT id_permiso FROM permisos WHERE id_modulo = (SELECT id_modulo FROM modulos WHERE clave = 'master_corporativos')
    AND id_accion IN (SELECT id_accion FROM acciones WHERE clave IN ('CREATE','READ','UPDATE','DELETE'))
  UNION ALL
  -- master_dashboard
  SELECT id_permiso FROM permisos WHERE id_modulo = (SELECT id_modulo FROM modulos WHERE clave = 'master_dashboard')
    AND id_accion = (SELECT id_accion FROM acciones WHERE clave = 'READ')
  UNION ALL
  -- modulos
  SELECT id_permiso FROM permisos WHERE id_modulo = (SELECT id_modulo FROM modulos WHERE clave = 'modulos')
    AND id_accion IN (SELECT id_accion FROM acciones WHERE clave IN ('CREATE','READ','UPDATE','DELETE','EXPORT'))
  UNION ALL
  -- sistema
  SELECT id_permiso FROM permisos WHERE id_modulo = (SELECT id_modulo FROM modulos WHERE clave = 'sistema')
    AND id_accion IN (SELECT id_accion FROM acciones WHERE clave IN ('CREATE','READ','UPDATE','DELETE','EXPORT'))
)
ON CONFLICT DO NOTHING;

-- Verificación final
SELECT 
  u.username,
  m.clave as modulo,
  a.clave as accion
FROM usuarios u
JOIN usuario_permisos up ON u.id_usuario = up.id_usuario
JOIN permisos p ON up.id_permiso = p.id_permiso
JOIN modulos m ON p.id_modulo = m.id_modulo
JOIN acciones a ON p.id_accion = a.id_accion
WHERE u.username = 'master_admin'
ORDER BY m.clave, a.clave;