import { bootstrapSecureStorageWithRetry } from '../bootstrap';

const makeDeps = () => ({
  createStorage: jest.fn(),
  inject: jest.fn(),
  hydrate: jest.fn(),
});

describe('bootstrapSecureStorageWithRetry — Keystore ocupado al arranque', () => {
  it('primer intento ok → sin reintento', async () => {
    const deps = makeDeps();
    deps.createStorage.mockResolvedValue({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() });

    const r = await bootstrapSecureStorageWithRetry(deps, () => false, 1);

    expect(r).toBe('ok');
    expect(deps.createStorage).toHaveBeenCalledTimes(1);
  });

  it('fallback → reintenta UNA vez y puede recuperarse a ok', async () => {
    const deps = makeDeps();
    deps.createStorage
      .mockRejectedValueOnce(new Error('keystore busy'))
      .mockResolvedValue({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() });

    const r = await bootstrapSecureStorageWithRetry(deps, () => false, 1);

    expect(r).toBe('ok');
    expect(deps.createStorage).toHaveBeenCalledTimes(2);
  });

  it('ambos intentos fallan → fallback (no cuelga el gate)', async () => {
    const deps = makeDeps();
    deps.createStorage.mockRejectedValue(new Error('keystore dead'));

    const r = await bootstrapSecureStorageWithRetry(deps, () => false, 1);

    expect(r).toBe('fallback');
    expect(deps.createStorage).toHaveBeenCalledTimes(2);
  });

  it('cancelado tras el primer fallback → no reintenta', async () => {
    const deps = makeDeps();
    deps.createStorage.mockRejectedValue(new Error('x'));
    let cancelled = false;
    const isCancelled = () => cancelled;
    // se cancela DURANTE la espera del reintento
    const promise = bootstrapSecureStorageWithRetry(deps, isCancelled, 20);
    setTimeout(() => { cancelled = true; }, 5);

    const r = await promise;

    expect(r).toBe('fallback');
    expect(deps.createStorage).toHaveBeenCalledTimes(1);
  });
});
