import { createMemoryDatabase, migrate, type Database } from '@face/database';
import { CatalogCache } from '../catalogCache';

async function makeDb(): Promise<Database> {
  const db = createMemoryDatabase();
  await migrate(db);
  return db;
}

describe('CatalogCache (catálogos offline)', () => {
  let db: Database;
  let cache: CatalogCache;

  beforeEach(async () => {
    db = await makeDb();
    cache = new CatalogCache(db);
  });

  afterEach(async () => {
    await db.close();
  });

  it('set/get roundtrip por key', async () => {
    await cache.set('items', [{ id_item: 7, nombre: 'Caja' }]);
    await expect(cache.get('items')).resolves.toEqual([{ id_item: 7, nombre: 'Caja' }]);
  });

  it('claves independientes', async () => {
    await cache.set('items', [1]);
    await cache.set('cultivos:30', [{ id_cultivo: 3 }]);
    await expect(cache.get('items')).resolves.toEqual([1]);
    await expect(cache.get('cultivos:30')).resolves.toEqual([{ id_cultivo: 3 }]);
  });

  it('key ausente → null', async () => {
    await expect(cache.get('sectores:99')).resolves.toBeNull();
  });

  it('set repetido reemplaza (upsert) sin duplicar filas', async () => {
    await cache.set('items', [1]);
    await cache.set('items', [2, 3]);
    await expect(cache.get('items')).resolves.toEqual([2, 3]);
    const rows = await db.select('device_cache');
    expect(rows).toHaveLength(1);
  });
});
