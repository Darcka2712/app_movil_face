import type { HttpClient } from '@face/api-client';
import type { Database } from '@face/database';
import { getHttpClient } from '../../../config/client';
import { ProductionQueue } from './productionQueue';

export interface DrainSummary {
  synced: number;
  rejected: number;
  failed: number;
}

/**
 * Drena la cola de producción offline vía POST /device/sync (kind=produccion).
 * - SYNCED/DUPLICATE → markSynced · REJECTED → markRejected (no se reintentan)
 * - Error de red → todos quedan PENDING con backoff (no se pierden)
 * `client` inyectable para tests (el default resuelve el HttpClient real con env).
 */
export async function drainProduction(
  db: Database,
  client: Pick<HttpClient, 'post'> = getHttpClient(),
): Promise<DrainSummary> {
  const queue = new ProductionQueue(db);
  const pending = await queue.listPending(50);
  if (pending.length === 0) return { synced: 0, rejected: 0, failed: 0 };

  const events = pending.map((p) => ({
    eventId: p.eventId,
    codigo: p.codigo,
    deviceId: 'workforce',
    kind: 'produccion' as const,
    id_sector: p.idSector,
    id_cultivo: p.idCultivo ?? undefined,
    id_item: p.idItem,
    cantidad: p.cantidad,
    occurredAt: p.occurredAt,
  }));

  try {
    const res = await client.post<{
      results: Array<{ eventId: string; status: string; message?: string; errorCode?: string }>;
    }>('/device/sync', { events }, { device: true });

    let synced = 0;
    let rejected = 0;
    for (const r of res.results) {
      if (r.status === 'SYNCED' || r.status === 'DUPLICATE') {
        await queue.markSynced(r.eventId);
        synced += 1;
      } else {
        await queue.markRejected(r.eventId, r.message ?? r.errorCode ?? 'REJECTED');
        rejected += 1;
      }
    }
    return { synced, rejected, failed: 0 };
  } catch {
    for (const p of pending) {
      await queue.markRetry(p.eventId, 'sin conexión al sincronizar');
    }
    return { synced: 0, rejected: 0, failed: pending.length };
  }
}
