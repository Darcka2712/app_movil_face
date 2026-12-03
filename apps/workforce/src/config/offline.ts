import { createExpoDatabase, createMemoryDatabase, migrate, type Database } from '@face/database';

let dbPromise: Promise<Database> | null = null;

/**
 * SQLite del workforce (singleton). En jest/sin módulo nativo cae a memoria
 * (mismo patrón que syncRuntime del kiosk).
 */
export function getWorkforceDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = (async () => {
      let db: Database;
      try {
        db = await createExpoDatabase('workforce.db');
        await migrate(db);
      } catch {
        db = createMemoryDatabase();
        await migrate(db);
      }
      return db;
    })();
  }
  return dbPromise;
}
