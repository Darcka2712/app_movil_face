import { getHttpClient, getCredentials, hydrateDeviceKey } from './client';

/**
 * Dependencias de activación para provisionDeviceKey (@face/auth).
 * verify: GET /device/empleados con X-Device-Key — prueba de vida del key
 * (cubre empleados:READ, grant del rol dispositivo).
 */
export const workforceProvisionDeps = {
  setKey: (key: string) => getCredentials().setDeviceKey(key),
  clearKey: () => getCredentials().clearDeviceKey(),
  hydrate: hydrateDeviceKey,
  verify: async () => {
    await getHttpClient().get('/device/empleados', { device: true });
  },
};
