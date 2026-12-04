import type { HttpClient } from '@face/api-client';
import type { Database } from '@face/database';

export interface EmployeeCacheEntry {
  id_empleado: number;
  codigo_empleado: string;
  nombre: string;
  apellido_paterno: string;
  apellido_materno: string | null;
}

function normalizeCodigo(codigo: string): string {
  return codigo.trim().toUpperCase();
}

/**
 * Caché local de empleados para validación OFFLINE por código
 * (compartida: attendance-kiosk y workforce). Tabla `employees_cache`
 * (migración 001).
 */
export class EmployeeCache {
  constructor(private readonly db: Database) {}

  async refreshFromServer(employees: EmployeeCacheEntry[]): Promise<number> {
    const cachedAt = new Date().toISOString();
    await this.db.transaction(async () => {
      for (const emp of employees) {
        const existing = await this.db.select<Pick<EmployeeCacheEntry, 'id_empleado'>>(
          'employees_cache',
          { id_empleado: emp.id_empleado },
        );
        const row = { ...emp, cached_at: cachedAt };
        if (existing.length > 0) {
          await this.db.update(
            'employees_cache',
            { id_empleado: emp.id_empleado },
            row,
          );
        } else {
          await this.db.insert('employees_cache', row);
        }
      }
    });
    return employees.length;
  }

  async findByCodigo(codigo: string): Promise<EmployeeCacheEntry | null> {
    const target = normalizeCodigo(codigo);
    if (!target) return null;
    const rows = await this.db.select<EmployeeCacheEntry>('employees_cache');
    // where clause is exact-match only; normalize both sides in JS
    return rows.find((row) => normalizeCodigo(row.codigo_empleado ?? '') === target) ?? null;
  }

  async count(): Promise<number> {
    const rows = await this.db.select<unknown>('employees_cache');
    return rows.length;
  }

  async listAll(): Promise<EmployeeCacheEntry[]> {
    return await this.db.select<EmployeeCacheEntry>('employees_cache');
  }

  /** Vacía la caché de empleados (limpieza desde Configuraciones); devuelve cuántos borró. */
  async clear(): Promise<number> {
    const rows = await this.db.select<{ id_empleado: number }>('employees_cache');
    for (const r of rows) {
      await this.db.delete('employees_cache', { id_empleado: r.id_empleado });
    }
    return rows.length;
  }
}

/** Descarga mínima de empleados del device (X-Device-Key) y la deja en caché. */
export async function syncEmployeeCache(client: HttpClient, db: Database): Promise<number> {
  const employees = await client.get<EmployeeCacheEntry[]>('/device/empleados', { device: true });
  return new EmployeeCache(db).refreshFromServer(employees);
}
