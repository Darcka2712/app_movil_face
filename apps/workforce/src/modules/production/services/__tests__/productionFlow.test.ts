import {
  puedeEnviar,
  mensajeFalta,
  type ProductionFlowState,
} from '../productionFlow';

function state(overrides: Partial<ProductionFlowState> = {}): ProductionFlowState {
  return {
    codigo: 'EMP001',
    idArea: 5,
    idSector: 10,
    cultivos: [],
    idCultivo: null,
    idItem: 7,
    cantidad: 50,
    ...overrides,
  };
}

describe('productionFlow — reglas de la cascada (spec 2026-12-02)', () => {
  it('sin sector no puede enviar', () => {
    const s = state({ idSector: null });
    expect(puedeEnviar(s)).toBe(false);
    expect(mensajeFalta(s)).toBe('Seleccione un sector');
  });

  it('sin código de empleado no puede enviar (DTO exige XOR codigo|id_empleado)', () => {
    const s = state({ codigo: '   ' });
    expect(puedeEnviar(s)).toBe(false);
    expect(mensajeFalta(s)).toBe('Escanee o escriba el código del empleado');
  });

  it('sector sin cultivos listados puede enviar sin cultivo', () => {
    const s = state({ cultivos: [], idCultivo: null });
    expect(puedeEnviar(s)).toBe(true);
    expect(mensajeFalta(s)).toBeNull();
  });

  it('con 1 cultivo listado no puede enviar sin elegirlo', () => {
    const s = state({ cultivos: [{ id_cultivo: 3 }], idCultivo: null });
    expect(puedeEnviar(s)).toBe(false);
    expect(mensajeFalta(s)).toBe('Seleccione el cultivo del sector');
  });

  it('cantidad 0 bloquea', () => {
    const s = state({ cantidad: 0 });
    expect(puedeEnviar(s)).toBe(false);
    expect(mensajeFalta(s)).toBe('Cantidad debe ser mayor a 0');
  });

  it('sin item no puede enviar (define el pago)', () => {
    const s = state({ idItem: null });
    expect(puedeEnviar(s)).toBe(false);
    expect(mensajeFalta(s)).toBe('Seleccione el item de destajo');
  });

  it('estado completo puede enviar', () => {
    const s = state({ cultivos: [{ id_cultivo: 3 }], idCultivo: 3 });
    expect(puedeEnviar(s)).toBe(true);
    expect(mensajeFalta(s)).toBeNull();
  });
});
