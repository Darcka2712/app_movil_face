import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { provisionDeviceKey, type ProvisionStatus } from '@face/auth';
import { getDeviceKeyProvisioned, subscribeDeviceKey, getHttpClient } from '../src/config/client';
import { workforceProvisionDeps } from '../src/config/provision';
import {
  createCameraScanner,
  type CameraScannerService,
} from '../src/modules/production/scanner/createCameraScanner';
import {
  createProductionApi,
  type CultivoRef,
  type ItemRef,
  type SectorRef,
} from '../src/modules/production/services/productionApi';
import { mensajeFalta, puedeEnviar } from '../src/modules/production/services/productionFlow';
import {
  accionParaEstado,
  createAttendanceApi,
  type EmpleadoMin,
} from '../src/modules/attendance/services/attendanceApi';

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
  // ——— activación ———
  const [keyInput, setKeyInput] = useState('');
  const [activating, setActivating] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  // ——— cascada de producción ———
  const [areas, setAreas] = useState<number[]>([]);
  const [idArea, setIdArea] = useState<number | null>(null);
  const [sectores, setSectores] = useState<SectorRef[]>([]);
  const [idSector, setIdSector] = useState<number | null>(null);
  const [cultivos, setCultivos] = useState<CultivoRef[]>([]);
  const [idCultivo, setIdCultivo] = useState<number | null>(null);
  const [items, setItems] = useState<ItemRef[]>([]);
  const [idItem, setIdItem] = useState<number | null>(null);
  const [cantidad, setCantidad] = useState('');
  const [codigo, setCodigo] = useState('');
  const [sending, setSending] = useState(false);
  const [tipoRegistro, setTipoRegistro] = useState('');
  const [empleados, setEmpleados] = useState<EmpleadoMin[]>([]);
  const [marcando, setMarcando] = useState(false);
  const [attMsg, setAttMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  // ——— cámara ———
  const [scanner, setScanner] = useState<CameraScannerService | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const api = createProductionApi(getHttpClient());
  const attApi = createAttendanceApi(getHttpClient());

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

  // misma cámara en ambos estados: sin key → QR de activación; con key → credencial del empleado
  const handleScan = (value: string) => {
    if (!provisioned) void activate(value);
    else setCodigo(value);
  };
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

  // bootstrap post-activación: áreas del device + catálogo de items
  useEffect(() => {
    if (!provisioned) return;
    let active = true;
    void (async () => {
      try {
        const info = await getHttpClient().get<{
          tipo_registro: string;
          asignaciones: Array<{ tipo: string; id: number }>;
        }>('/device/info', { device: true });
        if (!active) return;
        setTipoRegistro(info.tipo_registro);
        const prodAreas = info.asignaciones
          .filter(a => a.tipo === 'area_produccion')
          .map(a => a.id);
        setAreas(prodAreas);
        if (prodAreas.length === 1) setIdArea(prodAreas[0]);
        const listItems = await api.listItems();
        if (active) setItems(listItems);
        const listEmpleados = await attApi.listEmpleados();
        if (active) setEmpleados(listEmpleados);
      } catch {
        if (active) setMsg({ kind: 'error', text: 'No se pudo cargar la configuración del device' });
      }
    })();
    return () => {
      active = false;
    };
  }, [provisioned]);

  // área → sectores
  useEffect(() => {
    if (!provisioned || idArea == null) return;
    let active = true;
    setIdSector(null);
    setCultivos([]);
    setIdCultivo(null);
    void (async () => {
      try {
        const list = await api.listSectores(idArea);
        if (active) setSectores(list);
      } catch {
        if (active) setMsg({ kind: 'error', text: 'No se pudieron cargar los sectores' });
      }
    })();
    return () => {
      active = false;
    };
  }, [provisioned, idArea]);

  // sector → cultivos (D5: la lista decide si el paso existe)
  useEffect(() => {
    if (!provisioned || idSector == null) return;
    let active = true;
    setIdCultivo(null);
    void (async () => {
      try {
        const list = await api.listCultivos(idSector);
        if (active) setCultivos(list);
      } catch {
        if (active) setMsg({ kind: 'error', text: 'No se pudieron cargar los cultivos' });
      }
    })();
    return () => {
      active = false;
    };
  }, [provisioned, idSector]);

  const flowState = {
    codigo,
    idArea,
    idSector,
    cultivos,
    idCultivo,
    idItem,
    cantidad: Number(cantidad),
  };

  const onMarcarAsistencia = async () => {
    const cod = codigo.trim();
    if (marcando || !cod) return;
    setMarcando(true);
    try {
      const estado = await attApi.getEstado({ codigo: cod });
      const accion = accionParaEstado(estado.estado);
      if (!accion) {
        setAttMsg({ kind: 'error', text: 'El día de este empleado ya está cerrado' });
        return;
      }
      await attApi.registrar(accion, { codigo: cod });
      setAttMsg({
        kind: 'ok',
        text: accion === 'entrada' ? 'Entrada registrada' : 'Salida registrada',
      });
      setCodigo('');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo registrar — sin conexión';
      setAttMsg({ kind: 'error', text: message });
    } finally {
      setMarcando(false);
    }
  };

  const onEnviar = async () => {
    if (sending || !puedeEnviar(flowState) || idSector == null || idItem == null) return;
    setSending(true);
    try {
      const result = await api.submitProduction({
        codigo: codigo.trim(),
        idSector,
        idCultivo,
        idItem,
        cantidad: Number(cantidad),
      });
      setMsg({ kind: 'ok', text: `Producción #${result.id_produccion} registrada` });
      setIdSector(null);
      setCultivos([]);
      setIdCultivo(null);
      setIdItem(null);
      setCantidad('');
      setCodigo('');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al registrar producción';
      setMsg({ kind: 'error', text: message });
    } finally {
      setSending(false);
    }
  };

  const cameraBlocks = (
    <>
      {scanner && !permission?.granted && (
        <TouchableOpacity style={styles.grantBtn} onPress={() => void requestPermission()}>
          <Text style={styles.grantBtnText}>
            {permission && !permission.canAskAgain
              ? 'Cámara bloqueada — habilítela en Ajustes'
              : provisioned
                ? 'Permitir cámara para escanear credenciales'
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
            <Text style={styles.cameraHintText}>
              {provisioned ? 'Apunte la credencial del empleado' : 'Apunte a la QR de la API Key'}
            </Text>
          </View>
        </View>
      )}
    </>
  );

  if (!provisioned) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>FACE Workforce</Text>
        <Text style={styles.subtitle}>Registrar dispositivo</Text>
        {cameraBlocks}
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
          {msg?.kind === 'error' && (
            <Text testID="provision-msg" style={styles.error}>
              {msg.text}
            </Text>
          )}
        </View>
      </View>
    );
  }

  const esAsistencia = tipoRegistro === 'asistencia' || tipoRegistro === 'ambos';
  const esProduccion = tipoRegistro === 'produccion' || tipoRegistro === 'ambos';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>FACE Workforce</Text>
      <Text style={styles.subtitle}>
        {esAsistencia && esProduccion
          ? 'Asistencia y Producción'
          : esProduccion
            ? 'Captura de producción'
            : 'Asistencia'}
      </Text>
      {cameraBlocks}

      <View style={styles.card}>
        <Text style={styles.step}>Empleado</Text>
        <View style={styles.inputRow}>
          <TextInput
            testID="codigo-input"
            style={styles.input}
            value={codigo}
            onChangeText={setCodigo}
            placeholder="Código empleado"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={30}
          />
        </View>
        <Text style={styles.hint} testID="empleados-count">
          {empleados.length === 0
            ? 'Cargando empleados del device…'
            : `${empleados.length} empleados descargados — ej. ${empleados.slice(0, 3).map((e) => e.codigo_empleado).join(', ')}`}
        </Text>
      </View>

      {esAsistencia && (
        <View style={styles.card}>
          <Text style={styles.step}>Asistencia</Text>
          <TouchableOpacity
            testID="marcar-asistencia"
            style={[styles.btnPrimary, (marcando || !codigo.trim()) && styles.btnDisabled]}
            onPress={() => void onMarcarAsistencia()}
            disabled={marcando || !codigo.trim()}
          >
            <Text style={styles.btnText}>
              {marcando ? 'Registrando…' : 'Marcar asistencia'}
            </Text>
          </TouchableOpacity>
          {attMsg && (
            <Text testID="att-msg" style={attMsg.kind === 'ok' ? styles.ok : styles.error}>
              {attMsg.text}
            </Text>
          )}
          <Text style={styles.hint}>
            La asistencia viaja al instante al backend (entrada o salida según el día).
          </Text>
        </View>
      )}

      {esProduccion && areas.length === 0 && (
        <View style={styles.card}>
          <Text style={styles.error}>El device no tiene áreas de producción asignadas</Text>
        </View>
      )}

      {esProduccion && areas.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.step}>1. Área</Text>
          <View style={styles.chips}>
            {areas.map(id => (
              <TouchableOpacity
                key={id}
                testID={`area-${id}`}
                style={[styles.chip, idArea === id && styles.chipOn]}
                onPress={() => setIdArea(id)}
              >
                <Text style={[styles.chipText, idArea === id && styles.chipTextOn]}>Área {id}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.step}>2. Sector{sectores.length === 0 && idArea != null ? ' (sin sectores)' : ''}</Text>
          <View style={styles.chips}>
            {sectores.map(s => (
              <TouchableOpacity
                key={s.id_sector}
                testID={`sector-${s.id_sector}`}
                style={[styles.chip, idSector === s.id_sector && styles.chipOn]}
                onPress={() => setIdSector(s.id_sector)}
              >
                <Text style={[styles.chipText, idSector === s.id_sector && styles.chipTextOn]}>
                  {s.nombre_sector}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {idSector != null && cultivos.length > 0 && (
            <>
              <Text style={styles.step}>3. Cultivo</Text>
              <View style={styles.chips}>
                {cultivos.map(c => (
                  <TouchableOpacity
                    key={c.id_cultivo}
                    testID={`cultivo-${c.id_cultivo}`}
                    style={[styles.chip, idCultivo === c.id_cultivo && styles.chipOn]}
                    onPress={() => setIdCultivo(c.id_cultivo)}
                  >
                    <Text style={[styles.chipText, idCultivo === c.id_cultivo && styles.chipTextOn]}>
                      {c.nombre_cultivo}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          <Text style={styles.step}>4. Item de destajo</Text>
          <View style={styles.chips}>
            {items.map(i => (
              <TouchableOpacity
                key={i.id_item}
                testID={`item-${i.id_item}`}
                style={[styles.chip, idItem === i.id_item && styles.chipOn]}
                onPress={() => setIdItem(i.id_item)}
              >
                <Text style={[styles.chipText, idItem === i.id_item && styles.chipTextOn]}>
                  {i.nombre}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.step}>5. Cantidad</Text>
          <View style={styles.inputRow}>
            <TextInput
              testID="cantidad-input"
              style={[styles.input, styles.inputCant]}
              value={cantidad}
              onChangeText={setCantidad}
              placeholder="Cantidad"
              keyboardType="numeric"
              maxLength={10}
            />
          </View>

          <TouchableOpacity
            testID="enviar"
            style={[styles.btnPrimary, (!puedeEnviar(flowState) || sending) && styles.btnDisabled]}
            onPress={() => void onEnviar()}
            disabled={!puedeEnviar(flowState) || sending}
          >
            <Text style={styles.btnText}>{sending ? 'Enviando…' : 'Registrar producción'}</Text>
          </TouchableOpacity>
          {mensajeFalta(flowState) && (
            <Text style={styles.hint}>{mensajeFalta(flowState)}</Text>
          )}
          {msg && (
            <Text
              testID="prod-msg"
              style={msg.kind === 'ok' ? styles.ok : styles.error}
            >
              {msg.text}
            </Text>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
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
    height: 180,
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
    gap: 10,
  },
  hint: { color: '#8a8a98', fontSize: 13, lineHeight: 18 },
  step: { color: '#e8e8ec', fontSize: 14, fontWeight: '700', marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#262631',
    backgroundColor: '#0d0d11',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipOn: { backgroundColor: '#064e3b', borderColor: '#10b981' },
  chipText: { color: '#8a8a98', fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: '#a7f3d0' },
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
  inputCant: { flex: 0, width: 120 },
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
  ok: { color: '#a7f3d0', fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
