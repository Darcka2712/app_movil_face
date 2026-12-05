import { CredentialStore } from '@face/auth';
import { MemorySecureStorage } from '@face/auth';
import {
  isSessionValid,
  decodeSession,
  loadSession,
  saveSession,
  clearSession,
} from '../deviceSession';

const futureExp = () => Math.floor(Date.now() / 1000) + 3600;
const pastExp = () => Math.floor(Date.now() / 1000) - 60;

const makeToken = (payload: Record<string, unknown>): string => {
  const b64 = (o: unknown) =>
    Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.firma`;
};

describe('deviceSession — sesión de operador con expiración local', () => {
  it('isSessionValid: token null → inválida', () => {
    expect(isSessionValid(null)).toBe(false);
  });

  it('isSessionValid: exp futuro → válida; exp pasado → inválida', () => {
    expect(isSessionValid({ token: 't', exp: futureExp(), nombre: 'Ana' })).toBe(true);
    expect(isSessionValid({ token: 't', exp: pastExp(), nombre: 'Ana' })).toBe(false);
  });

  it('decodeSession: JWT real → exp y nombre', () => {
    const token = makeToken({ exp: 1_900_000_000, nombre: 'Operador Uno' });
    expect(decodeSession(token)).toEqual({ exp: 1_900_000_000, nombre: 'Operador Uno' });
  });

  it('decodeSession: token basura o sin exp → null', () => {
    expect(decodeSession('no-es-jwt')).toBeNull();
    expect(decodeSession(makeToken({ nombre: 'sin exp' }))).toBeNull();
  });

  it('save/load/clear roundtrip por SecureStore', async () => {
    const store = new CredentialStore(new MemorySecureStorage());
    await saveSession(store, makeToken({ exp: 1_900_000_000, nombre: 'Ana' }), 'Ana');

    const loaded = await loadSession(store);
    expect(loaded).not.toBeNull();
    expect(loaded?.nombre).toBe('Ana');
    expect(loaded?.exp).toBe(1_900_000_000);

    await clearSession(store);
    await expect(loadSession(store)).resolves.toBeNull();
  });

  it('loadSession: token malformado en almacenamiento → null (no revienta)', async () => {
    const store = new CredentialStore(new MemorySecureStorage());
    await store.setDeviceSession('basura-total');
    await expect(loadSession(store)).resolves.toBeNull();
  });
});
