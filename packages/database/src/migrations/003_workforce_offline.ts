import type { Migration } from '../types';

// Offline workforce: caché de catálogos (items/sectores/cultivos en JSON) +
// cola de capturas de producción con backoff simple (plan 2026-12-03 T3).
// La validación offline de empleados usa employees_cache (001) + @face/offline-sync.
export const migration003: Migration = {
  id: '003_workforce_offline',
  sql: `CREATE TABLE IF NOT EXISTS device_cache (
  key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS production_events (
  event_id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'PENDING',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_attempt_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_production_events_status ON production_events (sync_status, next_attempt_at);`,
};
