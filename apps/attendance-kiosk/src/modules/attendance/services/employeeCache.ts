// Movido a @face/offline-sync (plan workforce-offline T2): re-export para que
// los imports del kiosk sigan funcionando sin cambios.
export {
  EmployeeCache,
  syncEmployeeCache,
  type EmployeeCacheEntry,
} from '@face/offline-sync';
