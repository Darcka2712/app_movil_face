import { getBootstrapped, markBootstrapped, subscribeBootstrapped } from '../client';

describe('bootstrapped — gate de arranque ( SecureStore hidratado )', () => {
  it('markBootstrapped cambia el snapshot y notifica suscriptores', () => {
    expect(getBootstrapped()).toBe(false); // arranque frío del proceso
    const listener = jest.fn();
    const unsubscribe = subscribeBootstrapped(listener);

    markBootstrapped();
    expect(getBootstrapped()).toBe(true);
    expect(listener).toHaveBeenCalled();

    unsubscribe();
  });
});
