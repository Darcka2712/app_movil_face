import { evaluateCapture } from '../captureFlow';

describe('evaluateCapture — gate de captura offline', () => {
  it('código vacío → bloquea', () => {
    const r = evaluateCapture('   ', { codigo_empleado: 'EMP001' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain('código');
  });

  it('empleado ausente de la caché → bloquea con instrucción de conexión', () => {
    const r = evaluateCapture('EMP001', null);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain('conecte');
  });

  it('empleado en caché → permite encolar', () => {
    const r = evaluateCapture(' emp001 ', { codigo_empleado: 'EMP001' });
    expect(r).toEqual({ ok: true });
  });
});
