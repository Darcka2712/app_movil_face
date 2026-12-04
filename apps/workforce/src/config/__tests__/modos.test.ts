import { resuelveModos } from '../modos';

describe('resuelveModos — qué secciones muestra según tipo y modo', () => {
  it('asistencia pura: solo asistencia, sin selector', () => {
    expect(resuelveModos('asistencia', 'asistencia')).toEqual({
      mostrarSelector: false,
      verAsistencia: true,
      verProduccion: false,
    });
  });

  it('produccion pura: solo producción, sin selector', () => {
    expect(resuelveModos('produccion', 'asistencia')).toEqual({
      mostrarSelector: false,
      verAsistencia: false,
      verProduccion: true,
    });
  });

  it('ambos con modo asistencia: muestra selector y las2 secciones según modo', () => {
    expect(resuelveModos('ambos', 'asistencia')).toEqual({
      mostrarSelector: true,
      verAsistencia: true,
      verProduccion: false,
    });
  });

  it('ambos con modo producción: muestra selector y solo producción', () => {
    expect(resuelveModos('ambos', 'produccion')).toEqual({
      mostrarSelector: true,
      verAsistencia: false,
      verProduccion: true,
    });
  });

  it('tipo desconocido (info aún no cargada): nada visible', () => {
    expect(resuelveModos('', 'asistencia')).toEqual({
      mostrarSelector: false,
      verAsistencia: false,
      verProduccion: false,
    });
  });
});
