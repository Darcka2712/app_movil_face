export type ModoCaptura = 'asistencia' | 'produccion';

export interface SeccionesModo {
  mostrarSelector: boolean;
  verAsistencia: boolean;
  verProduccion: boolean;
}

/**
 * Qué secciones ve el operator según el tipo_registro del device y el modo
 * elegido cuando es 'ambos' (selector segmentado Asistencia | Producción).
 */
export function resuelveModos(tipoRegistro: string, modo: ModoCaptura): SeccionesModo {
  if (tipoRegistro === 'asistencia') {
    return { mostrarSelector: false, verAsistencia: true, verProduccion: false };
  }
  if (tipoRegistro === 'produccion') {
    return { mostrarSelector: false, verAsistencia: false, verProduccion: true };
  }
  if (tipoRegistro === 'ambos') {
    return {
      mostrarSelector: true,
      verAsistencia: modo === 'asistencia',
      verProduccion: modo === 'produccion',
    };
  }
  return { mostrarSelector: false, verAsistencia: false, verProduccion: false };
}
