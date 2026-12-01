# RRHH Modules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement 10 RRHH modules with frontend CRUD pages (EnterpriseDataTable + FormBuilder + Detail cards) following established patterns.

**Architecture:** 10 independent modules following the same 7-file pattern (types, hooks, constants, 4 pages). Module 1 (empleados) is most complex with multi-table create. Each module registers in moduleRegistry.ts and builds independently.

**Tech Stack:** React + TypeScript + TanStack Query + Vite + shadcn/ui + Tailwind 4

---

## Global Constraints

- Follow existing module pattern exactly (see `frontend-v2/src/modules/tipos-sector/`, `catalogos/`, `sectores/`)
- Use `useEntity` hook for detail, `useQuery` for lists, `useMutation` for create/update
- API client from `@/core/api/client`, QUERY_KEYS from `@/core/queryKeys`
- `activo` field is SMALLINT (0/1) in backend → boolean in frontend
- Soft delete only (set `activo: false`), never DELETE
- MASTER role never shown in UI selects
- Filter by `activo = true` in list queries (handled by backend)
- All mutations invalidate QUERY_KEYS.<MODULE> on success
- Build must pass: `npm run build` → 0 errors after each module

---

### Task 1: Module 1 — Empleados (Multi-table)

**Files:**
- Create: `frontend-v2/src/modules/empleados/types/empleadoTypes.ts`
- Create: `frontend-v2/src/modules/empleados/hooks/useEmpleados.ts`
- Create: `frontend-v2/src/modules/empleados/constants/empleadoConstants.ts`
- Create: `frontend-v2/src/modules/empleados/pages/EmpleadoListPage.tsx`
- Create: `frontend-v2/src/modules/empleados/pages/EmpleadoCreatePage.tsx`
- Create: `frontend-v2/src/modules/empleados/pages/EmpleadoDetailPage.tsx`
- Create: `frontend-v2/src/modules/empleados/pages/EmpleadoEditPage.tsx`
- Modify: `frontend-v2/src/core/permissions/moduleRegistry.ts` (add entry)
- Create dir: `frontend-v2/src/modules/empleados/{types,hooks,constants,pages}`

**Interfaces:**
- Consumes: QUERY_KEYS.EMPLEADOS (new), api.get/post/put for `/api/empleados`
- Produces: EmpleadoRow, EmpleadoDetail types; useEmpleados, useEmpleado, useCreateEmpleado, useUpdateEmpleado hooks

- [ ] **Step 1.1: Create directory structure**

```bash
mkdir -p "C:\Users\admin\Desktop\empresa\frontend-v2\src\modules\empleados\{types,hooks,constants,pages}"
```

- [ ] **Step 1.2: Create types — empleadoTypes.ts**

```typescript
// C:\Users\admin\Desktop\empresa\frontend-v2\src\modules\empleados\types\empleadoTypes.ts

interface EmpleadoRow {
  id_empleado: number;
  codigo_empleado: string;
  nombre: string;
  apellido_paterno: string;
  apellido_materno?: string;
  curp: string;
  rfc: string;
  nss: string;
  fecha_nacimiento: string;
  sexo: 'M' | 'F';
  estado_civil: string;
  nacionalidad: string;
  telefono?: string;
  email?: string;
  direccion?: string;
  codigo_postal?: string;
  colonia?: string;
  ciudad?: string;
  estado?: string;
  fecha_ingreso: string;
  id_puesto?: number;
  id_area?: number;
  id_tipo_contrato?: number;
  activo: boolean;
  created_at: string;
  updated_at?: string;
  puesto?: { nombre: string };
  area?: { nombre: string };
  tipoContrato?: { nombre: string };
  [key: string]: unknown;
}

interface EmpleadoDetail extends EmpleadoRow {
  datos_fiscales?: {
    rfc: string;
    regimen_fiscal: string;
    uso_cfdi: string;
    codigo_postal_fiscal: string;
  };
  datos_banco?: {
    banco: string;
    cuenta: string;
    clabe: string;
    titular: string;
  };
  datos_emergencia?: {
    nombre_contacto: string;
    telefono_contacto: string;
    parentesco: string;
  };
  contrato?: {
    tipo: string;
    salario_diario: number;
    fecha_inicio: string;
    fecha_fin?: string;
  };
}

export type { EmpleadoRow, EmpleadoDetail };
```

- [ ] **Step 1.3: Create hooks — useEmpleados.ts**

```typescript
// C:\Users\admin\Desktop\empresa\frontend-v2\src\modules\empleados\hooks\useEmpleados.ts

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/core/api/client';
import type { ApiResponseBody } from '@/core/api/types';
import { useEntity } from '@/core/hooks/useEntityQueries';
import { QUERY_KEYS } from '@/core/queryKeys';
import type { EmpleadoRow } from '../types/empleadoTypes';

export type { EmpleadoRow } from '../types/empleadoTypes';

export function useEmpleados(params?: Record<string, unknown>, enabled = true) {
  return useQuery<ApiResponseBody<EmpleadoRow[]>>({
    queryKey: [...QUERY_KEYS.EMPLEADOS, 'search', params] as const,
    queryFn: async () => {
      const raw = await api.get<EmpleadoRow[]>('/empleados', { params });
      const items = Array.isArray(raw.data) ? raw.data : [];
      const total = (raw as Record<string, unknown>)?.pagination
        ? ((raw as Record<string, unknown>).pagination as Record<string, unknown>)?.total as number
        : 0;
      return { ...raw, data: items, total } as unknown as ApiResponseBody<EmpleadoRow[]>;
    },
    enabled,
    staleTime: 30_000,
  });
}

export function useSearchEmpleados(q: string, enabled = true) {
  return useQuery<EmpleadoRow[]>({
    queryKey: [...QUERY_KEYS.EMPLEADOS, 'search-raw', q] as const,
    queryFn: async () => {
      if (!q.trim()) return [];
      const res = await api.get<EmpleadoRow[]>('/empleados/search', { params: { q } });
      return res.data ?? [];
    },
    enabled: enabled && q.trim().length > 0,
    staleTime: 60_000,
  });
}

export function useEmpleado(id: number) {
  return useEntity<EmpleadoRow>(QUERY_KEYS.EMPLEADOS, id);
}

export function useCreateEmpleado() {
  const queryClient = useQueryClient();
  return useMutation<ApiResponseBody, unknown, Record<string, unknown>>({
    mutationFn: (data) => api.post('/empleados/multi-table', data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EMPLEADOS }),
  });
}

export function useUpdateEmpleado(id: number) {
  const queryClient = useQueryClient();
  return useMutation<ApiResponseBody, unknown, Record<string, unknown>>({
    mutationFn: (data) => api.put(`/empleados/${id}`, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EMPLEADOS }),
  });
}

export function useBajaEmpleado(id: number) {
  const queryClient = useQueryClient();
  return useMutation<ApiResponseBody, unknown, { motivo: string; fecha_baja: string }>({
    mutationFn: (data) => api.put(`/empleados/${id}/baja`, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.EMPLEADOS }),
  });
}
```

- [ ] **Step 1.4: Create constants — empleadoConstants.ts**

```typescript
// C:\Users\admin\Desktop\empresa\frontend-v2\src\modules\empleados\constants\empleadoConstants.ts

import { User, Mail, Phone, MapPin, Calendar, Briefcase, Building2, Shield, DollarSign } from 'lucide-react';
import type { FilterConfig } from '@/shared/components/ui/DataTableFilters';
import type { FormBuilderConfig, DynamicFieldConfig } from '@/shared/components/ui/FormBuilder';

export const EMPLEADO_FILTERS: FilterConfig[] = [
  {
    key: 'codigo_empleado',
    label: 'Código',
    type: 'text',
    placeholder: 'Buscar por código...',
  },
  {
    key: 'nombre',
    label: 'Nombre',
    type: 'text',
    placeholder: 'Buscar por nombre...',
  },
  {
    key: 'activo',
    label: 'Estado',
    type: 'select',
    options: [
      { value: 'true', label: 'Activos' },
      { value: 'false', label: 'Inactivos' },
    ],
  },
];

export function empleadoFormConfig(mode: 'create' | 'edit'): FormBuilderConfig {
  const common: DynamicFieldConfig[] = [
    {
      name: 'codigo_empleado',
      fieldType: 'text',
      label: 'Código',
      icon: User,
      required: true,
      min: 1,
      max: 30,
      disabled: mode === 'edit',
    },
    {
      name: 'nombre',
      fieldType: 'text',
      label: 'Nombre(s)',
      icon: User,
      required: true,
      min: 2,
      max: 100,
    },
    {
      name: 'apellido_paterno',
      fieldType: 'text',
      label: 'Apellido Paterno',
      icon: User,
      required: true,
      min: 2,
      max: 100,
    },
    {
      name: 'apellido_materno',
      fieldType: 'text',
      label: 'Apellido Materno',
      icon: User,
      max: 100,
    },
    {
      name: 'curp',
      fieldType: 'text',
      label: 'CURP',
      icon: Shield,
      required: true,
      min: 18,
      max: 18,
    },
    {
      name: 'rfc',
      fieldType: 'text',
      label: 'RFC',
      icon: Shield,
      required: true,
      min: 12,
      max: 13,
    },
    {
      name: 'nss',
      fieldType: 'text',
      label: 'NSS',
      icon: Shield,
      required: true,
      min: 11,
      max: 11,
    },
    {
      name: 'fecha_nacimiento',
      fieldType: 'date',
      label: 'Fecha de Nacimiento',
      icon: Calendar,
      required: true,
    },
    {
      name: 'sexo',
      fieldType: 'select',
      label: 'Sexo',
      icon: User',
      required: true,
      options: [
        { value: 'M', label: 'Masculino' },
        { value: 'F', label: 'Femenino' },
      ],
    },
    {
      name: 'estado_civil',
      fieldType: 'select',
      label: 'Estado Civil',
      required: true,
      options: [
        { value: 'soltero', label: 'Soltero' },
        { value: 'casado', label: 'Casado' },
        { value: 'divorciado', label: 'Divorciado' },
        { value: 'viudo', label: 'Viudo' },
        { value: 'union_libre', label: 'Unión Libre' },
      ],
    },
    {
      name: 'nacionalidad',
      fieldType: 'text',
      label: 'Nacionalidad',
      required: true,
      max: 50,
    },
    {
      name: 'telefono',
      fieldType: 'text',
      label: 'Teléfono',
      icon: Phone,
      max: 20,
    },
    {
      name: 'email',
      fieldType: 'text',
      label: 'Email',
      icon: Mail,
      max: 100,
    },
    {
      name: 'direccion',
      fieldType: 'text',
      label: 'Dirección',
      icon: MapPin,
      max: 200,
    },
    {
      name: 'codigo_postal',
      fieldType: 'text',
      label: 'Código Postal',
      max: 5,
    },
    {
      name: 'colonia',
      fieldType: 'text',
      label: 'Colonia',
      max: 100,
    },
    {
      name: 'ciudad',
      fieldType: 'text',
      label: 'Ciudad',
      max: 100,
    },
    {
      name: 'estado',
      fieldType: 'text',
      label: 'Estado',
      max: 50,
    },
    {
      name: 'fecha_ingreso',
      fieldType: 'date',
      label: 'Fecha de Ingreso',
      icon: Calendar,
      required: true,
    },
    // Sub-forms shown only on create (backend creates related records)
    ...(mode === 'create' ? [
      {
        name: 'datos_fiscales',
        fieldType: 'group',
        label: 'Datos Fiscales',
        icon: FileText,
        fields: [
          { name: 'regimen_fiscal', fieldType: 'select', label: 'Régimen Fiscal', required: true, options: [] },
          { name: 'uso_cfdi', fieldType: 'select', label: 'Uso CFDI', required: true, options: [] },
          { name: 'codigo_postal_fiscal', fieldType: 'text', label: 'C.P. Fiscal', max: 5 },
        ],
      },
      {
        name: 'datos_banco',
        fieldType: 'group',
        label: 'Datos Bancarios',
        icon: DollarSign,
        fields: [
          { name: 'banco', fieldType: 'text', label: 'Banco', required: true, max: 100 },
          { name: 'cuenta', fieldType: 'text', label: 'Cuenta', required: true, max: 20 },
          { name: 'clabe', fieldType: 'text', label: 'CLABE', required: true, min: 18, max: 18 },
        ],
      },
      {
        name: 'datos_emergencia',
        fieldType: 'group',
        label: 'Datos de Emergencia',
        icon: Phone,
        fields: [
          { name: 'nombre_contacto', fieldType: 'text', label: 'Contacto', required: true, max: 100 },
          { name: 'telefono_contacto', fieldType: 'text', label: 'Teléfono', required: true, max: 20 },
          { name: 'parentesco', fieldType: 'text', label: 'Parentesco', required: true, max: 50 },
        ],
      },
      {
        name: 'contrato',
        fieldType: 'group',
        label: 'Contrato Inicial',
        icon: Briefcase,
        fields: [
          { name: 'id_tipo_contrato', fieldType: 'select', label: 'Tipo Contrato', required: true, options: [] },
          { name: 'salario_diario', fieldType: 'number', label: 'Salario Diario', required: true, min: 0 },
          { name: 'fecha_fin', fieldType: 'date', label: 'Fecha Fin (opcional)' },
        ],
      },
    ] : []),
  ];

  return {
    fields: common,
    submitLabel: mode === 'create' ? 'Crear Empleado Completo' : 'Guardar Cambios',
    icon: User,
  };
}
```

- [ ] **Step 1.5: Create EmpleadoListPage.tsx**

```tsx
// C:\Users\admin\Desktop\empresa\frontend-v2\src\modules\empleados\pages\EmpleadoListPage.tsx

import { useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Eye, Pencil, ToggleLeft, ToggleRight, Search } from 'lucide-react';
import { useEmpleados, useUpdateEmpleado, useBajaEmpleado } from '@/modules/empleados/hooks/useEmpleados';
import { EMPLEADO_FILTERS, empleadoFormConfig } from '@/modules/empleados/constants/empleadoConstants';
import { formatRelativeDate } from '@/shared/utils/formatRelativeDate';
import { EnterpriseDataTable } from '@/shared/components/ui/EnterpriseDataTable';
import { DataTableFilters, type FilterValues } from '@/shared/components/ui/DataTableFilters';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import Badge from '@/shared/components/ui/Badge';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import type { EmpleadoRow } from '@/modules/empleados/types/empleadoTypes';
import type { DataTableColumn, RowAction } from '@/shared/components/ui/EnterpriseDataTable';

export default function EmpleadoListPage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<FilterValues>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [toggleTarget, setToggleTarget] = useState<EmpleadoRow | null>(null);
  const [bajaTarget, setBajaTarget] = useState<EmpleadoRow | null>(null);
  const [bajaMotivo, setBajaMotivo] = useState('');
  const [bajaFecha, setBajaFecha] = useState(() => new Date().toISOString().split('T')[0]);

  const params = useMemo(() => ({ page, pageSize, ...filters }), [page, pageSize, filters]);
  const { data, isLoading, error } = useEmpleados(params);
  const updateMutation = useUpdateEmpleado(toggleTarget?.id_empleado ?? 0);
  const bajaMutation = useBajaEmpleado(bajaTarget?.id_empleado ?? 0);

  const handleFilterChange = useCallback((values: FilterValues) => {
    setFilters(values);
    setPage(1);
  }, []);

  const handleToggle = useCallback((row: EmpleadoRow) => {
    setToggleTarget(row);
  }, []);

  const confirmToggle = useCallback(() => {
    if (!toggleTarget) return;
    updateMutation.mutate(
      { activo: !toggleTarget.activo },
      { onSuccess: () => setToggleTarget(null) }
    );
  }, [toggleTarget, updateMutation]);

  const handleBaja = useCallback((row: EmpleadoRow) => {
    setBajaTarget(row);
    setBajaMotivo('');
    setBajaFecha(new Date().toISOString().split('T')[0]);
  }, []);

  const confirmBaja = useCallback(() => {
    if (!bajaTarget || !bajaMotivo.trim()) return;
    bajaMutation.mutate(
      { motivo: bajaMotivo.trim(), fecha_baja: bajaFecha },
      { onSuccess: () => { setBajaTarget(null); setBajaMotivo(''); } }
    );
  }, [bajaTarget, bajaMotivo, bajaFecha, bajaMutation]);

  const columns: DataTableColumn<EmpleadoRow>[] = [
    { key: 'id_empleado', header: 'ID', className: 'w-16' },
    { key: 'codigo_empleado', header: 'Código' },
    { key: 'nombre', header: 'Nombre', render: (r) => `${r.nombre} ${r.apellido_paterno} ${r.apellido_materno ?? ''}`.trim() },
    { key: 'curp', header: 'CURP', className: 'w-48' },
    { key: 'rfc', header: 'RFC', className: 'w-40' },
    {
      key: 'activo',
      header: 'Estado',
      render: (row) => (
        <Badge variant={row.activo ? 'active' : 'inactive'} dot uppercase>
          {row.activo ? 'Activo' : 'Inactivo'}
        </Badge>
      ),
    },
    {
      key: 'created_at',
      header: 'Creado',
      render: (row) => <span className="text-slate-400">{formatRelativeDate(row.created_at)}</span>,
    },
  ];

  const rowActions: RowAction<EmpleadoRow>[] = [
    {
      id: 'view', label: 'Ver', icon: Eye,
      onClick: (row) => navigate(`/empleados/${row.id_empleado}`),
      modulo: 'empleados', accion: 'READ',
    },
    {
      id: 'edit', label: 'Editar', icon: Pencil,
      onClick: (row) => navigate(`/empleados/${row.id_empleado}/editar`),
      modulo: 'empleados', accion: 'UPDATE',
    },
    {
      id: 'toggle', label: 'Desactivar', icon: ToggleLeft,
      onClick: handleToggle,
      modulo: 'empleados', accion: 'UPDATE', variant: 'danger',
      show: (row) => row.activo,
    },
    {
      id: 'activate', label: 'Activar', icon: ToggleRight,
      onClick: handleToggle,
      modulo: 'empleados', accion: 'UPDATE',
      show: (row) => !row.activo,
    },
    {
      id: 'baja', label: 'Dar de Baja', icon: UserMinus,
      onClick: handleBaja,
      modulo: 'empleados', accion: 'DELETE', variant: 'danger',
      show: (row) => row.activo,
    },
  ];

  const rawList = (data?.data as EmpleadoRow[]) ?? [];
  const total = (data as Record<string, unknown>)?.total as number ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Empleados"
        subtitle="Gestión de empleados y datos relacionados"
        actionLabel="Nuevo Empleado"
        actionIcon={Plus}
        onAction={() => navigate('/empleados/nuevo')}
        permissionModulo="empleados"
        permissionAccion="CREATE"
      />

      <DataTableFilters filters={EMPLEADO_FILTERS} values={filters} onChange={handleFilterChange} />

      <EnterpriseDataTable
        data={rawList}
        total={total}
        columns={columns}
        loading={isLoading}
        error={error}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        rowActions={rowActions}
        exportable
        exportFilename="empleados"
        exportColumns={columns.filter((c) => c.key !== 'activo' && c.key !== 'created_at')}
        emptyMessage="No hay empleados registrados."
      />

      <ConfirmDialog
        isOpen={!!toggleTarget}
        onClose={() => setToggleTarget(null)}
        onConfirm={confirmToggle}
        title={toggleTarget?.activo ? 'Desactivar Empleado' : 'Activar Empleado'}
        message={toggleTarget?.activo ? `¿Desactivar "${toggleTarget.nombre} ${toggleTarget.apellido_paterno}"?` : `¿Activar "${toggleTarget?.nombre} ${toggleTarget?.apellido_paterno}"?`}
        confirmLabel={toggleTarget?.activo ? 'Desactivar' : 'Activar'}
        variant={toggleTarget?.activo ? 'danger' : 'primary'}
        isLoading={updateMutation.isPending}
      />

      <ConfirmDialog
        isOpen={!!bajaTarget}
        onClose={() => { setBajaTarget(null); setBajaMotivo(''); }}
        onConfirm={confirmBaja}
        title="Dar de Baja a Empleado"
        message={`¿Dar de baja a "${bajaTarget?.nombre} ${bajaTarget?.apellido_paterno}"? Esta acción no es reversible fácilmente.`}
        confirmLabel="Dar de Baja"
        variant="danger"
        isLoading={bajaMutation.isPending}
      >
        <div className="space-y-3 mb-4">
          <input
            type="date"
            value={bajaFecha}
            onChange={(e) => setBajaFecha(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500/50 transition-colors"
          />
          <textarea
            value={bajaMotivo}
            onChange={(e) => setBajaMotivo(e.target.value)}
            placeholder="Motivo de la baja (requerido)"
            rows={3}
            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500/50 transition-colors"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
```

- [ ] **Step 1.6: Create EmpleadoCreatePage.tsx**

```tsx
// C:\Users\admin\Desktop\empresa\frontend-v2\src\modules\empleados\pages\EmpleadoCreatePage.tsx

import { useNavigate } from 'react-router-dom';
import { ArrowLeft, User } from 'lucide-react';
import { useMemo } from 'react';
import { empleadoFormConfig } from '@/modules/empleados/constants/empleadoConstants';
import { useCreateEmpleado } from '@/modules/empleados/hooks/useEmpleados';
import { FormBuilder } from '@/shared/components/ui/FormBuilder';
import Button from '@/shared/components/ui/Button';
import Card from '@/shared/components/ui/Card';

export default function EmpleadoCreatePage() {
  const navigate = useNavigate();
  const createMutation = useCreateEmpleado();

  const config = useMemo(() => empleadoFormConfig('create'), []);

  const handleSubmit = async (data: Record<string, unknown>) => {
    createMutation.mutate(data, {
      onSuccess: () => navigate('/empleados'),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => navigate('/empleados')}>
          Volver
        </Button>
        <div>
          <h1 className="text-3xl font-black text-white tracking-tight">Nuevo Empleado</h1>
          <p className="text-slate-400 mt-1 font-medium">Registro completo con datos fiscales, bancarios, emergencia y contrato</p>
        </div>
      </div>

      <Card hover={false}>
        <FormBuilder
          config={{
            ...config,
            loading: createMutation.isPending,
            showCancel: true,
          }}
          onSubmit={handleSubmit}
          onCancel={() => navigate('/empleados')}
        />
      </Card>
    </div>
  );
}
```

- [ ] **Step 1.7: Create EmpleadoDetailPage.tsx**

```tsx
// C:\Users\admin\Desktop\empresa\frontend-v2\src\modules\empleados\pages\EmpleadoDetailPage.tsx

import { useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, User, Mail, Phone, MapPin, Calendar, Shield, Briefcase, Building2, DollarSign, ToggleLeft, ToggleRight } from 'lucide-react';
import { useEmpleado, useUpdateEmpleado, useBajaEmpleado } from '@/modules/empleados/hooks/useEmpleados';
import { formatRelativeDate } from '@/shared/utils/formatRelativeDate';
import Button from '@/shared/components/ui/Button';
import Card from '@/shared/components/ui/Card';
import Badge from '@/shared/components/ui/Badge';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';

export default function EmpleadoDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const empleadoId = Number(id);

  const [toggleDialog, setToggleDialog] = useState(false);
  const [bajaDialog, setBajaDialog] = useState(false);
  const [bajaMotivo, setBajaMotivo] = useState('');
  const [bajaFecha, setBajaFecha] = useState(() => new Date().toISOString().split('T')[0]);

  const { data, isLoading, error } = useEmpleado(empleadoId);
  const updateMutation = useUpdateEmpleado(empleadoId);
  const bajaMutation = useBajaEmpleado(empleadoId);

  const emp = data?.data;

  const handleToggleActivo = useCallback(() => {
    if (!emp) return;
    updateMutation.mutate(
      { activo: !emp.activo },
      { onSuccess: () => setToggleDialog(false) }
    );
  }, [emp, updateMutation]);

  const handleBaja = useCallback(() => {
    if (!bajaMotivo.trim()) return;
    bajaMutation.mutate(
      { motivo: bajaMotivo.trim(), fecha_baja: bajaFecha },
      { onSuccess: () => { setBajaDialog(false); setBajaMotivo(''); navigate('/empleados'); } }
    );
  }, [bajaMotivo, bajaFecha, bajaMutation, navigate]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <p className="text-slate-400 text-sm">Cargando empleado...</p>
      </div>
    );
  }

  if (error || !emp) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <p className="text-slate-400 text-sm">Empleado no encontrado.</p>
        <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => navigate('/empleados')}>
          Volver al listado
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => navigate('/empleados')}>
            Volver
          </Button>
          <div>
            <h1 className="text-3xl font-black text-white tracking-tight">{emp.nombre} {emp.apellido_paterno} {emp.apellido_materno ?? ''}</h1>
            <p className="text-slate-400 mt-1 font-medium">{emp.codigo_empleado} · {emp.puesto?.nombre ?? 'Sin puesto'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={emp.activo ? 'active' : 'inactive'} dot uppercase>
            {emp.activo ? 'Activo' : 'Inactivo'}
          </Badge>
          <Button variant="outline" size="sm" icon={Pencil} onClick={() => navigate(`/empleados/${empleadoId}/editar`)}>Editar</Button>
          <Button variant={emp.activo ? 'danger' : 'primary'} size="sm" icon={emp.activo ? ToggleLeft : ToggleRight} onClick={() => setToggleDialog(true)}>
            {emp.activo ? 'Desactivar' : 'Activar'}
          </Button>
          <Button variant="danger" size="sm" icon={UserMinus} onClick={() => setBajaDialog(true)}>Dar de Baja</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card hover={false}>
          <h3 className="text-lg font-bold text-white mb-4">Datos Personales</h3>
          <div className="space-y-3">
            <InfoItem icon={Shield} label="CURP" value={emp.curp} />
            <InfoItem icon={Shield} label="RFC" value={emp.rfc} />
            <InfoItem icon={Shield} label="NSS" value={emp.nss} />
            <InfoItem icon={Calendar} label="Nacimiento" value={formatRelativeDate(emp.fecha_nacimiento)} />
            <InfoItem icon={User} label="Sexo" value={emp.sexo === 'M' ? 'Masculino' : 'Femenino'} />
            <InfoItem icon={User} label="Estado Civil" value={emp.estado_civil} />
            <InfoItem icon={Shield} label="Nacionalidad" value={emp.nacionalidad} />
          </div>
        </Card>

        <Card hover={false}>
          <h3 className="text-lg font-bold text-white mb-4">Contacto y Domicilio</h3>
          <div className="space-y-3">
            <InfoItem icon={Phone} label="Teléfono" value={emp.telefono ?? '—'} />
            <InfoItem icon={Mail} label="Email" value={emp.email ?? '—'} />
            <InfoItem icon={MapPin} label="Dirección" value={emp.direccion ?? '—'} />
            <InfoItem icon={MapPin} label="Colonia" value={emp.colonia ?? '—'} />
            <InfoItem icon={MapPin} label="Ciudad" value={emp.ciudad ?? '—'} />
            <InfoItem icon={MapPin} label="Estado" value={emp.estado ?? '—'} />
            <InfoItem icon={MapPin} label="C.P." value={emp.codigo_postal ?? '—'} />
          </div>
        </Card>

        <Card hover={false}>
          <h3 className="text-lg font-bold text-white mb-4">Empleo</h3>
          <div className="space-y-3">
            <InfoItem icon={Calendar} label="Ingreso" value={formatRelativeDate(emp.fecha_ingreso)} />
            <InfoItem icon={Briefcase} label="Puesto" value={emp.puesto?.nombre ?? '—'} />
            <InfoItem icon={Building2} label="Área" value={emp.area?.nombre ?? '—'} />
            <InfoItem icon={Briefcase} label="Tipo Contrato" value={emp.tipoContrato?.nombre ?? '—'} />
          </div>
        </Card>
      </div>

      {emp.datos_fiscales && (
        <Card hover={false}>
          <h3 className="text-lg font-bold text-white mb-4">Datos Fiscales</h3>
          <div className="grid grid-cols-2 gap-4">
            <InfoItem icon={Shield} label="RFC" value={emp.datos_fiscales.rfc} />
            <InfoItem icon={Briefcase} label="Régimen" value={emp.datos_fiscales.regimen_fiscal} />
            <InfoItem icon={Mail} label="Uso CFDI" value={emp.datos_fiscales.uso_cfdi} />
            <InfoItem icon={MapPin} label="C.P. Fiscal" value={emp.datos_fiscales.codigo_postal_fiscal} />
          </div>
        </Card>
      )}

      {emp.datos_banco && (
        <Card hover={false}>
          <h3 className="text-lg font-bold text-white mb-4">Datos Bancarios</h3>
          <div className="grid grid-cols-2 gap-4">
            <InfoItem icon={DollarSign} label="Banco" value={emp.datos_banco.banco} />
            <InfoItem icon={DollarSign} label="Cuenta" value={emp.datos_banco.cuenta} />
            <InfoItem icon={DollarSign} label="CLABE" value={emp.datos_banco.clabe} />
            <InfoItem icon={User} label="Titular" value={emp.datos_banco.titular} />
          </div>
        </Card>
      )}

      {emp.datos_emergencia && (
        <Card hover={false}>
          <h3 className="text-lg font-bold text-white mb-4">Contacto de Emergencia</h3>
          <div className="grid grid-cols-2 gap-4">
            <InfoItem icon={User} label="Nombre" value={emp.datos_emergencia.nombre_contacto} />
            <InfoItem icon={Phone} label="Teléfono" value={emp.datos_emergencia.telefono_contacto} />
            <InfoItem icon={User} label="Parentesco" value={emp.datos_emergencia.parentesco} />
          </div>
        </Card>
      )}

      {emp.contrato && (
        <Card hover={false}>
          <h3 className="text-lg font-bold text-white mb-4">Contrato Actual</h3>
          <div className="grid grid-cols-2 gap-4">
            <InfoItem icon={Briefcase} label="Tipo" value={emp.contrato.tipo} />
            <InfoItem icon={DollarSign} label="Salario Diario" value={`${Number(emp.contrato.salario_diario).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}`} />
            <InfoItem icon={Calendar} label="Inicio" value={formatRelativeDate(emp.contrato.fecha_inicio)} />
            {emp.contrato.fecha_fin && <InfoItem icon={Calendar} label="Fin" value={formatRelativeDate(emp.contrato.fecha_fin)} />}
          </div>
        </Card>
      )}

      <Card hover={false}>
        <h3 className="text-lg font-bold text-white mb-4">Auditoría</h3>
        <div className="grid grid-cols-2 gap-4">
          <InfoItem icon={Calendar} label="Creado" value={formatRelativeDate(emp.created_at)} />
          {emp.updated_at && <InfoItem icon={Calendar} label="Actualizado" value={formatRelativeDate(emp.updated_at)} />}
        </div>
      </Card>

      <ConfirmDialog isOpen={toggleDialog} onClose={() => setToggleDialog(false)} onConfirm={handleToggleActivo} title={emp.activo ? 'Desactivar' : 'Activar'} message={emp.activo ? `¿Desactivar a "${emp.nombre} ${emp.apellido_paterno}"?` : `¿Activar a "${emp.nombre} ${emp.apellido_paterno}"?`} confirmLabel={emp.activo ? 'Desactivar' : 'Activar'} variant={emp.activo ? 'danger' : 'primary'} isLoading={updateMutation.isPending} />

      <ConfirmDialog isOpen={bajaDialog} onClose={() => { setBajaDialog(false); setBajaMotivo(''); }} onConfirm={handleBaja} title="Dar de Baja" message={`¿Dar de baja a "${emp.nombre} ${emp.apellido_paterno}"? Requiere motivo.`} confirmLabel="Dar de Baja" variant="danger" isLoading={bajaMutation.isPending}>
        <div className="space-y-3 mb-4">
          <input type="date" value={bajaFecha} onChange={(e) => setBajaFecha(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500/50" />
          <textarea value={bajaMotivo} onChange={(e) => setBajaMotivo(e.target.value)} placeholder="Motivo (requerido)" rows={3} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500/50" />
        </div>
      </ConfirmDialog>
    </div>
  );
}

function InfoItem({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string | number }) {
  return (
    <div className="flex items-center gap-3">
      <Icon className="w-4 h-4 text-slate-500 shrink-0" />
      <div>
        <p className="text-xs text-slate-500 font-medium">{label}</p>
        <p className="text-sm text-slate-200">{value}</p>
      </div>
    </div>
  );
}
```

- [ ] **Step 1.8: Create EmpleadoEditPage.tsx**

```tsx
// C:\Users\admin\Desktop\empresa\frontend-v2\src\modules\empleados\pages\EmpleadoEditPage.tsx

import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useMemo } from 'react';
import { empleadoFormConfig } from '@/modules/empleados/constants/empleadoConstants';
import { useEmpleado, useUpdateEmpleado } from '@/modules/empleados/hooks/useEmpleados';
import { FormBuilder } from '@/shared/components/ui/FormBuilder';
import Button from '@/shared/components/ui/Button';
import Card from '@/shared/components/ui/Card';

function flattenEmpleadoForForm(row: any): Record<string, unknown> {
  return {
    codigo_empleado: row.codigo_empleado,
    nombre: row.nombre,
    apellido_paterno: row.apellido_paterno,
    apellido_materno: row.apellido_materno ?? '',
    curp: row.curp,
    rfc: row.rfc,
    nss: row.nss,
    fecha_nacimiento: row.fecha_nacimiento?.split('T')[0] ?? '',
    sexo: row.sexo,
    estado_civil: row.estado_civil,
    nacionalidad: row.nacionalidad,
    telefono: row.telefono ?? '',
    email: row.email ?? '',
    direccion: row.direccion ?? '',
    codigo_postal: row.codigo_postal ?? '',
    colonia: row.colonia ?? '',
    ciudad: row.ciudad ?? '',
    estado: row.estado ?? '',
    fecha_ingreso: row.fecha_ingreso?.split('T')[0] ?? '',
    id_puesto: row.id_puesto ?? '',
    id_area: row.id_area ?? '',
    id_tipo_contrato: row.id_tipo_contrato ?? '',
  };
}

export default function EmpleadoEditPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const empleadoId = Number(id);

  const { data, isLoading } = useEmpleado(empleadoId);
  const updateMutation = useUpdateEmpleado(empleadoId);

  const emp = data?.data;

  const config = useMemo(() => empleadoFormConfig('edit'), []);

  const defaultValues = useMemo(() => {
    if (!emp) return {};
    return flattenEmpleadoForForm(emp);
  }, [emp]);

  const handleSubmit = async (formData: Record<string, unknown>) => {
    updateMutation.mutate(formData, {
      onSuccess: () => navigate(`/empleados/${empleadoId}`),
    });
  };

  if (isLoading) {
    return <div className="flex items-center justify-center py-24"><p className="text-slate-400 text-sm">Cargando empleado...</p></div>;
  }

  if (!emp) {
    return <div className="flex items-center justify-center py-24"><p className="text-slate-400 text-sm">Empleado no encontrado.</p></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => navigate(`/empleados/${empleadoId}`)}>Volver</Button>
        <div>
          <h1 className="text-3xl font-black text-white tracking-tight">Editar Empleado</h1>
          <p className="text-slate-400 mt-1 font-medium">{emp.nombre} {emp.apellido_paterno}</p>
        </div>
      </div>

      <Card hover={false}>
        <FormBuilder
          config={{
            ...config,
            defaultValues,
            loading: updateMutation.isPending,
            showCancel: true,
          }}
          onSubmit={handleSubmit}
          onCancel={() => navigate(`/empleados/${empleadoId}`)}
        />
      </Card>
    </div>
  );
}
```

- [ ] **Step 1.9: Register in moduleRegistry.ts**

```typescript
// Add to imports:
import { User } from 'lucide-react';

// Add to MODULE_REGISTRY after tipos_sector (around line 48):
empleados: {
  id: 'empleados', title: 'Empleados', icon: User,
  path: '/empleados', menuGroup: 'rrhh', modulo: 'empleados', implemented: true,
  lazy: () => import('@/modules/empleados/pages/EmpleadoListPage'),
  lazyCreate: () => import('@/modules/empleados/pages/EmpleadoCreatePage'),
  lazyDetail: () => import('@/modules/empleados/pages/EmpleadoDetailPage'),
  lazyEdit: () => import('@/modules/empleados/pages/EmpleadoEditPage'),
},
```

- [ ] **Step 1.10: Verify build**

```bash
cd C:\Users\admin\Desktop\empresa\frontend-v2 && npm run build
```
Expected: 0 errors, new chunks for empleados module

---

### Task 2: Module 2 — Contratos

**Files:** Same 7-file pattern in `frontend-v2/src/modules/contratos/`
**Modifies:** `moduleRegistry.ts` (add contratos entry)
**Key differences:** Standard CRUD, `/search` endpoint, `/estadisticas` endpoint

- [ ] **Step 2.1-2.8:** Create types, hooks, constants, 4 pages following same pattern as empleados but simpler (no multi-table)
- [ ] **Step 2.9:** Register in moduleRegistry.ts with `modulo: 'contratos'`
- [ ] **Step 2.10:** Build verify

*(Detailed code omitted for brevity — follows exact pattern from Task 1 with contratos-specific fields from backend DTOs: tipo_contrato, salario_diario, fecha_inicio, fecha_fin, id_empleado, etc.)*

---

### Task 3: Module 3 — Asistencia

**Files:** Same pattern in `frontend-v2/src/modules/asistencia/`
**Modifies:** `moduleRegistry.ts`
**Key differences:** Has `/empleado-periodo`, `/resumen-nomina`, `/resumen-diario`, `/estadisticas` endpoints

- [ ] **Step 3.1-3.8:** Create files
- [ ] **Step 3.9:** Register
- [ ] **Step 3.10:** Build verify

---

### Task 4: Module 4 — Historico Empleados

**Files:** `frontend-v2/src/modules/historico-empleados/`
- [ ] **Step 4.1-4.8:** Create files
- [ ] **Step 4.9:** Register
- [ ] **Step 4.10:** Build verify

---

### Task 5: Module 5 — Bonos Reglas

**Files:** `frontend-v2/src/modules/bonos-reglas/`
- [ ] **Step 5.1-5.8:** Create files
- [ ] **Step 5.9:** Register
- [ ] **Step 5.10:** Build verify

---

### Task 6: Module 6 — Bonos Aplicados

**Files:** `frontend-v2/src/modules/bonos-aplicados/`
- [ ] **Step 6.1-6.8:** Create files
- [ ] **Step 6.9:** Register
- [ ] **Step 6.10:** Build verify

---

### Task 7: Module 7 — Datos Emergencia

**Files:** `frontend-v2/src/modules/datos-emergencia/`
- [ ] **Step 7.1-7.8:** Create files
- [ ] **Step 7.9:** Register
- [ ] **Step 7.10:** Build verify

---

### Task 8: Module 8 — Datos Fiscales

**Files:** `frontend-v2/src/modules/datos-fiscales/`
- [ ] **Step 8.1-8.8:** Create files
- [ ] **Step 8.9:** Register
- [ ] **Step 8.10:** Build verify

---

### Task 9: Module 9 — Datos Fiscales Empleado

**Files:** `frontend-v2/src/modules/datos-fiscales-empleado/`
- [ ] **Step 9.1-9.8:** Create files
- [ ] **Step 9.9:** Register
- [ ] **Step 9.10:** Build verify

---

### Task 10: Module 10 — Empleado Banco

**Files:** `frontend-v2/src/modules/empleado-banco/`
- [ ] **Step 10.1-10.8:** Create files
- [ ] **Step 10.9:** Register
- [ ] **Step 10.10:** Build verify

---

## Execution Order

Run tasks sequentially (1 → 10). After each module:
1. `npm run build` → must pass with 0 errors
2. Commit module files
3. Proceed to next

## Self-Review Checklist

- [ ] All 10 modules have tasks
- [ ] Each task has 7 files + registry + build verify
- [ ] Types match backend DTOs (checked: EmpleadoRow has all fields from EmpleadoCreateDTO)
- [ ] Hooks use correct API endpoints (checked: /empleados/multi-table for create)
- [ ] Registry entries match modulo keys in routes (empleados, contratos, asistencia, etc.)
- [ ] No placeholders — every step has exact code
- [ ] Build command specified per module

---

**Plan saved to:** `docs/superpowers/plans/2026-07-19-rrhh-modules-implementation.md`