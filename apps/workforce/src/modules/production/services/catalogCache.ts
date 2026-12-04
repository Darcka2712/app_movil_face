import type { Database } from '@face/database';

/**
 * Caché de catálogos para la cascada offline (tabla device_cache, mig003).
 * Claves: 'items', `sectores:${idArea}`, `cultivos:${idSector}` — payload JSON.
 * El backend sigue siendo la autoridad: al sincronizar re-valida D5/cobertura.
 */
export class CatalogCache {
  constructor(private readonly db: Database) {}

  async set(key: string, payload: unknown): Promise<void> {
    const existing = await this.db.select<{ key: string }>('device_cache', { key });
    const row = { payload: JSON.stringify(payload), updated_at: new Date().toISOString() };
    if (existing.length > 0) {
      await this.db.update('device_cache', { key }, row);
    } else {
      await this.db.insert('device_cache', { key, ...row });
    }
  }

  async get<T>(key: string): Promise<T | null> {
    const rows = await this.db.select<{ payload: string }>('device_cache', { key });
    if (rows.length === 0) return null;
    return JSON.parse(rows[0].payload) as T;
  }

  /** Borra las claves que no estén en `preserve`; devuelve cuántas borró. */
  async clear(preserve: string[]): Promise<number> {
    const rows = await this.db.select<{ key: string }>('device_cache');
    let borradas = 0;
    for (const r of rows) {
      if (!preserve.includes(r.key)) {
        await this.db.delete('device_cache', { key: r.key });
        borradas++;
      }
    }
    return borradas;
  }
}
