import type { Migration } from '../types';

// Método real de captura en el dispositivo (kiosk QR/tecleo, app facial futura).
// NULL = desconocido (histórico pre-migración). El origen del registro vive en
// el backend (asistencia.origen_registro); aquí solo viaja el método.
export const migration002: Migration = {
  id: '002_attendance_metodo_registro',
  sql: 'ALTER TABLE attendance_events ADD COLUMN metodo_registro TEXT;',
};
