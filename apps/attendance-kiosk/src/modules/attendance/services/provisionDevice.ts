import { getHttpClient, getCredentials, hydrateDeviceKey } from '../../../config/client';
import { listEmpleados } from './deviceApi';

/**
 * Dependencias reales del kiosk para provisionDeviceKey (movida a @face/auth,
 * ver ADR-019 / plan 2026-12-02 T6): SecureStore inyectado en bootstrap del
 * _layout + HttpClient con X-Device-Key para la prueba de vida.
 */
export const kioskProvisionDeps = {
  setKey: (key: string) => getCredentials().setDeviceKey(key),
  clearKey: () => getCredentials().clearDeviceKey(),
  hydrate: hydrateDeviceKey,
  verify: async () => {
    await listEmpleados(getHttpClient());
  },
};
