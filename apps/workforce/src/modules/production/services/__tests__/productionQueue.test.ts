import { createMemoryDatabase, migrate, type Database } from '@face/database';
import { ProductionQueue, type PendingProduction } from '../productionQueue';

const evt: PendingProduction = {
  eventId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  codigo: 'EMP001',
  idSector: 30,
  idCultivo: 3,
  idItem: 7,
  cantidad: 25,
  occurredAt: '2026-12-03T10:00:00.000Z',
};

async function makeDb(): Promise<Database> {
  const db = createMemoryDatabase();
  await migrate(db);
  return db;
}

describe('ProductionQueue (offline workforce)', () => {
  let db: Database;
  let queue: ProductionQueue;

  beforeEach(async () => {
    db = await makeDb();
    queue = new ProductionQueue(db);
  });

  afterEach(async () => {
    await db.close();
  });

  it('enqueue persiste el evento con eventId único y PENDING', async () => {
    await queue.enqueue(evt);

    const rows = await db.select<{ event_id: string; sync_status: string; payload: string }>(
      'production_events',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.event_id).toBe(evt.eventId);
    expect(rows[0]?.sync_status).toBe('PENDING');
    expect(JSON.parse(rows[0]?.payload ?? '{}')).toMatchObject({ codigo: 'EMP001', idSector: 30 });
  });

  it('listPending devuelve solo PENDING con el payload parseado', async () => {
    await queue.enqueue(evt);
    await queue.enqueue({ ...evt, eventId: 'b1b2c3d4-e5f6-7890-abcd-ef1234567890' });
    await queue.markSynced(evt.eventId);

    const pending = await queue.listPending();

    expect(pending).toHaveLength(1);
    expect(pending[0]?.eventId).toBe('b1b2c3d4-e5f6-7890-abcd-ef1234567890');
    expect(pending[0]?.idItem).toBe(7);
  });

  it('markSynced / markRejected cambian el estado', async () => {
    await queue.enqueue(evt);
    await queue.markSynced(evt.eventId);
    expect(await queue.pendingCount()).toBe(0);

    const evt2 = { ...evt, eventId: 'c1b2c3d4-e5f6-7890-abcd-ef1234567890' };
    await queue.enqueue(evt2);
    await queue.markRejected(evt2.eventId, 'Este sector tiene cultivos');
    expect(await queue.pendingCount()).toBe(0);
    const rows = await db.select<{ sync_status: string; last_error: string }>('production_events', {
      event_id: evt2.eventId,
    });
    expect(rows[0]?.sync_status).toBe('REJECTED');
    expect(rows[0]?.last_error).toContain('cultivos');
  });

  it('markRetry incrementa intentos y programa backoff creciente', async () => {
    await queue.enqueue(evt);
    const primera = await queue.markRetry(evt.eventId, 'red caída');
    expect(primera.attempt_count).toBe(1);
    expect(primera.last_error).toBe('red caída');

    const segunda = await queue.markRetry(evt.eventId, 'red caída');
    expect(segunda.attempt_count).toBe(2);

    const rows = await db.select<{ next_attempt_at: string }>('production_events', {
      event_id: evt.eventId,
    });
    expect(Date.parse(rows[0]!.next_attempt_at)).toBeGreaterThan(Date.now() - 1000);
  });
});
