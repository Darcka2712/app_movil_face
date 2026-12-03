import { HttpClient } from '@face/api-client';
import { createMemoryDatabase, migrate, type Database } from '@face/database';
import { createMemoryConnectivity } from '@face/offline-sync';
import { markDeviceKeyReady } from '../../../../config/client';
import {
  createSyncRuntime,
  getKioskSyncRuntime,
  type SyncRuntime,
} from '../syncRuntime';

const BASE_URL = 'http://localhost:3002/api/v1';

function makeRuntime(
  database: Database,
  online: boolean,
): { runtime: SyncRuntime; fetchMock: jest.Mock } {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    status: 201,
    json: async () => ({ success: true, data: {} }),
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  const client = new HttpClient({
    baseUrl: BASE_URL,
    getDeviceKey: () => 'dk_test',
  });
  const runtime = createSyncRuntime({
    client,
    deviceId: 'kiosk',
    database,
    connectivity: createMemoryConnectivity(online),
  });
  return { runtime, fetchMock };
}

async function makeDb(): Promise<Database> {
  const db = createMemoryDatabase();
  await migrate(db);
  return db;
}

function newEvent() {
  return {
    employeeId: 42,
    codigo: 'EMP001',
    deviceId: 'kiosk',
    eventType: 'ENTRY' as const,
    occurredAt: '2026-11-18T09:59:00.000Z',
    metodoRegistro: 'qr' as const,
  };
}

describe('createSyncRuntime', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('enqueue + syncNow marks event SYNCED via batch POST /device/sync', async () => {
    const db = await makeDb();
    const { runtime, fetchMock } = makeRuntime(db, true);

    await runtime.engine.enqueue(newEvent());
    await expect(runtime.getPendingCount()).resolves.toBe(1);
    const [enqueued] = await db.select<{ event_id: string }>('attendance_events');
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: { results: [{ eventId: enqueued.event_id, status: 'SYNCED', serverRecordId: 55 }] },
      }),
    });

    await runtime.syncNow();

    await expect(runtime.getPendingCount()).resolves.toBe(0);
    const rows = await db.select<{ sync_status: string }>('attendance_events');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.sync_status).toBe('SYNCED');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/device/sync`);
    const body = JSON.parse(init.body as string) as { events: Array<Record<string, unknown>> };
    expect(body.events).toHaveLength(1);
    expect(body.events[0]).toMatchObject({
      eventId: enqueued.event_id,
      employeeId: 42,
      deviceId: 'kiosk',
    });
  });

  it('offline connectivity: syncNow no-ops, event stays PENDING', async () => {
    const db = await makeDb();
    const { runtime, fetchMock } = makeRuntime(db, false);

    await runtime.engine.enqueue(newEvent());
    await runtime.syncNow();

    expect(fetchMock).not.toHaveBeenCalled();
    await expect(runtime.getPendingCount()).resolves.toBe(1);
    const rows = await db.select<{ sync_status: string }>('attendance_events');
    expect(rows[0]?.sync_status).toBe('PENDING');
  });

  it('syncNow swallows network errors: event stays PENDING, no throw', async () => {
    const db = await makeDb();
    const { runtime, fetchMock } = makeRuntime(db, true);
    fetchMock.mockRejectedValue(new Error('network down'));

    await runtime.engine.enqueue(newEvent());
    await expect(runtime.syncNow()).resolves.toBeUndefined();
    await expect(runtime.getPendingCount()).resolves.toBe(1);
  });
});

describe('getKioskSyncRuntime device key gate', () => {
  it('does not resolve (so syncNow cannot run) before device key ready', async () => {
    const prevEnv = process.env.EXPO_PUBLIC_ENVIRONMENT;
    const prevUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
    process.env.EXPO_PUBLIC_ENVIRONMENT = 'development';
    process.env.EXPO_PUBLIC_API_BASE_URL = BASE_URL;
    try {
      let resolved = false;
      const runtimePromise = getKioskSyncRuntime().then((runtime) => {
        resolved = true;
        return runtime;
      });

      await Promise.resolve();
      await Promise.resolve();
      expect(resolved).toBe(false);

      markDeviceKeyReady();
      const runtime = await runtimePromise;
      expect(resolved).toBe(true);
      expect(runtime.syncNow).toEqual(expect.any(Function));
    } finally {
      if (prevEnv === undefined) delete process.env.EXPO_PUBLIC_ENVIRONMENT;
      else process.env.EXPO_PUBLIC_ENVIRONMENT = prevEnv;
      if (prevUrl === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
      else process.env.EXPO_PUBLIC_API_BASE_URL = prevUrl;
    }
  });
});
