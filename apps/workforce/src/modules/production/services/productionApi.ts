import type { HttpClient } from '@face/api-client';

export interface SectorRef {
  id_sector: number;
  nombre_sector: string;
}

export interface CultivoRef {
  id_cultivo: number;
  nombre_cultivo: string;
}

export interface ItemRef {
  id_item: number;
  nombre: string;
}

export interface SubmitProductionInput {
  codigo: string;
  idSector: number;
  idCultivo: number | null;
  idItem: number;
  cantidad: number;
  timestamp?: string;
}

export interface ProductionApi {
  listSectores(idArea: number): Promise<SectorRef[]>;
  listCultivos(idSector?: number): Promise<CultivoRef[]>;
  listItems(): Promise<ItemRef[]>;
  submitProduction(input: SubmitProductionInput): Promise<{ id_produccion: number }>;
}

export function createProductionApi(client: HttpClient): ProductionApi {
  return {
    listSectores: (idArea) =>
      client.get<SectorRef[]>(`/device/sectores?id_area_produccion=${idArea}`, { device: true }),

    listCultivos: (idSector) =>
      client.get<CultivoRef[]>(
        idSector != null ? `/device/cultivos?id_sector=${idSector}` : '/device/cultivos',
        { device: true },
      ),

    listItems: () => client.get<ItemRef[]>('/device/items', { device: true }),

    submitProduction: ({ codigo, idSector, idCultivo, idItem, cantidad, timestamp }) => {
      // null rompe Zod del backend (coerce(null)=0 → min(1) falla) — se omite
      const body: Record<string, unknown> = {
        codigo,
        id_sector: idSector,
        id_item: idItem,
        cantidad,
      };
      if (idCultivo != null) body.id_cultivo = idCultivo;
      if (timestamp != null) body.timestamp = timestamp;
      return client.post<{ id_produccion: number }>('/device/produccion', body, { device: true });
    },
  };
}
