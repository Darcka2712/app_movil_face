export type CaptureGate = { ok: true } | { ok: false; message: string };

/**
 * Gate de captura OFFLINE: el empleado debe existir en la caché local
 * (EmployeeCache) porque el backend no está para resolverlo.
 */
export function evaluateCapture(
  codigo: string,
  empleado: { codigo_empleado: string } | null,
): CaptureGate {
  if (!codigo.trim()) {
    return { ok: false, message: 'Escriba o escanee el código del empleado' };
  }
  if (!empleado) {
    return {
      ok: false,
      message: 'Empleado no está en la caché — conecte para descargar empleados',
    };
  }
  return { ok: true };
}
