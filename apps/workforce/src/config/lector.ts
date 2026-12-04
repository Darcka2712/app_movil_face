export type LectorPermitido = 'camara' | 'colectora' | 'ambos';
export type LectorModo = 'camara' | 'colectora';

/**
 * Modo efectivo del lector = permiso del backend (`/device/info`)
 * intersectado con la preferencia local cacheada. Sin permiso cacheado
 * (offline en el primer arranque) se queda en cámara.
 */
export function resolveLectorMode(
  permiso: LectorPermitido | null | undefined,
  local: LectorModo | null,
): LectorModo {
  if (permiso === 'colectora') return 'colectora';
  if (permiso === 'camara') return 'camara';
  if (permiso === 'ambos') return local === 'colectora' ? 'colectora' : 'camara';
  return 'camara';
}
