import type { HttpClient } from '@face/api-client';
import type { AttendanceEvent, SyncResult, SyncTransport } from './types';

export function createProposedBatchTransport(
  client: HttpClient,
  deviceId: string,
): SyncTransport {
  return {
    async sendBatch(events: AttendanceEvent[]): Promise<SyncResult[]> {
      const data = await client.post<{ results: SyncResult[] }>(
        '/device/sync',
        {
          events: events.map((e) => ({
            eventId: e.eventId,
            employeeId: e.employeeId,
            // null rompe Zod del backend (solo acepta undefined/omitido)
            codigo: e.codigo ?? undefined,
            metodo_registro: e.metodoRegistro ?? undefined,
            eventType: e.eventType,
            occurredAt: e.occurredAt,
            deviceId,
          })),
        },
        { device: true },
      );
      return data.results;
    },
  };
}

