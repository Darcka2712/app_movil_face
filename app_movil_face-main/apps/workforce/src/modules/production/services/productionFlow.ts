export interface ProductionFlowState {
  codigo: string;
  idArea: number | null;
  idSector: number | null;
  cultivos: Array<{ id_cultivo: number }>;
  idCultivo: number | null;
  idItem: number | null;
  cantidad: number;
}

/** Primer requisito faltante en orden de la cascada, o null si puede enviar. */
export function mensajeFalta(state: ProductionFlowState): string | null {
  if (state.idSector == null) return 'Seleccione un sector';
  if (!state.codigo.trim()) return 'Escanee o escriba el código del empleado';
  if (state.cultivos.length >= 1 && state.idCultivo == null) {
    return 'Seleccione el cultivo del sector';
  }
  if (state.idItem == null) return 'Seleccione el item de destajo';
  if (!(state.cantidad > 0)) return 'Cantidad debe ser mayor a 0';
  return null;
}

export function puedeEnviar(state: ProductionFlowState): boolean {
  return mensajeFalta(state) === null;
}
