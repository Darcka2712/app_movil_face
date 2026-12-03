import type { HttpClient } from '@face/api-client';

export interface EstadoAsistencia {
  estado: 'NINGUNA' | 'ABIERTA' | 'CERRADA';
  fecha: string;
}

export interface EmpleadoMin {
  id_empleado: number;
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  codigo_empleado: string;
}

/** Estado del día → acción a registrar (misma semántica ENTRY/EXIT del kiosk). */
export function accionParaEstado(
  estado: EstadoAsistencia['estado'],
): 'entrada' | 'salida' | null {
  if (estado === 'NINGUNA') return 'entrada';
  if (estado === 'ABIERTA') return 'salida';
  return null; // CERRADA: el día ya cerró — backend rechaza igual
}

export interface AttendanceApi {
  getEstado(q: { codigo?: string; idEmpleado?: number }): Promise<EstadoAsistencia>;
  registrar(
    accion: 'entrada' | 'salida',
    body: { codigo?: string; id_empleado?: number },
  ): Promise<{ id_asistencia: number }>;
  listEmpleados(): Promise<EmpleadoMin[]>;
}

export function createAttendanceApi(client: HttpClient): AttendanceApi {
  return {
    getEstado: ({ codigo, idEmpleado }) => {
      const params =
        codigo != null ? `codigo=${encodeURIComponent(codigo)}` : `id_empleado=${idEmpleado}`;
      return client.get<EstadoAsistencia>(`/device/asistencia/estado?${params}`, { device: true });
    },

    registrar: (accion, body) =>
      client.post<{ id_asistencia: number }>(`/device/${accion}`, body, { device: true }),

    listEmpleados: () => client.get<EmpleadoMin[]>('/device/empleados', { device: true }),
  };
}
