import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView } from 'react-native';
import {
  getDeviceKeyProvisioned,
  subscribeDeviceKey,
  whenDeviceKeyReady,
} from './src/modules/attendance/config/client';
import { getEnv } from './src/modules/attendance/config/env';
import { createCameraScanner } from './src/modules/attendance/scanner/createCameraScanner';
import { getKioskAttendanceRuntime } from './src/modules/attendance/services/attendanceRuntime';
import { resultMessage, successMessage } from './src/modules/attendance/services/resultMessages';
import { getKioskSyncRuntime } from './src/modules/attendance/services/syncRuntime';

type ResultState =
  | { kind: 'success'; text: string }
  | { kind: 'error'; text: string }
  | null;

const ENQUEUE_FALLBACK = 'No se pudo guardar — intente de nuevo';
const CAMERA_FORMATS = ['qr', 'code128', 'ean13'];
const SCAN_DEDUPE_MS = 1500;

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
  const [result, setResult] = useState<ResultState>(null);
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  const onSubmit = async () => {
    if (submitting || !codigo.trim()) return;
    setSubmitting(true);
    try {
      const runtime = await getKioskAttendanceRuntime();
      const outcome = await runtime.record(codigo);
      if (outcome.ok) {
        setResult({ kind: 'success', text: successMessage(outcome.eventType) });
        setCodigo('');
      } else {
        setResult({ kind: 'error', text: resultMessage(outcome.code) });
      }
    } catch {
      setResult({ kind: 'error', text: ENQUEUE_FALLBACK });
    } finally {
      setSubmitting(false);
    }
  };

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
            onSubmitEditing={() => void onSubmit()}
            returnKeyType="done"
            maxLength={30}
          />
          <TouchableOpacity
            testID="submit"
            style={[styles.btnPrimary, submitting && styles.btnDisabled, !codigo.trim() && styles.btnDisabled]}
            onPress={() => void onSubmit()}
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

      <View style={styles.footer}>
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
});
