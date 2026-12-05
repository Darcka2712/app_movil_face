import type { CredentialStore } from '@face/auth';

export interface DeviceSession {
  token: string;
  /** epoch seconds — viene del backend (`exp`) al iniciar sesión */
  exp: number;
  nombre: string;
}

/** base64url → UTF-8 sin depender de Buffer (Hermes no lo trae) */
function b64UrlDecodeToString(input: string): string {
  const std = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = std + '='.repeat((4 - (std.length % 4)) % 4);
  const binary = atob(padded);
  let pct = '';
  for (let i = 0; i < binary.length; i++) {
    pct += `%${binary.charCodeAt(i).toString(16).padStart(2, '0')}`;
  }
  return decodeURIComponent(pct);
}

/** Gate de UI: el device NO verifica firma (la autoridad es device_sesiones en el backend). */
export function isSessionValid(s: DeviceSession | null): boolean {
  return !!s && typeof s.exp === 'number' && s.exp * 1000 > Date.now();
}

export function decodeSession(token: string): Pick<DeviceSession, 'exp' | 'nombre'> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(b64UrlDecodeToString(parts[1])) as Record<string, unknown>;
    if (typeof payload.exp !== 'number') return null;
    return {
      exp: payload.exp,
      nombre: typeof payload.nombre === 'string' ? payload.nombre : '',
    };
  } catch {
    return null;
  }
}

export async function loadSession(store: CredentialStore): Promise<DeviceSession | null> {
  const raw = await store.getDeviceSession();
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<DeviceSession>;
    if (typeof s.token !== 'string' || typeof s.exp !== 'number') return null;
    return { token: s.token, exp: s.exp, nombre: typeof s.nombre === 'string' ? s.nombre : '' };
  } catch {
    return null;
  }
}

export async function saveSession(store: CredentialStore, token: string, nombre: string): Promise<void> {
  const decoded = decodeSession(token);
  if (!decoded) throw new Error('Token de sesión inválido');
  await store.setDeviceSession(JSON.stringify({ token, exp: decoded.exp, nombre }));
}

export async function clearSession(store: CredentialStore): Promise<void> {
  await store.clearDeviceSession();
}
