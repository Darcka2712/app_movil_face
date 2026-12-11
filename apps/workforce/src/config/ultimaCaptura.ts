export interface UltimaCaptura {
  idArea: number;
  idSector: number;
  idCultivo: number | null;
  idItem: number;
}

/**
 * Valida la última captura guardada antes de restaurarla en el arranque:
 * forma completa y área vigente (si el device cambió de cobertura, no restaura).
 */
export function validarUltimaCaptura(
  ultima: unknown,
  areas: number[],
): UltimaCaptura | null {
  if (!ultima || typeof ultima !== 'object') return null;
  const u = ultima as Partial<UltimaCaptura>;
  if (
    typeof u.idArea !== 'number' ||
    typeof u.idSector !== 'number' ||
    typeof u.idItem !== 'number'
  ) {
    return null;
  }
  if (!areas.includes(u.idArea)) return null;
  return {
    idArea: u.idArea,
    idSector: u.idSector,
    idCultivo: typeof u.idCultivo === 'number' ? u.idCultivo : null,
    idItem: u.idItem,
  };
}
