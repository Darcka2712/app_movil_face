import type { HttpClient } from '@face/api-client';
import { accionParaEstado, createAttendanceApi } from '../attendanceApi';

function mockClient() {
  const get = jest.fn().mockResolvedValue({ estado: 'NINGUNA', fecha: '2026-12-03' });
  const post = jest.fn().mockResolvedValue({ id_asistencia: 1 });
  const client = { get, post } as unknown as HttpClient;
  return { client, get, post };
}

describe('attendanceApi — asistencia online Workforce', () => {
  it('getEstado consulta por codigo con device:true', async () => {
    const { client, get } = mockClient();
    const api = createAttendanceApi(client);

    const r = await api.getEstado({ codigo: 'EMP001' });

    expect(get).toHaveBeenCalledWith('/device/asistencia/estado?codigo=EMP001', { device: true });
    expect(r.estado).toBe('NINGUNA');
  });

  it('getEstado consulta por id_empleado', async () => {
    const { client, get } = mockClient();
    const api = createAttendanceApi(client);

    await api.getEstado({ idEmpleado: 10 });

    expect(get).toHaveBeenCalledWith('/device/asistencia/estado?id_empleado=10', { device: true });
  });

  it('registrar entrada → POST /device/entrada con device:true', async () => {
    const { client, post } = mockClient();
    const api = createAttendanceApi(client);

    await api.registrar('entrada', { codigo: 'EMP001' });

    expect(post).toHaveBeenCalledWith('/device/entrada', { codigo: 'EMP001' }, { device: true });
  });

  it('registrar salida → POST /device/salida', async () => {
    const { client, post } = mockClient();
    const api = createAttendanceApi(client);

    await api.registrar('salida', { id_empleado: 10 });

    expect(post).toHaveBeenCalledWith('/device/salida', { id_empleado: 10 }, { device: true });
  });

  it('listEmpleados consulta /device/empleados', async () => {
    const { client, get } = mockClient();
    const api = createAttendanceApi(client);

    await api.listEmpleados();

    expect(get).toHaveBeenCalledWith('/device/empleados', { device: true });
  });

  it('accionParaEstado: NINGUNA→entrada, ABIERTA→salida, CERRADA→null', () => {
    expect(accionParaEstado('NINGUNA')).toBe('entrada');
    expect(accionParaEstado('ABIERTA')).toBe('salida');
    expect(accionParaEstado('CERRADA')).toBeNull();
  });
});
