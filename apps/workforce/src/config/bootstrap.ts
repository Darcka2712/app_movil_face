import type { SecureStorage } from '@face/auth';
import { markDeviceKeyReady } from './client';

export interface BootstrapDeps {
  createStorage: () => Promise<SecureStorage>;
  inject: (storage: SecureStorage) => void;
  hydrate: () => Promise<void>;
}

export type BootstrapResult = 'ok' | 'fallback';

/**
 * Initializes SecureStore-backed credentials and hydrates the device key.
 * Returns 'fallback' when SecureStore is unavailable — callers keep MemorySecureStorage.
 */
export async function bootstrapSecureStorage(
  deps: BootstrapDeps,
  isCancelled: () => boolean = () => false,
): Promise<BootstrapResult> {
  try {
    const storage = await deps.createStorage();
    if (isCancelled()) return 'fallback';
    deps.inject(storage);
    await deps.hydrate();
    if (isCancelled()) return 'fallback';
    return 'ok';
  } catch {
    return 'fallback';
  } finally {
    // release sync gates on both ok and fallback paths
    markDeviceKeyReady();
  }
}

/**
 * Keystore puede estar ocupado/transitorio al arranque del sistema: si el primer
 * intento cae a fallback, reintenta UNA vez tras una pausa. El gate (finally)
 * ya abrió en el primer intento — esto es solo recuperación de datos, no de deadlock.
 */
export async function bootstrapSecureStorageWithRetry(
  deps: BootstrapDeps,
  isCancelled: () => boolean = () => false,
  delayMs = 1500,
): Promise<BootstrapResult> {
  const first = await bootstrapSecureStorage(deps, isCancelled);
  if (first !== 'fallback' || isCancelled()) return first;
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  if (isCancelled()) return 'fallback';
  return bootstrapSecureStorage(deps, isCancelled);
}
