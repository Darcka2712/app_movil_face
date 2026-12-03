import { migration001 } from './migrations/001_init';
import { migration002 } from './migrations/002_attendance_metodo_registro';
import { migration003 } from './migrations/003_workforce_offline';
import type { Database, Migration } from './types';

const CREATE_MIGRATIONS_TABLE =
  'CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL);';

export async function migrate(
  db: Database,
  migrations: readonly Migration[] = [migration001, migration002, migration003],
): Promise<string[]> {
  await db.exec(CREATE_MIGRATIONS_TABLE);
  const applied = await db.select<{ id: string }>('schema_migrations');
  const done = new Set(applied.map((row) => row.id));
  const appliedNow: string[] = [];
  for (const migration of migrations) {
    if (done.has(migration.id)) continue;
    await db.exec(migration.sql);
    await db.insert('schema_migrations', {
      id: migration.id,
      applied_at: new Date().toISOString(),
    });
    appliedNow.push(migration.id);
  }
  return appliedNow;
}
