import { createExpoSecureStorage } from '@face/auth';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { bootstrapSecureStorage } from '../src/config/bootstrap';
import { hydrateDeviceKey, injectStorage } from '../src/config/client';

export default function RootLayout() {
  useEffect(() => {
    let cancelled = false;
    // sin este bootstrap, whenDeviceKeyReady() nunca resuelve y record() cuelga
    void bootstrapSecureStorage(
      {
        createStorage: createExpoSecureStorage,
        inject: injectStorage,
        hydrate: hydrateDeviceKey,
      },
      () => cancelled,
    );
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
