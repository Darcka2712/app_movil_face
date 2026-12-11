import { validarUltimaCaptura } from '../ultimaCaptura';

describe('validarUltimaCaptura — restauración de cascada', () => {
  it('null / basura → null (no restaura)', () => {
    expect(validarUltimaCaptura(null, [27])).toBeNull();
    expect(validarUltimaCaptura('x', [27])).toBeNull();
    expect(validarUltimaCaptura({}, [27])).toBeNull();
  });

  it('área fuera de la cobertura actual del device → null', () => {
    expect(
      validarUltimaCaptura({ idArea: 99, idSector: 5, idCultivo: 1, idItem: 7 }, [27]),
    ).toBeNull();
  });

  it('forma válida y área vigente → restaura todo', () => {
    expect(
      validarUltimaCaptura({ idArea: 27, idSector: 12, idCultivo: 3, idItem: 41 }, [27, 28]),
    ).toEqual({ idArea: 27, idSector: 12, idCultivo: 3, idItem: 41 });
  });

  it('cultivo ausente → null explícito (asistencia pura)', () => {
    expect(
      validarUltimaCaptura({ idArea: 27, idSector: 12, idItem: 41 }, [27]),
    ).toEqual({ idArea: 27, idSector: 12, idCultivo: null, idItem: 41 });
  });
});
