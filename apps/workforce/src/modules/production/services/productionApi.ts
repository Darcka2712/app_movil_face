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

export interface ProductionApi {
  listSectores(idArea: number): Promise<SectorRef[]>;
  listCultivos(idSector?: number): Promise<CultivoRef[]>;
  listItems(): Promise<ItemRef[]>;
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
  };
}
