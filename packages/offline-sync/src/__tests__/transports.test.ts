import { HttpClient } from '@face/api-client';
import { createProposedBatchTransport } from '../transports';
import type { AttendanceEvent } from '../types';

const originalFetch = global.fetch;

function makeEvent(overrides: Partial<AttendanceEvent> = {}): AttendanceEvent {
  return {
    eventId: 'evt_1',
    employeeId: 42,
    codigo: 'A123',
    deviceId: 'dev_1',
    eventType: 'ENTRY',
    occurredAt: '2026-11-18T09:59:00.000Z',
    syncStatus: 'PENDING',
    attemptCount: 0,
    metodoRegistro: 'qr',
    ...overrides,
  };
}

function client(): HttpClient {
  return new HttpClient({
    baseUrl: 'http://x/api/v1',
    getDeviceKey: () => 'dk_test',
  });
}

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

afterEach(() => {
  global.fetch = originalFetch;
});

describe('createProposedBatchTransport', () => {
  it('POSTs /device/sync with X-Device-Key, maps events and results', async () => {
    const mockFetch = jest.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        data: {
          results: [
            { eventId: 'evt_1', status: 'SYNCED', serverRecordId: 7 },
            { eventId: 'evt_2', status: 'DUPLICATE' },
          ],
        },
      }),
    );
    global.fetch = mockFetch as unknown as typeof fetch;
    const transport = createProposedBatchTransport(client(), 'dev_1');

    const results = await transport.sendBatch([
      makeEvent(),
      makeEvent({ eventId: 'evt_2', eventType: 'EXIT' }),
    ]);

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://x/api/v1/device/sync');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-Device-Key']).toBe('dk_test');
    expect(JSON.parse(init.body as string)).toEqual({
      events: [
        {
          eventId: 'evt_1',
          employeeId: 42,
          codigo: 'A123',
          metodo_registro: 'qr',
          eventType: 'ENTRY',
          occurredAt: '2026-11-18T09:59:00.000Z',
          deviceId: 'dev_1',
        },
        {
          eventId: 'evt_2',
          employeeId: 42,
          codigo: 'A123',
          metodo_registro: 'qr',
          eventType: 'EXIT',
          occurredAt: '2026-11-18T09:59:00.000Z',
          deviceId: 'dev_1',
        },
      ],
    });
    expect(results).toEqual([
      { eventId: 'evt_1', status: 'SYNCED', serverRecordId: 7 },
      { eventId: 'evt_2', status: 'DUPLICATE' },
    ]);
  });

  it('omite codigo y metodo_registro cuando son null (Zod del backend rechaza null)', async () => {
    const mockFetch = jest.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        data: { results: [{ eventId: 'evt_1', status: 'SYNCED' }] },
      }),
    );
    global.fetch = mockFetch as unknown as typeof fetch;
    const transport = createProposedBatchTransport(client(), 'dev_1');

    await transport.sendBatch([makeEvent({ codigo: null, metodoRegistro: null })]);

    const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as { events: Array<Record<string, unknown>> };
    expect(body.events[0]).not.toHaveProperty('codigo');
    expect(body.events[0]).not.toHaveProperty('metodo_registro');
    expect(body.events[0]?.employeeId).toBe(42);
  });
});
