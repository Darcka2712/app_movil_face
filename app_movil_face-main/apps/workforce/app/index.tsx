import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { provisionDeviceKey, type ProvisionStatus } from '@face/auth';
import { getDeviceKeyProvisioned, subscribeDeviceKey } from '../src/config/client';
import { workforceProvisionDeps } from '../src/config/provision';
import {
  createCameraScanner,
  type CameraScannerService,
} from '../src/modules/production/scanner/createCameraScanner';

const CAMERA_FORMATS: Array<'qr' | 'code128' | 'ean13'> = ['qr', 'code128', 'ean13'];
const SCAN_DEDUPE_MS = 1500;

const PROVISION_MESSAGES: Record<Exclude<ProvisionStatus, 'ok'>, string> = {
  invalid_format: 'Formato inválido — se espera la key hexadecimal de 64 caracteres',
  rejected: 'Key rechazada por el servidor — verifique con administración',
  offline: 'No se pudo verificar — sin conexión o servicio caído; la key quedó guardada',
};

export default function Home() {
  const provisioned = useSyncExternalStore(
    subscribeDeviceKey,
    getDeviceKeyProvisioned,
    () => false,
  );
  const [keyInput, setKeyInput] = useState('');
  const [activating, setActivating] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'error'; text: string } | null>(null);
  const [scanner, setScanner] = useState<CameraScannerService | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const activate = async (key: string) => {
    if (activating || !key.trim()) return;
    setActivating(true);
    try {
      const status = await provisionDeviceKey(workforceProvisionDeps, key);
      if (status === 'ok') {
        setKeyInput('');
        return;
      }
      setMsg({ kind: 'error', text: PROVISION_MESSAGES[status] });
    } catch {
      setMsg({ kind: 'error', text: 'No se pudo activar — intente de nuevo' });
    } finally {
      setActivating(false);
    }
  };

  // el scanner se monta una vez: el ref garantiza usar el activate del render más reciente
  const scanRef = useRef(activate);
  useEffect(() => {
    scanRef.current = activate;
  });

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let service: CameraScannerService | null = null;
    void createCameraScanner().then((svc) => {
      if (!svc || !active) return;
      service = svc;
      void svc
        .start({ acceptedFormats: CAMERA_FORMATS, duplicateWindowMs: SCAN_DEDUPE_MS })
        .then(() => {
          if (!active) return;
          unsubscribe = svc.subscribe((scan) => {
            void scanRef.current(scan.value);
          });
          setScanner(svc);
        });
    });
    return () => {
      active = false;
      unsubscribe?.();
      void service?.stop();
    };
  }, []);

  if (provisioned) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>FACE Workforce</Text>
        <Text style={styles.subtitle}>Dispositivo activo — módulo de producción: siguiente paso</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>FACE Workforce</Text>
      <Text style={styles.subtitle}>Registrar dispositivo</Text>

      {scanner && !permission?.granted && (
        <TouchableOpacity style={styles.grantBtn} onPress={() => void requestPermission()}>
          <Text style={styles.grantBtnText}>
            {permission && !permission.canAskAgain
              ? 'Cámara bloqueada — habilítela en Ajustes'
              : 'Permitir cámara para escanear la key'}
          </Text>
        </TouchableOpacity>
      )}
      {permission?.granted && scanner && (
        <View style={styles.cameraBox} testID="scan-camera">
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: CAMERA_FORMATS }}
            onBarcodeScanned={(scan) => scanner.ingest(scan.data, scan.type)}
          />
          <View style={styles.cameraHint}>
            <Text style={styles.cameraHintText}>Apunte a la QR de la API Key</Text>
          </View>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.hint}>
          Escanee la QR de la API Key o escríbala manualmente
        </Text>
        <View style={styles.inputRow}>
          <TextInput
            testID="device-key-input"
            style={styles.input}
            value={keyInput}
            onChangeText={setKeyInput}
            placeholder="API Key (64 caracteres)"
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            maxLength={70}
            onSubmitEditing={() => void activate(keyInput)}
            returnKeyType="done"
          />
          <TouchableOpacity
            testID="activate"
            style={[styles.btnPrimary, (activating || !keyInput.trim()) && styles.btnDisabled]}
            onPress={() => void activate(keyInput)}
            disabled={activating || !keyInput.trim()}
          >
            <Text style={styles.btnText}>{activating ? 'Activando…' : 'Activar'}</Text>
          </TouchableOpacity>
        </View>
        {msg && (
          <Text testID="provision-msg" style={styles.error}>
            {msg.text}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a0a0c',
    padding: 24,
    gap: 14,
  },
  title: { fontSize: 26, fontWeight: '800', color: '#ffffff' },
  subtitle: { fontSize: 14, color: '#8a8a98', marginBottom: 8 },
  grantBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#262631',
    backgroundColor: '#141419',
    paddingVertical: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  grantBtnText: { color: '#e8e8ec', fontSize: 14, fontWeight: '600' },
  cameraBox: {
    height: 200,
    width: '100%',
    maxWidth: 420,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#262631',
    backgroundColor: '#000000',
  },
  cameraHint: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#00000099',
  },
  cameraHintText: {
    color: '#e8e8ec',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: '#141419',
    borderWidth: 1,
    borderColor: '#262631',
    borderRadius: 16,
    padding: 22,
    width: '100%',
    maxWidth: 420,
    gap: 12,
  },
  hint: { color: '#8a8a98', fontSize: 13, lineHeight: 18 },
  inputRow: { flexDirection: 'row', gap: 10 },
  input: {
    flex: 1,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#0d0d11',
    borderWidth: 1,
    borderColor: '#262631',
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 14,
  },
  btnPrimary: {
    height: 56,
    borderRadius: 10,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  btnDisabled: { backgroundColor: '#3a3a44' },
  btnText: { fontSize: 17, fontWeight: '700', color: '#ffffff' },
  error: { color: '#fecaca', fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
