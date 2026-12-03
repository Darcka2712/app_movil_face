import type { HttpClient } from '@face/api-client';
import {
  createExpoDatabase,
  createMemoryDatabase,
  migrate,
  type Database,
} from '@face/database';
import {
  SyncEngine,
  createAttendanceRepository,
  createMemoryConnectivity,
  createNetInfoConnectivity,
  createProposedBatchTransport,
  createSyncQueue,
  type Connectivity,
} from '@face/offline-sync';
import { getHttpClient, whenDeviceKeyReady } from '../../../config/client';
import { loadStatusSummary, type StatusSummary } from './statusSummary';

export interface SyncRuntime {
  engine: SyncEngine;
  database: Database;
  getPendingCount(): Promise<number>;
  getStatusSummary(): Promise<StatusSummary>;
  syncNow(): Promise<void>;
}

export interface SyncRuntimeOptions {
  client: HttpClient;
  deviceId: string;
  database: Database;
  connectivity: Connectivity;
}

export function createSyncRuntime(opts: SyncRuntimeOptions): SyncRuntime {
  const repo = createAttendanceRepository(opts.database);
  const queue = createSyncQueue(opts.database);
  const transport = createProposedBatchTransport(opts.client, opts.deviceId);
  const engine = new SyncEngine(
    repo,
    queue,
    transport,
    () => new Date().toISOString(),
    opts.database,
  );
  return {
    engine,
    database: opts.database,
    getPendingCount: () => engine.getPendingCount(),
    getStatusSummary: () => loadStatusSummary(repo),
    async syncNow(): Promise<void> {
      if (!(await opts.connectivity.isOnline())) return;
      try {
        await engine.syncPending();
      } catch {
        // transient failure: events stay queued, callers must not crash
      }
    },
  };
}

let runtimePromise: Promise<SyncRuntime> | null = null;

// deviceId is ignored by SingleEventTransport (X-Device-Key carries identity);
// real device id lands with device provisioning.
export function getKioskSyncRuntime(): Promise<SyncRuntime> {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      await whenDeviceKeyReady();
      let database: Database;
      try {
        database = await createExpoDatabase('face.db');
        await migrate(database);
      } catch {
        // expo-sqlite no disponible en entorno de pruebas/emulador sin módulo nativo:
        // cae a base en memoria para que los tests y el desarrollo sigan funcionando.
        database = createMemoryDatabase();
        await migrate(database);
      }
      let connectivity: Connectivity;
      try {
        connectivity = await createNetInfoConnectivity();
      } catch {
        connectivity = createMemoryConnectivity(true);
      }
      return createSyncRuntime({
        client: getHttpClient(),
        deviceId: 'kiosk',
        database,
        connectivity,
      });
    })();
  }
  return runtimePromise;
}
