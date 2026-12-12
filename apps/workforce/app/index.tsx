import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

declare global { interface Window { _wedgeTimer?: ReturnType<typeof setTimeout>; } }
import { StyleSheet, Text, View, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { HttpError, NetworkError } from '@face/api-client';
import { provisionDeviceKey, type ProvisionStatus } from '@face/auth';
import { getDeviceKeyProvisioned, subscribeDeviceKey, getHttpClient, getCredentials, setDeviceKeyCache, whenDeviceKeyReady, subscribeBootstrapped, getBootstrapped } from '../src/config/client';
import { isSessionValid, loadSession, saveSession, clearSession, type DeviceSession } from '../src/config/deviceSession';
import { classifyDeviceError } from '../src/config/deviceError';
import { validarUltimaCaptura } from '../src/config/ultimaCaptura';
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
import { getWorkforceDb } from '../src/config/offline';
import {
  EmployeeCache,
  syncEmployeeCache,
} from '@face/offline-sync';
import { ProductionQueue } from '../src/modules/production/services/productionQueue';
import { CatalogCache } from '../src/modules/production/services/catalogCache';
import { drainProduction } from '../src/modules/production/services/sync';
import { evaluateCapture } from '../src/modules/production/services/captureFlow';
import { resuelveModos, type ModoCaptura } from '../src/config/modos';
import { resolveLectorMode, type LectorPermitido, type LectorModo } from '../src/config/lector';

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
  const bootstrapped = useSyncExternalStore(
    subscribeBootstrapped,
    getBootstrapped,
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
  const [pendientes, setPendientes] = useState<number | null>(null);
  const [sincronizando, setSincronizando] = useState(false);
  const [modo, setModo] = useState<ModoCaptura>('asistencia');
  const [actualizandoEmpleados, setActualizandoEmpleados] = useState(false);
  const [empMsg, setEmpMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  // ——— cámara ———
  const [scanner, setScanner] = useState<CameraScannerService | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [attManual, setAttManual] = useState(false);
  const [prodModo, setProdModo] = useState<'scan' | 'manual'>('scan');
  const [qtyConfigVisible, setQtyConfigVisible] = useState(false);
  const [cantidadPorEscaneo, setCantidadPorEscaneo] = useState(1);
  const [lectoresPermitidos, setLectoresPermitidos] = useState<LectorPermitido | null>(null);
  const [lectorModo, setLectorModo] = useState<LectorModo | null>(null);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [confirmDesactivar, setConfirmDesactivar] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [cfgMsg, setCfgMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [sesion, setSesion] = useState<DeviceSession | null>(null);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginCargando, setLoginCargando] = useState(false);
  const [loginMsg, setLoginMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  // estado de activación con el backend (chip en login): pending → ok | offline
  const [deviceAuth, setDeviceAuth] = useState<'pending' | 'ok' | 'offline'>('pending');

  const api = createProductionApi(getHttpClient());
  const attApi = createAttendanceApi(getHttpClient());
  const secciones = resuelveModos(tipoRegistro, modo);
  const esAsistencia = tipoRegistro === 'asistencia' || tipoRegistro === 'ambos';
  const esProduccion = tipoRegistro === 'produccion' || tipoRegistro === 'ambos';
  const verAsistencia = secciones.verAsistencia && esAsistencia;
  const verProduccion = secciones.verProduccion && esProduccion;
  const lectorActivo = provisioned
    ? resolveLectorMode(lectoresPermitidos, lectorModo)
    : 'camara'; // la pantalla de activación SIEMPRE necesita la cámara (QR de la key)
  const sesionValida = isSessionValid(sesion);
  // banner visible junto a la cámara: prioriza el resultado del escaneo
  const feedback = attMsg ?? msg ?? cfgMsg ?? loginMsg ?? empMsg;

  // enfocar campo código al entrar en modo colectora (wedge)
  useEffect(() => {
    if (lectorActivo === 'colectora' && codigoInputRef.current) {
      codigoInputRef.current.focus();
    }
  }, [lectorActivo]);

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

  // despacho único de una lectura (cámara o wedge de colectora):
  // asistencia → registro automático; producción scan → N cajas; manual → envía el form
  const dispatchScan = (value: string) => {
    if (verProduccion && prodModo === 'scan') {
      void onEscanear(value);
      return;
    }
    if (verProduccion && prodModo === 'manual') {
      if (value) setCodigo(value);
      void onEnviar(value);
      return;
    }
    if (verAsistencia) {
      setCodigo(value);
      void onMarcarAsistencia(value);
      return;
    }
    setCodigo(value);
  };

  // misma cámara en ambos estados: sin key → QR de activación;
  // con key y SIN sesión vigente → se ignora (la captura está bloqueada);
  // con sesión → dispatchScan
  const handleScan = (value: string) => {
    if (!provisioned) {
      void activate(value);
      return;
    }
    if (!isSessionValid(sesion)) return;
    dispatchScan(value);
  };
  const scanRef = useRef(handleScan);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const codigoInputRef = useRef<any>(null);
  useEffect(() => {
    scanRef.current = handleScan;
  });

  // el banner se auto-limpia para no dejar resultados viejos en pantalla
  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => {
      if (attMsg) setAttMsg(null);
      else if (msg) setMsg(null);
      else if (cfgMsg) setCfgMsg(null);
      else if (loginMsg) setLoginMsg(null);
      else setEmpMsg(null);
    }, 4000);
    return () => clearTimeout(t);
  }, [feedback, attMsg, msg, cfgMsg, loginMsg, empMsg]);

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

  // sesión de operador: espera al bootstrap de SecureStore (si no, lee memoria vacía)
  useEffect(() => {
    let active = true;
    void (async () => {
      await whenDeviceKeyReady();
      if (!active) return;
      const s = await loadSession(getCredentials());
      if (active) setSesion(s);
    })();
    return () => {
      active = false;
    };
  }, []);

  // re-render periódico: si el token expira con la app abierta, la UI cambia a login
  const [, setSesionTick] = useState(0);
  useEffect(() => {
    if (!sesion) return;
    const id = setInterval(() => setSesionTick((t) => t + 1), 60_000);
    return () => clearInterval(id);
  }, [sesion]);

  // F2: precargar el último operador al entrar a login (nunca la contraseña)
  useEffect(() => {
    if (!provisioned || sesionValida) return;
    let active = true;
    void (async () => {
      try {
        const db = await getWorkforceDb();
        const ultimo = await new CatalogCache(db).get<string>('ultimo_usuario_login');
        if (active && ultimo) setLoginUser((prev) => prev || ultimo);
      } catch {
        // sin caché el campo queda vacío
      }
    })();
    return () => {
      active = false;
    };
  }, [provisioned, sesionValida]);

  // drenaje periódico de la cola: sin botón de sync en la pantalla de login
  // los eventos siguen fluyendo (reemplaza el manual cuando no hay sesión)
  useEffect(() => {
    if (!provisioned) return;
    const id = setInterval(() => {
      void (async () => {
        try {
          const db = await getWorkforceDb();
          await drainProduction(db);
          const pend = await new ProductionQueue(db).pendingCount();
          setPendientes(pend);
        } catch {
          // sin red: se reintenta en el próximo tick (60s)
        }
      })();
    }, 60_000);
    return () => clearInterval(id);
  }, [provisioned]);

  // bootstrap post-activación: info + catálogos + empleados + drenaje de cola
  useEffect(() => {
    if (!provisioned) return;
    let active = true;
    void (async () => {
      const db = await getWorkforceDb();
      if (!active) return;
      setPendientes(await new ProductionQueue(db).pendingCount());
      const qtyGuardada = await new CatalogCache(db).get<number>('cantidad_por_escaneo');
      if (active && typeof qtyGuardada === 'number' && qtyGuardada > 0) {
        setCantidadPorEscaneo(qtyGuardada);
      }
      const permisoCache = await new CatalogCache(db).get<LectorPermitido>('lectores_permitidos');
      if (active && permisoCache) setLectoresPermitidos(permisoCache);
      const modoCache = await new CatalogCache(db).get<LectorModo>('lector_modo');
      if (active && modoCache) setLectorModo(modoCache);
      // F1: restaurar la última captura (cascada ya armada al abrir Producción)
      const restaurarUltimaCaptura = async (areas: number[]) => {
        try {
          const ultima = await new CatalogCache(db).get<unknown>('ultima_captura_produccion');
          if (!active) return;
          const v = validarUltimaCaptura(ultima, areas);
          if (v) {
            setIdArea(v.idArea);
            setIdSector(v.idSector);
            if (v.idCultivo != null) setIdCultivo(v.idCultivo);
            setIdItem(v.idItem);
          }
        } catch {
          // sin capturas previas la cascada empieza vacía
        }
      };
      try {
        const info = await getHttpClient().get<{
          tipo_registro: string;
          lectores_permitidos?: LectorPermitido;
          asignaciones: Array<{ tipo: string; id: number }>;
        }>('/device/info', { device: true });
        if (!active) return;
        setTipoRegistro(info.tipo_registro);
        if (info.lectores_permitidos) {
          setLectoresPermitidos(info.lectores_permitidos);
          await new CatalogCache(db).set('lectores_permitidos', info.lectores_permitidos);
        }
        const prodAreas = info.asignaciones
          .filter(a => a.tipo === 'area_produccion')
          .map(a => a.id);
        setAreas(prodAreas);
        if (prodAreas.length === 1) setIdArea(prodAreas[0]);
        await restaurarUltimaCaptura(prodAreas);
        await new CatalogCache(db).set('info', info);

        const listItems = await api.listItems();
        if (active) setItems(listItems);
        await new CatalogCache(db).set('items', listItems);

        await syncEmployeeCache(getHttpClient(), db);
        const listEmpleados = await attApi.listEmpleados();
        if (active) setEmpleados(listEmpleados);

        // drenaje de eventos previos (boot = primer intento de sync)
        await drainProduction(db);
        if (active) setPendientes(await new ProductionQueue(db).pendingCount());
        if (active) setDeviceAuth('ok');
      } catch (err) {
        const kind = classifyDeviceError(err);
        if (kind === 'invalid_key') {
          // key revocada/inválida en el backend: volver a activación (solo401, nunca red)
          try {
            await getCredentials().clearDeviceKey();
          } catch {
            // sin SecureStore la key ya estaba en memoria
          }
          setDeviceKeyCache(null);
          setMsg({ kind: 'error', text: 'La key fue revocada por administración — reactive el dispositivo' });
          return;
        }
        if (kind === 'network' && active) setDeviceAuth('offline');
        // fallback local: la causa real puede ser red, backend caído o key inválida
        const cache = new CatalogCache(db);
        const cachedInfo = await cache.get<{ tipo_registro: string; asignaciones: Array<{ tipo: string; id: number }> }>('info');
        if (active && cachedInfo) {
          setTipoRegistro(cachedInfo.tipo_registro);
          const prodAreas = cachedInfo.asignaciones
            .filter(a => a.tipo === 'area_produccion')
            .map(a => a.id);
          setAreas(prodAreas);
          if (prodAreas.length === 1) setIdArea(prodAreas[0]);
          await restaurarUltimaCaptura(prodAreas);
        }
        const cachedItems = await cache.get<ItemRef[]>('items');
        if (active && cachedItems) setItems(cachedItems);
        const cachedEmpleados = await new EmployeeCache(db).listAll();
        if (active && cachedEmpleados.length > 0) setEmpleados(cachedEmpleados);
        if (active) {
          if (kind === 'network') {
            setMsg({ kind: 'error', text: 'Sin conexión — trabajando con datos locales' });
          } else if (err instanceof HttpError) {
            // el backend ya manda mensajes en español (p.ej. licencia/módulo)
            setMsg({ kind: 'error', text: `Error del servidor (${err.status}): ${err.message}` });
          } else {
            setMsg({ kind: 'error', text: 'No se pudo conectar — trabajando con datos locales' });
          }
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [provisioned]);

  // área → sectores (red primero, caché como respaldo)
  useEffect(() => {
    if (!provisioned || idArea == null) return;
    let active = true;
    setIdSector(null);
    setCultivos([]);
    setIdCultivo(null);
    void (async () => {
      const db = await getWorkforceDb();
      try {
        const list = await api.listSectores(idArea);
        if (active) setSectores(list);
        await new CatalogCache(db).set(`sectores:${idArea}`, list);
      } catch {
        const cached = await new CatalogCache(db).get<SectorRef[]>(`sectores:${idArea}`);
        if (active && cached) setSectores(cached);
      }
    })();
    return () => {
      active = false;
    };
  }, [provisioned, idArea]);

  // sector → cultivos (D5: la lista decide si el paso existe; red → caché)
  useEffect(() => {
    if (!provisioned || idSector == null) return;
    let active = true;
    setIdCultivo(null);
    void (async () => {
      const db = await getWorkforceDb();
      try {
        const list = await api.listCultivos(idSector);
        if (active) setCultivos(list);
        await new CatalogCache(db).set(`cultivos:${idSector}`, list);
      } catch {
        const cached = await new CatalogCache(db).get<CultivoRef[]>(`cultivos:${idSector}`);
        if (active && cached) setCultivos(cached);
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

  // codOverride: el escaneo llama con el código leído (el estado `codigo` aún no se actualizó)
  const onMarcarAsistencia = async (codOverride?: string) => {
    const cod = (codOverride ?? codigo).trim();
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
      let message: string;
      if (err instanceof NetworkError) {
        message = 'Sin conexión — no se pudo registrar la asistencia';
      } else if (err instanceof HttpError) {
        message =
          err.status === 404
            ? 'Empleado no encontrado — verifique el código o toque "Actualizar"'
            : err.status === 409
              ? err.message
              : `Error del servidor (${err.status}): ${err.message}`;
      } else if (err instanceof Error && err.message) {
        message = err.message;
      } else {
        message = 'No se pudo registrar — intente de nuevo';
      }
      setAttMsg({ kind: 'error', text: message });
    } finally {
      setMarcando(false);
    }
  };

  // encolado compartido: manual (cantidad escrita) y escaneo (cantidad por lectura)
  const encolarCaptura = async (estado: typeof flowState) => {
    const db = await getWorkforceDb();
    const empleado = await new EmployeeCache(db).findByCodigo(estado.codigo.trim());
    const gate = evaluateCapture(estado.codigo, empleado);
    if (!gate.ok) {
      setMsg({ kind: 'error', text: gate.message });
      return;
    }
    // UUID v4 (RFC4122) compatible RN — backend valida z.string().uuid()
    const eventId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
    await new ProductionQueue(db).enqueue({
      eventId,
      codigo: estado.codigo.trim(),
      idSector: estado.idSector ?? 0,
      idCultivo: estado.idCultivo,
      idItem: estado.idItem ?? 0,
      cantidad: estado.cantidad,
      occurredAt: new Date().toISOString(),
    });
    // F1: recordar la cascada del evento para restaurarla en el próximo arranque
    if (estado.idArea && estado.idSector && estado.idItem) {
      await new CatalogCache(db).set('ultima_captura_produccion', {
        idArea: estado.idArea,
        idSector: estado.idSector,
        idCultivo: estado.idCultivo ?? null,
        idItem: estado.idItem,
      });
    }
    setMsg({ kind: 'ok', text: 'Guardado en dispositivo — pendiente de sincronización' });

    const res = await drainProduction(db);
    const pend = await new ProductionQueue(db).pendingCount();
    setPendientes(pend);
    if (res.synced > 0 || res.rejected > 0) {
      setMsg(
        res.rejected > 0
          ? { kind: 'error', text: `Sincronizado ${res.synced} — ${res.rejected} rechazado(s), revise Estado` }
          : { kind: 'ok', text: `Sincronizado ✓ (${res.synced})` },
      );
    }
  };

  const onEscanear = async (cod: string) => {
    if (sending) return;
    const estadoScan = { ...flowState, codigo: cod, cantidad: cantidadPorEscaneo };
    if (!puedeEnviar(estadoScan)) {
      setMsg({ kind: 'error', text: mensajeFalta(estadoScan) ?? 'Complete la cascada antes de escanear' });
      return;
    }
    setSending(true);
    try {
      await encolarCaptura(estadoScan);
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'No se pudo guardar' });
    } finally {
      setSending(false);
    }
  };

  const onEnviar = async (codOverride?: string) => {
    // codOverride: escaneo/wedge envía el código leído sin esperar el re-render de `codigo`
    const estado = codOverride != null ? { ...flowState, codigo: codOverride } : flowState;
    if (sending || idSector == null || idItem == null) return;
    if (!puedeEnviar(estado)) {
      setMsg({ kind: 'error', text: mensajeFalta(estado) ?? 'Complete la cascada antes de registrar' });
      return;
    }
    setSending(true);
    try {
      await encolarCaptura(estado);
      // F1: la cascada SE MANTIENE (área/sector/cultivo/item) — solo se limpia
      // lo que es por-evento: cantidad y código del empleado
      setCantidad('');
      setCodigo('');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo guardar — intente de nuevo';
      setMsg({ kind: 'error', text: message });
    } finally {
      setSending(false);
    }
  };

  const onGuardarCantidad = async (valor: string) => {
    const n = Math.max(1, Number(valor.replace(/[^0-9]/g, '')) || 1);
    setCantidadPorEscaneo(n);
    try {
      const db = await getWorkforceDb();
      await new CatalogCache(db).set('cantidad_por_escaneo', n);
    } catch {
      // sin BD la configuración vive en memoria esta sesión
    }
  };

  const onElegirLector = async (m: LectorModo) => {
    setLectorModo(m);
    setCfgMsg(null);
    try {
      const db = await getWorkforceDb();
      await new CatalogCache(db).set('lector_modo', m);
    } catch {
      // sin BD la preferencia vive en memoria esta sesión
    }
  };

  const onCerrarSesion = async () => {
    if (!confirmLogout) {
      setConfirmLogout(true);
      setConfirmDesactivar(false);
      setConfirmClear(false);
      return;
    }
    try {
      if (sesion) {
        try {
          // sin red el cierre local basta; la fila backend queda abierta hasta el próximo logout con red
          await getHttpClient().post('/device/sesion/logout', { token: sesion.token }, { device: true });
        } catch {
          // offline: cierre local únicamente
        }
      }
      await clearSession(getCredentials());
      setSesion(null);
      setSettingsVisible(false);
      setConfirmLogout(false);
      setCfgMsg(null);
    } catch {
      setCfgMsg({ kind: 'error', text: 'No se pudo cerrar la sesión' });
    }
  };

  // la key del device (capa 1) NO se toca en el cierre de sesión de usuario
  const onDesactivarDispositivo = async () => {
    if (!confirmDesactivar) {
      setConfirmDesactivar(true);
      setConfirmLogout(false);
      setConfirmClear(false);
      return;
    }
    try {
      await getCredentials().clearDeviceKey();
      setDeviceKeyCache(null);
      setSettingsVisible(false);
      setConfirmDesactivar(false);
    } catch {
      setCfgMsg({ kind: 'error', text: 'No se pudo desactivar — intente de nuevo' });
    }
  };

  const onIniciarSesion = async () => {
    if (loginCargando || !loginUser.trim() || !loginPass) return;
    setLoginCargando(true);
    setLoginMsg(null);
    try {
      const r = await getHttpClient().post<{ token: string; exp: number; nombre: string }>(
        '/device/sesion',
        { user: loginUser.trim(), password: loginPass },
        // sin X-Device-Key el backend responde 403 CSRF (exención de /device/* depende de la key)
        { device: true },
      );
      await saveSession(getCredentials(), r.token, r.nombre);
      // F2: recordar el último operador (solo el usuario, nunca la contraseña)
      try {
        const db = await getWorkforceDb();
        await new CatalogCache(db).set('ultimo_usuario_login', loginUser.trim());
      } catch {
        // sin caché no se recuerda — el operador lo vuelve a teclear
      }
      setSesion({ token: r.token, exp: r.exp, nombre: r.nombre });
      setLoginUser('');
      setLoginPass('');
    } catch (err) {
      if (classifyDeviceError(err) === 'invalid_key' && err instanceof HttpError && err.message.includes('API key')) {
        // key revocada mientras estaba en login: volver a activación (no es error de contraseña)
        try {
          await getCredentials().clearDeviceKey();
        } catch {
          // sin SecureStore la key ya estaba en memoria
        }
        setDeviceKeyCache(null);
        setMsg({ kind: 'error', text: 'La key fue revocada por administración — reactive el dispositivo' });
        return;
      }
      if (err instanceof NetworkError) {
        setLoginMsg({ kind: 'error', text: 'Sin conexión — no se pudo iniciar sesión' });
      } else if (err instanceof HttpError) {
        setLoginMsg({
          kind: 'error',
          text:
            err.status === 401
              ? 'Usuario o contraseña incorrectos'
              : err.status === 403
                ? 'Su usuario no pertenece a esta empresa'
                : `Error del servidor (${err.status}): ${err.message}`,
        });
      } else {
        setLoginMsg({ kind: 'error', text: 'No se pudo iniciar sesión — intente de nuevo' });
      }
    } finally {
      setLoginCargando(false);
    }
  };

  const onLimpiarCache = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setConfirmLogout(false);
      setConfirmDesactivar(false);
      return;
    }
    try {
      const db = await getWorkforceDb();
      const borrados = await new EmployeeCache(db).clear();
      await new CatalogCache(db).clear([
        'info',
        'lectores_permitidos',
        'lector_modo',
        'cantidad_por_escaneo',
      ]);
      setEmpleados([]);
      setPendientes(await new ProductionQueue(db).pendingCount());
      setCfgMsg({ kind: 'ok', text: `Caché limpia (${borrados} empleados) — toque el botón "Actualizar"` });
    } catch {
      setCfgMsg({ kind: 'error', text: 'No se pudo limpiar la caché' });
    } finally {
      setConfirmClear(false);
    }
  };

  const onSincronizar = async () => {
    if (sincronizando) return;
    setSincronizando(true);
    try {
      const db = await getWorkforceDb();
      const res = await drainProduction(db);
      const pend = await new ProductionQueue(db).pendingCount();
      setPendientes(pend);
      if (res.synced === 0 && res.rejected === 0 && res.failed > 0) {
        setMsg({ kind: 'error', text: 'Sin conexión — los eventos quedaron pendientes' });
      } else if (res.rejected > 0) {
        setMsg({ kind: 'error', text: `Sincronizado ${res.synced} — ${res.rejected} rechazado(s), revise Estado` });
      } else {
        setMsg({ kind: 'ok', text: `Sincronizado ✓ (${res.synced} eventos)` });
      }
    } catch {
      setMsg({ kind: 'error', text: 'Error al sincronizar — intente de nuevo' });
    } finally {
      setSincronizando(false);
    }
  };

  const onActualizarEmpleados = async () => {
    if (actualizandoEmpleados) return;
    setActualizandoEmpleados(true);
    try {
      const db = await getWorkforceDb();
      await syncEmployeeCache(getHttpClient(), db);
      const all = await new EmployeeCache(db).listAll();
      setEmpleados(all);
      setEmpMsg({ kind: 'ok', text: `${all.length} empleados actualizados` });
    } catch {
      setEmpMsg({ kind: 'error', text: 'Sin conexión — no se pudo actualizar (se conserva la caché)' });
    } finally {
      setActualizandoEmpleados(false);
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

  // Árbol único: el CameraView no se desmonta al pasar de activación a sesión
  // (en Android el remount inmediato deja el preview negro por la cámara anterior).
  // cold start: hasta hidratar SecureStore no se pinta ninguna rama
  // (evita el parpadeo de "Registrar dispositivo" con la key ya guardada)
  if (!bootstrapped) {
    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.title}>FACE Workforce</Text>
          <Text style={styles.subtitle}>Cargando…</Text>
        </View>
      </View>
    );
  }

  // La cámara va antes del selector para que inserting info no cambie su índice.
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        {provisioned && sesionValida && (
          <TouchableOpacity
            testID="settings-toggle"
            style={styles.gear}
            onPress={() => {
              setSettingsVisible((v) => !v);
              setConfirmLogout(false);
              setConfirmDesactivar(false);
              setConfirmClear(false);
              setCfgMsg(null);
            }}
          >
            <Text style={styles.gearText}>⚙</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.title}>FACE Workforce</Text>
        <Text style={styles.subtitle}>
          {!provisioned
            ? 'Registrar dispositivo'
            : secciones.mostrarSelector
              ? 'Asistencia y Producción'
              : esProduccion
                ? 'Captura de producción'
                : 'Asistencia'}
        </Text>

        {/* cámara solo en activación y en el área de trabajo — en login queda
            APAGADA (unmount = hardware liberado) y se reenciende al iniciar sesión */}
        {lectorActivo === 'camara' && (!provisioned || sesionValida) && cameraBlocks}

        {feedback && (
          <View
            style={[styles.banner, feedback.kind === 'ok' ? styles.bannerOk : styles.bannerErr]}
            testID="feedback-banner"
          >
            <Text style={styles.bannerText}>{feedback.text}</Text>
          </View>
        )}

        {/* selector de modo: solo en el área de trabajo (nada de tareas en login) */}
        {secciones.mostrarSelector && sesionValida && (
          <View style={styles.segment} testID="modo-selector">
            {(['asistencia', 'produccion'] as const).map((m) => (
              <TouchableOpacity
                key={m}
                testID={`modo-${m}`}
                style={[styles.segmentBtn, modo === m && styles.segmentBtnOn]}
                onPress={() => setModo(m)}
              >
                <Text style={[styles.segmentText, modo === m && styles.segmentTextOn]}>
                  {m === 'asistencia' ? 'Asistencia' : 'Producción'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {!provisioned ? (
        <View style={styles.body}>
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
      ) : (
      <ScrollView
        contentContainerStyle={
          sesionValida
            ? [styles.container, styles.scrollContent]
            : [styles.container, styles.loginCenter]
        }
      >
      {settingsVisible && sesionValida && (
        <View style={styles.card} testID="settings-card">
          <Text style={styles.step}>Configuraciones</Text>

          <Text style={styles.hint}>Tipo de lector</Text>
          {lectoresPermitidos === 'ambos' ? (
            <View style={styles.miniToggle}>
              <TouchableOpacity
                testID="lector-camara"
                style={[styles.miniBtn, lectorActivo === 'camara' && styles.miniBtnOn]}
                onPress={() => void onElegirLector('camara')}
              >
                <Text style={[styles.miniText, lectorActivo === 'camara' && styles.miniTextOn]}>
                  Cámara
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="lector-colectora"
                style={[styles.miniBtn, lectorActivo === 'colectora' && styles.miniBtnOn]}
                onPress={() => void onElegirLector('colectora')}
              >
                <Text style={[styles.miniText, lectorActivo === 'colectora' && styles.miniTextOn]}>
                  Colectora
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text style={styles.hint}>
              {lectoresPermitidos === null
                ? 'Cámara (sin permiso del backend — se actualizará al conectar)'
                : `Solo ${lectoresPermitidos === 'colectora' ? 'colectora' : 'cámara'} (asignado por administración)`}
            </Text>
          )}

          {sesion && (
            <TouchableOpacity
              testID="logout"
              style={[styles.btnPrimary, confirmLogout && styles.btnDanger]}
              onPress={() => void onCerrarSesion()}
            >
              <Text style={styles.btnText}>
                {confirmLogout ? 'Confirmar — cerrar sesión' : 'Cerrar sesión'}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            testID="deprovision"
            style={[styles.btnPrimary, confirmDesactivar && styles.btnDanger]}
            onPress={() => void onDesactivarDispositivo()}
          >
            <Text style={styles.btnText}>
              {confirmDesactivar ? 'Confirmar — desactivar (borra la key)' : 'Desactivar dispositivo'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            testID="clear-cache"
            style={[styles.btnPrimary, confirmClear && styles.btnDanger]}
            onPress={() => void onLimpiarCache()}
          >
            <Text style={styles.btnText}>
              {confirmClear ? 'Confirmar — limpiar caché (cola intacta)' : 'Limpiar caché'}
            </Text>
          </TouchableOpacity>

          {cfgMsg && (
            <Text testID="cfg-msg" style={cfgMsg.kind === 'ok' ? styles.ok : styles.error}>
              {cfgMsg.text}
            </Text>
          )}
        </View>
      )}

      {!sesionValida && (
        <View style={styles.card} testID="login-card">
          {/* estado de activación con el backend (no confundir con sync de datos) */}
          {deviceAuth === 'ok' && (
            <Text testID="device-auth-status" style={styles.ok}>
              ✓ Dispositivo activado con el backend
            </Text>
          )}
          {deviceAuth === 'offline' && (
            <Text testID="device-auth-status" style={styles.hint}>
              Sin conexión — verá datos locales
            </Text>
          )}
          <Text style={styles.hint}>
            Su usuario operará este dispositivo.
          </Text>
          <View style={styles.inputRow}>
            <TextInput
              testID="login-user"
              style={styles.input}
              value={loginUser}
              onChangeText={setLoginUser}
              placeholder="Usuario"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={50}
            />
          </View>
          <View style={styles.inputRow}>
            <TextInput
              testID="login-pass"
              style={styles.input}
              value={loginPass}
              onChangeText={setLoginPass}
              placeholder="Contraseña"
              secureTextEntry
              maxLength={100}
              onSubmitEditing={() => void onIniciarSesion()}
              returnKeyType="done"
            />
          </View>
          <TouchableOpacity
            testID="login-submit"
            style={[
              styles.btnPrimary,
              (loginCargando || !loginUser.trim() || !loginPass) && styles.btnDisabled,
            ]}
            onPress={() => void onIniciarSesion()}
            disabled={loginCargando || !loginUser.trim() || !loginPass}
          >
            <Text style={styles.btnText}>{loginCargando ? 'Entrando…' : 'Iniciar sesión'}</Text>
          </TouchableOpacity>
          {loginMsg && (
            <Text testID="login-msg" style={loginMsg.kind === 'ok' ? styles.ok : styles.error}>
              {loginMsg.text}
            </Text>
          )}
        </View>
      )}

      {/* estado + botón de sincronización: visibles también en login (pedido) */}
      <View style={styles.card} testID="pendientes-card">
        <View style={styles.stepRow}>
          <Text style={styles.step}>Estado de sincronización</Text>
          <Text style={[styles.chip, styles.chipOn]} testID="pendientes-count">
            {pendientes === null ? '…' : `pendientes: ${pendientes}`}
          </Text>
        </View>
        <TouchableOpacity
          testID="sincronizar"
          style={[styles.btnPrimary, sincronizando && styles.btnDisabled]}
          onPress={() => void onSincronizar()}
          disabled={sincronizando}
        >
          <Text style={styles.btnText}>{sincronizando ? 'Sincronizando…' : 'Sincronizar ahora'}</Text>
        </TouchableOpacity>
        {msg && (
          <Text testID="sync-msg" style={msg.kind === 'ok' ? styles.ok : styles.error}>
            {msg.text}
          </Text>
        )}
      </View>

      {sesionValida && (
      <>
      <View style={styles.card}>
        <Text style={styles.step}>Empleado</Text>
        <View style={styles.inputRow}>
          <TextInput
            ref={codigoInputRef}
            testID="codigo-input"
            style={styles.input}
            value={codigo}
            onChangeText={(txt) => {
              setCodigo(txt);
              // fallback: algunos wedges no mandan Enter; detectar fin de ráfaga (300ms sin cambios)
              if (lectorActivo === 'colectora' && txt.length >= 4) {
                clearTimeout(window._wedgeTimer);
                window._wedgeTimer = setTimeout(() => {
                  if (codigoInputRef.current) codigoInputRef.current.blur(); // fuerza onSubmitEditing en algunos casos
                  dispatchScan(txt.trim());
                }, 300);
              }
            }}
            onKeyPress={(e: unknown) => { const ne = e as { nativeEvent?: { key?: string }; key?: string }; if (ne.nativeEvent?.key === 'Enter' || ne.key === 'Enter') dispatchScan(codigo.trim()); }}
            onSubmitEditing={(e) => void dispatchScan(e.nativeEvent.text.trim())}
            placeholder="Código empleado"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={30}
            returnKeyType="done"
            autoFocus={lectorActivo === 'colectora'}
          />
        </View>
        <View style={styles.stepRow}>
          <Text style={styles.hint} testID="empleados-count">
            {empleados.length === 0
              ? 'Sin empleados en caché'
              : `${empleados.length} empleados — ej. ${empleados.slice(0, 3).map((e) => e.codigo_empleado).join(', ')}`}
          </Text>
          <TouchableOpacity
            testID="actualizar-empleados"
            style={styles.btnSmall}
            onPress={() => void onActualizarEmpleados()}
            disabled={actualizandoEmpleados}
          >
            <Text style={styles.btnSmallText}>
              {actualizandoEmpleados ? '…' : 'Actualizar'}
            </Text>
          </TouchableOpacity>
        </View>
        {empMsg && (
          <Text testID="emp-msg" style={empMsg.kind === 'ok' ? styles.ok : styles.error}>
            {empMsg.text}
          </Text>
        )}
      </View>

      {verAsistencia && (
        <View style={styles.card}>
          <Text style={styles.step}>Asistencia con credencial</Text>
          {!attManual ? (
            <>
              <Text style={styles.hint}>
                Escanee la credencial del empleado con la cámara para registrar entrada o salida.
              </Text>
              <TouchableOpacity
                testID="att-manual-toggle"
                style={styles.linkBtn}
                onPress={() => setAttManual(true)}
              >
                <Text style={styles.link}>¿Sin cámara? Registrar asistencia manual</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.hint}>Use el campo Empleado (arriba) y marque la asistencia.</Text>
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
              <TouchableOpacity
                testID="att-manual-hide"
                style={styles.linkBtn}
                onPress={() => setAttManual(false)}
              >
                <Text style={styles.link}>Ocultar registro manual</Text>
              </TouchableOpacity>
            </>
          )}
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

      {verProduccion && areas.length === 0 && (
        <View style={styles.card}>
          <Text style={styles.error}>El device no tiene áreas de producción asignadas</Text>
        </View>
      )}

      {verProduccion && areas.length > 0 && (
        <View style={styles.card}>
          <View style={styles.stepRow}>
            <Text style={styles.step}>Producción</Text>
            <View style={styles.miniToggle} testID="prod-modo">
              {(['scan', 'manual'] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  testID={`prod-${m}`}
                  style={[styles.miniBtn, prodModo === m && styles.miniBtnOn]}
                  onPress={() => setProdModo(m)}
                >
                  <Text style={[styles.miniText, prodModo === m && styles.miniTextOn]}>
                    {m === 'scan' ? 'Escanear' : 'Manual'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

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

          {prodModo === 'scan' ? (
            <>
              <Text style={styles.hint} testID="scan-hint">
                Escanee la credencial: cada lectura registra {cantidadPorEscaneo} caja(s) con la selección actual.
              </Text>
              <TouchableOpacity
                testID="qty-toggle"
                style={styles.linkBtn}
                onPress={() => setQtyConfigVisible((v) => !v)}
              >
                <Text style={styles.link}>
                  {qtyConfigVisible ? 'Ocultar configuración' : '⋯ configurar cantidad por escaneo'}
                </Text>
              </TouchableOpacity>
              {qtyConfigVisible && (
                <View style={styles.qtyRow}>
                  <TextInput
                    testID="qty-input"
                    style={[styles.input, styles.inputCant]}
                    defaultValue={String(cantidadPorEscaneo)}
                    onEndEditing={(e) => void onGuardarCantidad(e.nativeEvent.text)}
                    keyboardType="numeric"
                    maxLength={4}
                  />
                  <Text style={styles.hint}>cajas por lectura</Text>
                </View>
              )}
              {sending && <Text style={styles.hint}>Guardando…</Text>}
            </>
          ) : (
            <>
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
                <Text style={styles.btnText}>{sending ? 'Guardando…' : 'Registrar producción'}</Text>
              </TouchableOpacity>
              {mensajeFalta(flowState) && (
                <Text style={styles.hint}>{mensajeFalta(flowState)}</Text>
              )}
            </>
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
      </>
      )}
      </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0a0a0c',
  },
  header: {
    alignItems: 'center',
    paddingTop: 24,
    paddingHorizontal: 24,
    paddingBottom: 4,
    gap: 14,
  },
  scrollContent: {
    flexGrow: 0,
    paddingTop: 10,
  },
  loginCenter: {
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    padding: 24,
    gap: 14,
  },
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
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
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
  segment: {
    flexDirection: 'row',
    backgroundColor: '#141419',
    borderWidth: 1,
    borderColor: '#262631',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentBtnOn: { backgroundColor: '#064e3b' },
  segmentText: { color: '#8a8a98', fontSize: 14, fontWeight: '700' },
  segmentTextOn: { color: '#a7f3d0' },
  btnSmall: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#262631',
    backgroundColor: '#0d0d11',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  btnSmallText: { color: '#e8e8ec', fontSize: 13, fontWeight: '600' },
  linkBtn: { paddingVertical: 6 },
  link: { color: '#10b981', fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
  miniToggle: {
    flexDirection: 'row',
    backgroundColor: '#0d0d11',
    borderWidth: 1,
    borderColor: '#262631',
    borderRadius: 9,
    padding: 3,
    gap: 3,
  },
  miniBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 7 },
  miniBtnOn: { backgroundColor: '#064e3b' },
  miniText: { color: '#8a8a98', fontSize: 12, fontWeight: '700' },
  miniTextOn: { color: '#a7f3d0' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  gear: {
    alignSelf: 'flex-end',
    padding: 8,
    borderRadius: 10,
    backgroundColor: '#141419',
    borderWidth: 1,
    borderColor: '#262631',
  },
  gearText: { fontSize: 18, color: '#e8e8ec' },
  btnDanger: {
    backgroundColor: '#7f1d1d',
    borderColor: '#b91c1c',
  },
  banner: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  bannerOk: {
    backgroundColor: '#064e3b',
    borderColor: '#10b981',
  },
  bannerErr: {
    backgroundColor: '#450a0a',
    borderColor: '#ef4444',
  },
  bannerText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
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
  ok: { color: '#a7f3d0', fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
