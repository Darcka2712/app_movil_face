import type { HttpClient } from '@face/api-client';
import { createProductionApi } from '../productionApi';

function mockClient() {
  const get = jest.fn().mockResolvedValue([]);
  const post = jest.fn().mockResolvedValue({ id_produccion: 1 });
  const client = { get, post } as unknown as HttpClient;
  return { client, get, post };
}

describe('productionApi — contrato /device/* (T4/T5)', () => {
  it('listSectores consulta la URL del área con device:true', async () => {
    const { client, get } = mockClient();
    const api = createProductionApi(client);

    await api.listSectores(5);

    expect(get).toHaveBeenCalledWith('/device/sectores?id_area_produccion=5', { device: true });
  });

  it('listCultivos sin sector consulta /device/cultivos', async () => {
    const { client, get } = mockClient();
    const api = createProductionApi(client);

    await api.listCultivos();

    expect(get).toHaveBeenCalledWith('/device/cultivos', { device: true });
  });

  it('listCultivos con sector agrega ?id_sector', async () => {
    const { client, get } = mockClient();
    const api = createProductionApi(client);

    await api.listCultivos(10);

    expect(get).toHaveBeenCalledWith('/device/cultivos?id_sector=10', { device: true });
  });

  it('submitProduction incluye id_sector, codigo, id_item y cantidad en el body', async () => {
    const { client, post } = mockClient();
    const api = createProductionApi(client);

    await api.submitProduction({ codigo: 'EMP001', idSector: 30, idCultivo: 3, idItem: 7, cantidad: 25 });

    expect(post).toHaveBeenCalledWith(
      '/device/produccion',
      { codigo: 'EMP001', id_sector: 30, id_cultivo: 3, id_item: 7, cantidad: 25 },
      { device: true },
    );
  });

  it('omite id_cultivo cuando es null (Zod rechazaría null)', async () => {
    const { client, post } = mockClient();
    const api = createProductionApi(client);

    await api.submitProduction({ codigo: 'EMP001', idSector: 30, idCultivo: null, idItem: 7, cantidad: 25 });

    const body = post.mock.calls[0][1] as Record<string, unknown>;
    expect(body).not.toHaveProperty('id_cultivo');
    expect(body.id_sector).toBe(30);
  });
});
