import { HttpError, NetworkError } from '@face/api-client';

export type DeviceErrorKind = 'network' | 'invalid_key' | 'other';

/**
 * Clasifica el error de una llamada con X-Device-Key para que la UI diga la
 * verdad: red caída ≠ key revocada ≠ error del servidor.
 */
export function classifyDeviceError(err: unknown): DeviceErrorKind {
  if (err instanceof NetworkError) return 'network';
  if (err instanceof HttpError && err.status === 401) return 'invalid_key';
  return 'other';
}
