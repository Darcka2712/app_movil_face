# Fase 4 Status

## Done (unit-tested)
- [x] Employee cache download + offline findByCodigo
- [x] recordAttendance ENTRY/EXIT local rules + persist-before-confirm
- [x] HomeScreen manual credential → "Guardado en dispositivo"
- [x] StatusScreen Pendientes/Sincronizados/Requiere revisión + sync button
- [x] expo-sqlite + NetInfo durable swap (P6) — eventos duraderos en dispositivo real; Memory en entorno de pruebas
- [x] expo-camera install + Camera scanner adapter (P6) — ingest real en dispositivo con expo-camera ^15

## Open (need device/backend)
- [ ] expo run:android + tablet smoke (P6, RUNBOOK_ANDROID.md — necesita JDK 17 + Android SDK)
- [ ] Live sync against real backend (SingleEventTransport; backend `mezclas` tiene `/device/sync` listo tras migración 322, pendiente desplegar en backend original)
- [ ] Stress: 100 events offline + force close + restart (necesita durable SQLite en tablet real)
- [ ] Kiosk Lock Task / MDM provisioning
- [ ] HID reader strategy
