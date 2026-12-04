import { resolveLectorMode } from '../lector';

describe('resolveLectorMode — permiso backend ∩ modo local', () => {
  it('permiso camara manda aunque el modo local diga colectora', () => {
    expect(resolveLectorMode('camara', 'colectora')).toBe('camara');
  });

  it('permiso colectora manda aunque el modo local diga camara', () => {
    expect(resolveLectorMode('colectora', 'camara')).toBe('colectora');
  });

  it('ambos con modo local colectora → colectora', () => {
    expect(resolveLectorMode('ambos', 'colectora')).toBe('colectora');
  });

  it('ambos sin preferencia → camara (default)', () => {
    expect(resolveLectorMode('ambos', null)).toBe('camara');
  });

  it('ambos con modo local camara → camara', () => {
    expect(resolveLectorMode('ambos', 'camara')).toBe('camara');
  });

  it('sin permiso cacheado (offline) → camara aunque el local diga colectora', () => {
    expect(resolveLectorMode(null, 'colectora')).toBe('camara');
    expect(resolveLectorMode(undefined, null)).toBe('camara');
  });
});
