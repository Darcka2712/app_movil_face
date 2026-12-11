import { HttpError, NetworkError } from '@face/api-client';
import { classifyDeviceError } from '../deviceError';

describe('classifyDeviceError — red ≠ key revocada ≠ servidor', () => {
  it('NetworkError → network', () => {
    expect(classifyDeviceError(new NetworkError('fetch failed'))).toBe('network');
  });

  it('HttpError 401 → invalid_key (key revocada o inválida)', () => {
    expect(classifyDeviceError(new HttpError('API key inválida o dispositivo inactivo', 401, 'UNAUTHORIZED'))).toBe('invalid_key');
  });

  it('HttpError 500 → other (no borra la key)', () => {
    expect(classifyDeviceError(new HttpError('Error interno', 500, 'INTERNAL'))).toBe('other');
  });

  it('HttpError 403 (licencia/módulo) → other', () => {
    expect(classifyDeviceError(new HttpError('Sin permiso', 403, 'FORBIDDEN'))).toBe('other');
  });

  it('error genérico → other', () => {
    expect(classifyDeviceError(new Error('x'))).toBe('other');
  });
});
