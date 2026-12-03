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
});
