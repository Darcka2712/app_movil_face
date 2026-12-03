import type { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'FACE Attendance',
  slug: 'face-attendance-kiosk',
  version: '0.1.0',
  orientation: 'portrait',
  scheme: 'faceattendance',
  userInterfaceStyle: 'automatic',
  android: {
    package: 'com.facenexus.attendance',
    versionCode: 1,
    permissions: ['CAMERA', 'INTERNET', 'ACCESS_NETWORK_STATE'],
  },
  plugins: [
    'expo-router',
    [
      'expo-camera',
      {
        cameraPermission:
          'FACE Attendance necesita acceso a la cámara para escanear credenciales de empleados',
      },
    ],
  ],
  extra: {
    environment: process.env.EXPO_PUBLIC_ENVIRONMENT ?? 'development',
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://192.168.1.3:3002/api/v1',
  },
});
