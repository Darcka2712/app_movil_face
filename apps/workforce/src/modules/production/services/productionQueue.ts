import type { Database } from '@face/database';
import { computeBackoffMs } from '@face/offline-sync';

export interface PendingProduction {
  eventId: string;
  codigo: string;
  idSector: number;
  idCultivo: number | null;
  idItem: number;
  cantidad: number;
  occurredAt: string;
}

/**
 * Cola durable de capturas de producción offline (tabla production_events,
 * mig003). eventId se genera UNA vez al encolar — nunca se regenera en
 * reintento (idempotencia del backend vía device_sync_events).
 */
export class ProductionQueue {
  constructor(private readonly db: Database) {}

  async enqueue(evt: PendingProduction): Promise<void> {
    await this.db.insert('production_events', {
      event_id: evt.eventId,
      payload: JSON.stringify(evt),
      sync_status: 'PENDING',
      attempt_count: 0,
      last_error: null,
      next_attempt_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });
  }

  async listPending(limit = 50): Promise<PendingProduction[]> {
    const rows = await this.db.select<{ payload: string }>('production_events', {
      sync_status: 'PENDING',
    });
    return rows.slice(0, limit).map((r) => JSON.parse(r.payload) as PendingProduction);
  }

  async pendingCount(): Promise<number> {
    const rows = await this.db.select('production_events', { sync_status: 'PENDING' });
    return rows.length;
  }

  async markSynced(eventId: string): Promise<void> {
    await this.db.update(
      'production_events',
      { event_id: eventId },
      { sync_status: 'SYNCED', last_error: null },
    );
  }

  async markRejected(eventId: string, message: string): Promise<void> {
    await this.db.update(
      'production_events',
      { event_id: eventId },
      { sync_status: 'REJECTED', last_error: message },
    );
  }

  /** Fallo transitorio: intento++ + backoff exponencial (computeBackoffMs). */
  async markRetry(
    eventId: string,
    message: string,
  ): Promise<{ attempt_count: number; last_error: string | null }> {
    const rows = await this.db.select<{ attempt_count: number }>('production_events', {
      event_id: eventId,
    });
    const attempt = (rows[0]?.attempt_count ?? 0) + 1;
    const nextAttemptAt = new Date(Date.now() + computeBackoffMs(attempt)).toISOString();
    await this.db.update(
      'production_events',
      { event_id: eventId },
      { attempt_count: attempt, last_error: message, next_attempt_at: nextAttemptAt },
    );
    return { attempt_count: attempt, last_error: message };
  }
}
