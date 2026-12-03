import { useState, useEffect, useSyncExternalStore, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, TextInput } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import {
  getDeviceKeyProvisioned,
  subscribeDeviceKey,
  whenDeviceKeyReady,
} from '../src/config/client';
import { getEnv } from '../src/config/env';
import {
  createCameraScanner,
  type CameraScannerService,
} from '../src/modules/attendance/scanner/createCameraScanner';
import {
  getKioskAttendanceRuntime,
  refreshEmployeeCache,
} from '../src/modules/attendance/services/attendanceRuntime';
import { provisionDeviceKey, type ProvisionStatus } from '@face/auth';
import { kioskProvisionDeps } from '../src/modules/attendance/services/provisionDevice';
import {
  submitAttendance,
  type SubmitResult,
} from '../src/modules/attendance/services/submitAttendance';
import { getKioskSyncRuntime } from '../src/modules/attendance/services/syncRuntime';

const CAMERA_FORMATS: Array<'qr' | 'code128' | 'ean13'> = ['qr', 'code128', 'ean13'];
const SCAN_DEDUPE_MS = 1500;

const PROVISION_MESSAGES: Record<Exclude<ProvisionStatus, 'ok'>, string> = {
  invalid_format: 'Formato inválido — se espera la key hexadecimal de 64 caracteres',
  rejected: 'Key rechazada por el servidor — verifique con administración',
  offline: 'No se pudo verificar — sin conexión o servicio caído; la key quedó guardada',
};

const COLORS = {
  bg: '#0a0a0c',
  surface: '#141419',
  border: '#262631',
  text: '#e8e8ec',
  textMuted: '#8a8a98',
  accent: '#10b981',
  accentDim: '#064e3b',
  danger: '#ef4444',
  warning: '#f59e0b',
} as const;

export default function App() {
  const env = getEnv();
  const provisioned = useSyncExternalStore(
    subscribeDeviceKey,
    getDeviceKeyProvisioned,
    () => false,
  );
  const [codigo, setCodigo] = useState('');
  const [result, setResult] = useState<SubmitResult>(null);
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [scanner, setScanner] = useState<CameraScannerService | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [keyInput, setKeyInput] = useState('');
  const [activating, setActivating] = useState(false);
  const [provisionMsg, setProvisionMsg] = useState<{ kind: 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await whenDeviceKeyReady();
      const runtime = await getKioskSyncRuntime();
      const refresh = async () => {
        const count = await runtime.getPendingCount();
        if (!cancelled) setPendingCount(count);
      };
      await refresh();
      await runtime.syncNow();
      await refresh();
    })().catch(() => {
      // pending count is informational only
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = (code: string, metodo: 'manual' | 'tarjeta' | 'qr' | 'biometrico') =>
    submitAttendance(
      {
        isSubmitting: () => submitting,
        setSubmitting,
        setResult,
        clearCode: () => setCodigo(''),
        record: async (c, m) => (await getKioskAttendanceRuntime()).record(c, m),
      },
      code,
      metodo,
    );

  const activate = async (key: string) => {
    if (activating || !key.trim()) return;
    setActivating(true);
    try {
      const status = await provisionDeviceKey(kioskProvisionDeps, key);
      if (status === 'ok') {
        setKeyInput('');
        void refreshEmployeeCache().catch(() => {});
        return;
      }
      setProvisionMsg({ kind: 'error', text: PROVISION_MESSAGES[status] });
    } catch {
      setProvisionMsg({ kind: 'error', text: 'No se pudo activar — intente de nuevo' });
    } finally {
      setActivating(false);
    }
  };

  const onActivate = () => activate(keyInput);

  // misma cámara en ambos estados: sin key → la QR escaneada es la key; con key → es credencial
  const handleScan = (value: string) => {
    if (!provisioned) void activate(value);
    else void submit(value, 'qr');
  };

  // el scanner se monta una vez: el ref garantiza que siempre use los handlers del render más reciente
  const scanRef = useRef(handleScan);
  useEffect(() => {
    scanRef.current = handleScan;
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
            scanRef.current(scan.value);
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

  const envLabel = env.environment.charAt(0).toUpperCase() + env.environment.slice(1);

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark} />
          <View>
            <Text style={styles.appTitle}>FACE Attendance</Text>
            <Text style={styles.appSubtitle}>Sistema de asistencia — kiosk</Text>
          </View>
        </View>

        <View style={styles.deviceStatusRow}>
          <View style={styles.devicePill}>
            <View style={[styles.deviceDot, provisioned ? styles.dotOn : styles.dotOff]} />
            <Text style={styles.deviceLabel} testID="device-key-status">
              {provisioned ? 'device key provisioned' : 'device key pending'}
            </Text>
          </View>
          <View style={styles.pendingBadge}>
            <Text style={styles.pendingText} testID="pending-count">
              pendientes: {pendingCount === null ? '…' : pendingCount}
            </Text>
          </View>
        </View>
      </View>

      {scanner && !permission?.granted && (
        <TouchableOpacity
          testID="grant-camera"
          style={styles.grantBtn}
          onPress={() => void requestPermission()}
        >
          <Text style={styles.grantBtnText}>
            {permission && !permission.canAskAgain
              ? 'Cámara bloqueada — habilítela en Ajustes'
              : 'Permitir cámara para escanear'}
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
            <Text style={styles.cameraHintText}>
              {!provisioned ? 'Apunte a la QR de la API Key' : 'Apunte la credencial a la cámara'}
            </Text>
          </View>
        </View>
      )}

      {!provisioned ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Registrar dispositivo</Text>
          <Text style={styles.cardHint}>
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
              onSubmitEditing={() => void onActivate()}
              returnKeyType="done"
            />
            <TouchableOpacity
              testID="activate"
              style={[styles.btnPrimary, (activating || !keyInput.trim()) && styles.btnDisabled]}
              onPress={() => void onActivate()}
              disabled={activating || !keyInput.trim()}
            >
              <Text style={styles.btnText}>{activating ? 'Activando…' : 'Activar'}</Text>
            </TouchableOpacity>
          </View>
          {provisionMsg && (
            <Text testID="provision-msg" style={styles.resultTextError}>
              {provisionMsg.text}
            </Text>
          )}
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Registrar asistencia</Text>
          <Text style={styles.cardHint}>
            Escanee la credencial o escriba el código del empleado
          </Text>

          <View style={styles.inputRow}>
            <TextInput
              testID="codigo-input"
              style={styles.input}
              value={codigo}
              onChangeText={setCodigo}
              autoCapitalize="characters"
              placeholder="Código de empleado"
              autoCorrect={false}
              onSubmitEditing={() => void submit(codigo, 'manual')}
              returnKeyType="done"
              maxLength={30}
            />
            <TouchableOpacity
              testID="submit"
              style={[styles.btnPrimary, submitting && styles.btnDisabled, !codigo.trim() && styles.btnDisabled]}
              onPress={() => void submit(codigo, 'manual')}
              disabled={submitting || !codigo.trim()}
            >
              <Text style={styles.btnText}>Registrar</Text>
            </TouchableOpacity>
          </View>
          {result?.kind === 'success' && (
            <View style={styles.resultCard}>
              <View style={styles.resultIconOk} />
              <Text style={styles.resultTextSuccess} testID="result-success">{result.text}</Text>
            </View>
          )}
          {result?.kind === 'error' && (
            <View style={styles.resultCard}>
              <View style={styles.resultIconErr} />
              <Text style={styles.resultTextError} testID="result-error">{result.text}</Text>
            </View>
          )}
        </View>
      )}

      <View style={styles.footer}>
        <TouchableOpacity
          testID="status-link"
          style={styles.btnFooter}
          onPress={() => router.push('/status')}
        >
          <Text style={styles.btnFooterText}>Estado de sincronización</Text>
        </TouchableOpacity>
        <View style={styles.envRow}>
          <Text style={styles.envText} testID="env-label">{envLabel}</Text>
          <Text style={styles.envDot} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  brandMark: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.accent,
    borderWidth: 1,
    borderColor: '#ffffff22',
  },
  appTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.5,
  },
  appSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  deviceStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 22,
  },
  devicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  deviceDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  dotOn: {
    backgroundColor: COLORS.accent,
  },
  dotOff: {
    backgroundColor: COLORS.warning,
  },
  deviceLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pendingText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 22,
    paddingVertical: 24,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 6,
  },
  cardHint: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginBottom: 20,
    lineHeight: 18,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#0d0d11',
    borderWidth: 1,
    borderColor: COLORS.border,
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  btnPrimary: {
    flex: 1,
    height: 56,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  btnDisabled: {
    backgroundColor: '#3a3a44',
    borderColor: COLORS.border,
    shadowOpacity: 0,
    elevation: 0,
  },
  btnText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: 0.2,
  },
  resultCard: {
    marginTop: 16,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultIconOk: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#064e3b',
    borderWidth: 1,
    borderColor: '#10b98144',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  resultIconErr: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#4c0519',
    borderWidth: 1,
    borderColor: '#ef444444',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  resultTextSuccess: {
    fontSize: 15,
    fontWeight: '700',
    color: '#a7f3d0',
    textAlign: 'center',
  },
  resultTextError: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fecaca',
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  envRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  envText: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  envDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.accent,
  },
  btnFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnFooterText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  cameraBox: {
    height: 220,
    marginHorizontal: 24,
    marginBottom: 18,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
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
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  grantBtn: {
    marginHorizontal: 24,
    marginBottom: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingVertical: 16,
    alignItems: 'center',
  },
  grantBtnText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },
});
