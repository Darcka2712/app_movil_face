import { createExpoSecureStorage } from '@face/auth';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { bootstrapSecureStorage } from '../src/config/bootstrap';
import { hydrateDeviceKey, injectStorage, markBootstrapped } from '../src/config/client';

export default function RootLayout() {
  useEffect(() => {
    let cancelled = false;
    // sin este bootstrap, la key del device vive solo en memoria (reinicio = reactivar)
    void bootstrapSecureStorage(
      {
        createStorage: createExpoSecureStorage,
        inject: injectStorage,
        hydrate: hydrateDeviceKey,
      },
      () => cancelled,
    ).then(() => {
      if (!cancelled) markBootstrapped();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}
