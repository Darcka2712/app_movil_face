import { createMemoryDatabase, migrate, type Database } from '@face/database';
import { ProductionQueue } from '../productionQueue';
import { drainProduction } from '../sync';

function makeClient() {
  const post = jest.fn();
  return { client: { post }, post };
}

async function makeDb(): Promise<Database> {
  const db = createMemoryDatabase();
  await migrate(db);
  return db;
}

const E1 = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
const E2 = 'b1b2c3d4-e5f6-7890-abcd-ef1234567890';

async function enqueueTwo(queue: ProductionQueue): Promise<void> {
  await queue.enqueue({
    eventId: E1, codigo: 'EMP001', idSector: 30, idCultivo: null, idItem: 7,
    cantidad: 10, occurredAt: '2026-12-03T10:00:00.000Z',
  });
  await queue.enqueue({
    eventId: E2, codigo: 'EMP002', idSector: 30, idCultivo: null, idItem: 7,
    cantidad: 5, occurredAt: '2026-12-03T10:05:00.000Z',
  });
}

describe('drainProduction — sync batch kind=produccion', () => {
  it('marca SYNCED los confirmados y REJECTED los rechazados (resultados parciales)', async () => {
    const db = await makeDb();
    const queue = new ProductionQueue(db);
    await enqueueTwo(queue);
    const { client, post } = makeClient();
    post.mockResolvedValue({
      results: [
        { eventId: E1, status: 'SYNCED', serverRecordId: 9 },
        { eventId: E2, status: 'REJECTED', message: 'Este sector tiene cultivos' },
      ],
    });

    const summary = await drainProduction(db, client);

    expect(summary).toEqual({ synced: 1, rejected: 1, failed: 0 });
    expect(await queue.pendingCount()).toBe(0);
    const rows = await db.select<{ event_id: string; sync_status: string }>('production_events');
    const byId = Object.fromEntries(rows.map((r) => [r.event_id, r.sync_status]));
    expect(byId[E1]).toBe('SYNCED');
    expect(byId[E2]).toBe('REJECTED');

    // el body lleva kind=produccion y los campos de la captura
    expect(post).toHaveBeenCalledTimes(1);
    const [path, body, opts] = post.mock.calls[0];
    expect(path).toBe('/device/sync');
    expect(opts).toEqual({ device: true });
    expect(body.events[0]).toMatchObject({
      kind: 'produccion', id_sector: 30, id_item: 7, deviceId: 'workforce',
    });
    expect(body.events).toHaveLength(2);
    await db.close();
  });

  it('sin pendientes no llama al backend', async () => {
    const db = await makeDb();
    const { client, post } = makeClient();

    const summary = await drainProduction(db, client);

    expect(summary).toEqual({ synced: 0, rejected: 0, failed: 0 });
    expect(post).not.toHaveBeenCalled();
    await db.close();
  });

  it('red caída → eventos quedan PENDING con intento y backoff (no se pierden)', async () => {
    const db = await makeDb();
    const queue = new ProductionQueue(db);
    await queue.enqueue({
      eventId: 'c1b2c3d4-e5f6-7890-abcd-ef1234567890', codigo: 'EMP001',
      idSector: 30, idCultivo: null, idItem: 7, cantidad: 1,
      occurredAt: '2026-12-03T10:00:00.000Z',
    });
    const { client, post } = makeClient();
    post.mockRejectedValue(new TypeError('network down'));

    const summary = await drainProduction(db, client);

    expect(summary).toEqual({ synced: 0, rejected: 0, failed: 1 });
    expect(await queue.pendingCount()).toBe(1);
    const rows = await db.select<{ attempt_count: number; next_attempt_at: string }>(
      'production_events',
    );
    expect(rows[0]?.attempt_count).toBe(1);
    expect(Date.parse(rows[0]!.next_attempt_at)).toBeGreaterThan(Date.now() - 1000);
    await db.close();
  });
});
