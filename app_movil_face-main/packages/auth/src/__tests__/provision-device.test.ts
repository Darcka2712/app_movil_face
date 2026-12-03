import { HttpError } from '@face/api-client';
import {
  provisionDeviceKey,
  type ProvisionDeps,
  type ProvisionStatus,
} from '../provision-device';

const VALID_KEY = 'a1b2c3d4e5f60718293a4b5c6d7e8f901234567890abcdef1234567890abcdef';

function harness(verify?: () => Promise<void>) {
  const calls = { set: [] as string[], cleared: 0, hydrated: 0 };
  const deps: ProvisionDeps = {
    setKey: async (k) => {
      calls.set.push(k);
    },
    clearKey: async () => {
      calls.cleared += 1;
    },
    hydrate: async () => {
      calls.hydrated += 1;
    },
    verify: verify ?? (async () => {}),
  };
  return { calls, deps };
}

describe('provisionDeviceKey (@face/auth)', () => {
  it('acepta key de 64 hex, la persiste, hidrata y verifica contra backend', async () => {
    const { calls, deps } = harness();

    const status = await provisionDeviceKey(deps, `  ${VALID_KEY}  `);

    expect(status).toBe<ProvisionStatus>('ok');
    expect(calls.set).toEqual([VALID_KEY]);
    expect(calls.hydrated).toBe(1);
  });

  it('rechaza formatos inválidos sin tocar el almacenamiento', async () => {
    const cases = ['', '   ', 'dk_abc123', 'zz'.repeat(32), VALID_KEY.slice(0, 63)];
    for (const raw of cases) {
      const { calls, deps } = harness();
      const status = await provisionDeviceKey(deps, raw);
      expect(status).toBe<ProvisionStatus>('invalid_format');
      expect(calls.set).toHaveLength(0);
    }
  });

  it('backend responde 401/403 → limpia la key hidratada y reporta rejected', async () => {
    const { calls, deps } = harness(async () => {
      throw new HttpError('Device key invalid', 401, 'DEVICE_KEY_INVALID');
    });

    const status = await provisionDeviceKey(deps, VALID_KEY);

    expect(status).toBe<ProvisionStatus>('rejected');
    expect(calls.set).toEqual([VALID_KEY]);
    expect(calls.cleared).toBe(1);
    expect(calls.hydrated).toBe(2);
  });

  it('sin red → conserva la key (puede ser válida) y reporta offline', async () => {
    const { calls, deps } = harness(async () => {
      throw new Error('network'); // cualquier error no-4xx-caught → offline
    });

    const status = await provisionDeviceKey(deps, VALID_KEY);

    expect(status).toBe<ProvisionStatus>('offline');
    expect(calls.set).toEqual([VALID_KEY]);
    expect(calls.cleared).toBe(0);
    expect(calls.hydrated).toBe(1);
  });

  it('error 500 del servidor → también conserva la key (no es evidencia de key inválida)', async () => {
    const { calls, deps } = harness(async () => {
      throw new HttpError('Server error', 500, 'HTTP_500');
    });

    const status = await provisionDeviceKey(deps, VALID_KEY);

    expect(status).toBe<ProvisionStatus>('offline');
    expect(calls.cleared).toBe(0);
  });
});
