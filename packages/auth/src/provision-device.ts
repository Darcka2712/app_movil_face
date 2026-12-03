import { HttpError } from '@face/api-client';

export type ProvisionStatus = 'ok' | 'invalid_format' | 'rejected' | 'offline';

export interface ProvisionDeps {
  setKey: (key: string) => Promise<void>;
  clearKey: () => Promise<void>;
  hydrate: () => Promise<void>;
  /** Llamada autenticada contra backend que sirve como prueba de vida de la key. */
  verify: () => Promise<void>;
}

// shortcut: formato validado contra la generación actual del backend (64 hex); si cambia, actualizar aquí — el backend sigue siendo la autoridad
const KEY_FORMAT = /^[0-9a-f]{64}$/i;

export async function provisionDeviceKey(
  deps: ProvisionDeps,
  rawKey: string,
): Promise<ProvisionStatus> {
  const key = rawKey.trim();
  if (!KEY_FORMAT.test(key)) return 'invalid_format';

  await deps.setKey(key);
  await deps.hydrate();
  try {
    await deps.verify();
    return 'ok';
  } catch (error) {
    if (error instanceof HttpError && (error.status === 401 || error.status === 403)) {
      await deps.clearKey();
      await deps.hydrate();
      return 'rejected';
    }
    // sin red u otro fallo transitorio: conservar la key (puede ser válida)
    return 'offline';
  }
}
