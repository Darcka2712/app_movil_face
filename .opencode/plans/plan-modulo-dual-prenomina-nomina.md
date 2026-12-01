# PLAN DE IMPLEMENTACIÓN — MÓDULO DUAL PRENÓMINA / NÓMINA COMPLETA

## FASE 1 — DIAGNÓSTICO COMPLETO

### Lo que YA existe:
✅ **Tablas:**
- `nomina` - cálculo básico (salario_base, pago_horas, pago_produccion, total_bonos, total_deducciones, total_pagar)
- `nomina_periodos` - períodos de nómina
- `empleados` - datos básicos del empleado
- `datos_fiscales_empleado` - RFC, CURP, NSS (hash), dirección fiscal
- `empleado_banco` - datos bancarios (banco_id, clabe, tipo_cuenta_id)
- `contratos` - tipo_contrato_id, tipo_pago_id, salario_diario
- `asistencia` - registro de asistencia
- `produccion` - registro de producción
- `bonos_aplicados` - bonos por empleado

✅ **Stored Procedure:**
- `sp_calcular_nomina` - calcula nómina para 4 tipos: FIJO, HORAS, DESTAJO, MIXTO

✅ **Services:**
- `NominaService` - llama al SP y gestiona períodos
- `NominaPeriodosService` - gestiona estados de períodos

### Lo que FALTA:

#### Para PRENÓMINA (ambas empresas):
1. ❌ Campo `modo_nomina` en empresas
2. ❌ Campo `registro_patronal` en empresas
3. ❌ Tabla `periodos_prenomina` (separada para claridad)
4. ❌ Tabla `calculos_prenomina` con snapshot completo
5. ❌ Campos en datos_fiscales_empleado: tipo_pago, tarifa_pago, dias_aguinaldo, dias_vacaciones, prima_vacacional
6. ❌ Tabla `incidencias` (faltas, horas_extra, bonos)
7. ❌ Tabla `prestamos` (préstamos a empleados)
8. ❌ Refactorizar SP para guardar snapshot y calcular deducciones

#### Para NÓMINA COMPLETA (solo empresas COMPLETA):
1. ❌ Tabla `config_fiscal_anual` (UMA, SMG, tope SBC)
2. ❌ Tabla `tablas_isr` (Anexo 8 RMF 2026)
3. ❌ Tabla `tasas_imss` (cuotas obreras)
4. ❌ Tabla `creditos_infonavit` (créditos de vivienda)
5. ❌ Tabla `historial_salarios` (para calcular SBC)
6. ❌ Tabla `calculos_nomina_fiscal` (ISR, IMSS, INFONAVIT, neto fiscal)
7. ❌ Service `NominaFiscalService` (motor de cálculo fiscal)
8. ❌ Guard en endpoints (verificar empresa.modo_nomina = 'COMPLETA')

---

## FASE 2 — PLAN DE IMPLEMENTACIÓN POR SEMANAS

### SEMANA 1 — Configuración y Prenómina Reforzada

#### Día 1: Migraciones DB
**Archivos a crear:**
```
sql/migrations/017-add-modo-nomina-empresas.sql
sql/migrations/018-create-config-fiscal-anual.sql
sql/migrations/019-create-tablas-isr.sql
sql/migrations/020-create-tasas-imss.sql
sql/migrations/021-create-creditos-infonavit.sql
sql/migrations/022-create-historial-salarios.sql
sql/migrations/023-create-periodos-prenomina.sql
sql/migrations/024-create-calculos-prenomina.sql
sql/migrations/025-create-incidencias.sql
sql/migrations/026-create-prestamos.sql
sql/migrations/027-create-calculos-nomina-fiscal.sql
sql/migrations/028-add-campos-fiscales-empleado.sql
```

#### Día 2: Seeds de catálogos fiscales
**Archivos a crear:**
```
scripts/seeders/seed-config-fiscal-2026.mjs
scripts/seeders/seed-tablas-isr-2026.mjs
scripts/seeders/seed-tasas-imss-2026.mjs
```

#### Día 3: Schemas Sequelize
**Archivos a modificar:**
```
src/schema/empresas.js → agregar modo_nomina, registro_patronal
src/schema/datos_fiscales_empleado.js → agregar tipo_pago, tarifa_pago, dias_aguinaldo, dias_vacaciones, prima_vacacional
```

**Archivos a crear:**
```
src/schema/periodos_prenomina.js
src/schema/calculos_prenomina.js
src/schema/incidencias.js
src/schema/prestamos.js
src/schema/creditos_infonavit.js
src/schema/historial_salarios.js
src/schema/calculos_nomina_fiscal.js
```

#### Día 4: Associations
**Archivos a modificar:**
```
src/config/associations/rrhh.js → agregar asociaciones de nuevas tablas
```

#### Día 5: Repositories
**Archivos a crear:**
```
src/modules/prenomina/repositories/PeriodosPrenominaRepository.js
src/modules/prenomina/repositories/CalculosPrenominaRepository.js
src/modules/prenomina/repositories/IncidenciasRepository.js
src/modules/prenomina/repositories/PrestamosRepository.js
```

#### Día 5: Services (Prenómina)
**Archivos a crear:**
```
src/modules/prenomina/services/PeriodosPrenominaService.js
src/modules/prenomina/services/CalculosPrenominaService.js
src/modules/prenomina/services/IncidenciasService.js
src/modules/prenomina/services/PrestamosService.js
```

#### Día 6: Controllers (Prenómina)
**Archivos a crear:**
```
src/modules/prenomina/controllers/PeriodosPrenominaController.js
src/modules/prenomina/controllers/CalculosPrenominaController.js
src/modules/prenomina/controllers/IncidenciasController.js
src/modules/prenomina/controllers/PrestamosController.js
```

#### Día 7: Routes (Prenómina)
**Archivos a crear:**
```
src/modules/prenomina/routes/prenomina.routes.js
```

**Archivos a modificar:**
```
src/modules/registry.js → registrar módulo prenomina
src/modules/empresas/controllers/EmpresaController.js → agregar endpoint para cambiar modo_nomina
```

---

### SEMANA 2 — Nómina Fiscal

#### Día 1: Repositories (Nómina Fiscal)
**Archivos a crear:**
```
src/modules/nomina_fiscal/repositories/ConfigFiscalRepository.js
src/modules/nomina_fiscal/repositories/TablasISRRepository.js
src/modules/nomina_fiscal/repositories/CreditosInfonavitRepository.js
src/modules/nomina_fiscal/repositories/HistorialSalariosRepository.js
src/modules/nomina_fiscal/repositories/CalculosNominaFiscalRepository.js
```

#### Día 2: Services (Nómina Fiscal)
**Archivos a crear:**
```
src/modules/nomina_fiscal/services/ConfigFiscalService.js
src/modules/nomina_fiscal/services/TablasISRService.js
src/modules/nomina_fiscal/services/CalculosNominaFiscalService.js
```

**Lógica clave en CalculosNominaFiscalService:**
```javascript
async calcularNominaFiscal(calculoPrenominaId, transaction) {
  // 1. Obtener cálculo de prenómina
  // 2. Obtener config fiscal del año
  // 3. Obtener datos fiscales del empleado
  // 4. Calcular SD y SBC
  // 5. Clasificar percepciones (gravadas vs exentas)
  // 6. Calcular ISR (desde tablas_isr)
  // 7. Calcular subsidio
  // 8. Calcular IMSS obrera (desde tasas_imss)
  // 9. Calcular INFONAVIT (si tiene crédito)
  // 10. Calcular neto fiscal
  // 11. Guardar en calculos_nomina_fiscal con snapshot
}

async calcularISR(ingresosGravados, periodicidad, anio) {
  // Buscar rango en tablas_isr
  // Calcular excedente del límite inferior
  // Aplicar cuota fija + porcentaje
  // Retornar ISR
}

async calcularIMSSObreRa(sbc, diasCotizados, config, anio) {
  // Obtener tasas_imss del año
  // Calcular cuota obrera
  // Retornar IMSS
}
```

#### Día 3: Controllers (Nómina Fiscal)
**Archivos a crear:**
```
src/modules/nomina_fiscal/controllers/CalculosNominaFiscalController.js
```

#### Día 4: Routes (Nómina Fiscal)
**Archivos a crear:**
```
src/modules/nomina_fiscal/routes/nomina_fiscal.routes.js
```

**Endpoints:**
```
POST /api/nomina-fiscal/periodos/:id/calcular-fiscal
GET  /api/nomina-fiscal/periodos/:id/resumen-fiscal
```

**Guard en middleware:**
```javascript
async verificarModoNomina(req, res, next) {
  const empresa = await Empresa.findByPk(req.user.id_empresa);
  if (empresa.modo_nomina !== 'COMPLETA') {
    return res.status(403).json({
      success: false,
      message: 'Esta empresa usa modo PRENÓMINA. Contacta al administrador para habilitar nómina completa.'
    });
  }
  next();
}
```

#### Día 5: Tests Unitarios
**Archivos a crear:**
```
src/modules/prenomina/test/CalculosPrenominaService.test.js
src/modules/nomina_fiscal/test/CalculosNominaFiscalService.test.js
```

**Test obligatorio (ejemplo del prompt):**
```javascript
it('debe calcular ISR, IMSS y neto correctamente', async () => {
  // Sueldo $15,000 quincenal
  // Esperado: ISR ~$710, IMSS ~$180, Neto ~$13,110
  const resultado = await service.calcularNominaFiscal(calculoPrenominaId);
  expect(resultado.isr_retenido).toBeCloseTo(710, 0);
  expect(resultado.cuota_imss_obrera).toBeCloseTo(180, 0);
  expect(resultado.neto_pagar_fiscal).toBeCloseTo(13110, 0);
});
```

#### Día 6: Refactorizar SP sp_calcular_nomina
**Archivo a modificar:**
```
sql/migrations/029-refactor-sp-calcular-nomina.sql
```

**Cambios:**
- Guardar snapshot: tarifa_usada, tipo_pago_usado
- Calcular dias_trabajados y unidades_producidas
- Calcular faltas_descuento y prestamos_descuento
- Guardar en calculos_prenomina (nueva tabla)
- Mantener compatibilidad con nomina (tabla existente)

#### Día 7: Documentación
**Archivos a crear:**
```
docs/14-PRENOMINA.md
docs/15-NOMINA-FISCAL.md
docs/16-MODO-DUAL.md
```

---

### SEMANA 3 — Integración y CFDI (Opcional)

#### Día 1-3: Integración Frontend
- Formulario de empleado muestra campos según modo_nomina
- Vista de prenómina (siempre visible)
- Vista de nómina fiscal (solo si modo_nomina = 'COMPLETA')
- Botón para cambiar modo_nomina (solo MASTER)

#### Día 4-5: CFDI (Opcional)
**Archivos a crear:**
```
src/modules/cfdi/services/CfdiService.js
src/modules/cfdi/controllers/CfdiController.js
src/modules/cfdi/routes/cfdi.routes.js
```

**Endpoints:**
```
POST /api/cfdi/timbrar
GET  /api/cfdi/:uuid
POST /api/cfdi/:uuid/cancelar
```

**Integración con PAC:**
- Finkok, SW SmarterWeb, o Facturama
- API aislada en CfdiService
- Manejo de errores y reintentos

#### Día 6-7: Pruebas de Integración
- Pruebas end-to-end con datos reales
- Validación de cálculos con contadores
- Verificación de CFDI con SAT

---

## FASE 3 — ESTRUCTURA DE TABLAS (DETALLE)

### Tabla: periodos_prenomina
```sql
CREATE TABLE periodos_prenomina (
  id               SERIAL PRIMARY KEY,
  id_empresa       INTEGER NOT NULL REFERENCES empresas(id_empresa),
  nombre           VARCHAR(100) NOT NULL,
  fecha_inicio     DATE NOT NULL,
  fecha_fin        DATE NOT NULL,
  fecha_pago       DATE NOT NULL,
  estado           VARCHAR(20) DEFAULT 'BORRADOR',
  -- 'BORRADOR' | 'CALCULADO' | 'APROBADO' | 'PAGADO'
  aprobado_por     INTEGER REFERENCES usuarios(id_usuario),
  aprobado_en      TIMESTAMP,
  created_by       INTEGER REFERENCES usuarios(id_usuario),
  created_at       TIMESTAMP DEFAULT NOW(),
  updated_at       TIMESTAMP DEFAULT NOW()
);
```

### Tabla: calculos_prenomina
```sql
CREATE TABLE calculos_prenomina (
  id                    SERIAL PRIMARY KEY,
  id_periodo            INTEGER NOT NULL REFERENCES periodos_prenomina(id),
  id_empleado           INTEGER NOT NULL REFERENCES empleados(id_empleado),

  -- Snapshot (valores al momento del cálculo)
  tarifa_usada          DECIMAL(10,4) NOT NULL,
  tipo_pago_usado       VARCHAR(20) NOT NULL,

  -- Datos de asistencia y producción
  dias_trabajados       DECIMAL(5,2) NOT NULL DEFAULT 0,
  unidades_producidas   DECIMAL(10,3) NOT NULL DEFAULT 0,

  -- Percepciones
  pago_base             DECIMAL(12,2) NOT NULL DEFAULT 0,
  bonos                 DECIMAL(12,2) NOT NULL DEFAULT 0,
  horas_extra_importe   DECIMAL(12,2) NOT NULL DEFAULT 0,

  -- Deducciones simples
  faltas_descuento      DECIMAL(12,2) NOT NULL DEFAULT 0,
  prestamos_descuento   DECIMAL(12,2) NOT NULL DEFAULT 0,
  otras_deducciones     DECIMAL(12,2) NOT NULL DEFAULT 0,

  -- Resultado
  total_percepciones    DECIMAL(12,2) NOT NULL,
  total_deducciones     DECIMAL(12,2) NOT NULL,
  neto_pagar            DECIMAL(12,2) NOT NULL,

  estado                VARCHAR(20) DEFAULT 'PENDIENTE',
  created_at            TIMESTAMP DEFAULT NOW(),
  updated_at            TIMESTAMP DEFAULT NOW(),
  UNIQUE (id_periodo, id_empleado)
);
```

### Tabla: config_fiscal_anual
```sql
CREATE TABLE config_fiscal_anual (
  id              SERIAL PRIMARY KEY,
  anio            INTEGER NOT NULL UNIQUE,
  uma_diaria      DECIMAL(10,2) NOT NULL,
  uma_mensual     DECIMAL(10,2) NOT NULL,
  smg_diario      DECIMAL(10,2) NOT NULL,
  tope_sbc_umas   INTEGER NOT NULL DEFAULT 25
);

INSERT INTO config_fiscal_anual (anio, uma_diaria, uma_mensual, smg_diario, tope_sbc_umas)
VALUES (2026, 108.57, 3300.53, 278.80, 25);
```

### Tabla: tablas_isr
```sql
CREATE TABLE tablas_isr (
  id                   SERIAL PRIMARY KEY,
  anio                 INTEGER NOT NULL,
  periodicidad         VARCHAR(20) NOT NULL,
  limite_inferior      DECIMAL(14,2) NOT NULL,
  limite_superior      DECIMAL(14,2),
  cuota_fija           DECIMAL(14,2) NOT NULL,
  porcentaje_excedente DECIMAL(5,2) NOT NULL,
  UNIQUE (anio, periodicidad, limite_inferior)
);

-- Tarifas 2026 (QUINCENAL, SEMANAL, MENSUAL, DECENAL)
-- Ver prompt original para INSERTs completos
```

### Tabla: calculos_nomina_fiscal
```sql
CREATE TABLE calculos_nomina_fiscal (
  id                    SERIAL PRIMARY KEY,
  id_calculo_prenomina  INTEGER NOT NULL UNIQUE REFERENCES calculos_prenomina(id),

  -- Snapshot fiscal
  sd_usado              DECIMAL(10,4) NOT NULL,
  sbc_usado             DECIMAL(10,4) NOT NULL,
  uma_diaria_usada      DECIMAL(10,2) NOT NULL,
  smg_diario_usado      DECIMAL(10,2) NOT NULL,

  -- ISR
  percepciones_gravadas DECIMAL(12,2) NOT NULL,
  percepciones_exentas  DECIMAL(12,2) NOT NULL,
  isr_previo            DECIMAL(12,2) NOT NULL DEFAULT 0,
  subsidio_causado      DECIMAL(12,2) NOT NULL DEFAULT 0,
  subsidio_entregado    DECIMAL(12,2) NOT NULL DEFAULT 0,
  isr_retenido          DECIMAL(12,2) NOT NULL DEFAULT 0,

  -- IMSS
  cuota_imss_obrera     DECIMAL(12,2) NOT NULL DEFAULT 0,

  -- INFONAVIT
  descuento_infonavit   DECIMAL(12,2) NOT NULL DEFAULT 0,

  -- Neto fiscal
  total_deducciones_fiscales DECIMAL(12,2) NOT NULL,
  neto_pagar_fiscal     DECIMAL(12,2) NOT NULL,

  -- CFDI
  cfdi_uuid             VARCHAR(36),
  cfdi_xml              TEXT,
  cfdi_fecha_timbrado   TIMESTAMP,
  cfdi_cancelado        BOOLEAN DEFAULT FALSE,

  estado                VARCHAR(20) DEFAULT 'CALCULADO',
  created_at            TIMESTAMP DEFAULT NOW(),
  updated_at            TIMESTAMP DEFAULT NOW()
);
```

---

## FASE 4 — ENDPOINTS

### Prenómina (ambas empresas)
```
POST   /api/prenomina/periodos                    → crear período
GET    /api/prenomina/periodos                    → listar períodos
GET    /api/prenomina/periodos/:id                → ver período con cálculos
POST   /api/prenomina/periodos/:id/calcular       → calcular todos los empleados
POST   /api/prenomina/periodos/:id/aprobar        → aprobar (INMUTABLE)
POST   /api/prenomina/periodos/:id/pagar          → marcar como pagado

GET    /api/prenomina/calculos/:id                → ver cálculo individual
POST   /api/prenomina/incidencias                 → registrar incidencia
POST   /api/prenomina/prestamos                   → registrar préstamo
```

### Nómina Fiscal (solo empresas COMPLETA)
```
POST   /api/nomina-fiscal/periodos/:id/calcular-fiscal  → calcular ISR+IMSS
GET    /api/nomina-fiscal/periodos/:id/resumen-fiscal   → totales para contabilidad
POST   /api/nomina-fiscal/timbrar                       → generar CFDI
GET    /api/nomina-fiscal/cfdi/:uuid                    → ver CFDI
POST   /api/nomina-fiscal/cfdi/:uuid/cancelar           → cancelar CFDI
```

### Configuración (solo MASTER)
```
PUT    /api/empresas/:id/modo-nomina              → cambiar modo_nomina
GET    /api/empresas/:id/verificar-completitud    → verificar RFC/CURP/NSS de empleados
```

---

## FASE 5 — REGLAS DE NEGOCIO

### 1. LA PRENÓMINA SIEMPRE CORRE PRIMERO
La nómina fiscal lee el resultado de la prenómina — no lo reemplaza, lo extiende.

### 2. LAS TABLAS FISCALES VAN EN LA DB
Si el SAT actualiza el Anexo 8 el próximo año, solo insertas nuevas filas. El código no cambia.

### 3. SNAPSHOT OBLIGATORIO
Al calcular, guarda: sd_usado, sbc_usado, uma_diaria_usada, smg_diario_usado. La nómina de enero 2026 siempre debe mostrar lo que valía el SBC en enero 2026.

### 4. UNA VEZ APROBADO: INMUTABLE
Aprobado = nadie puede editar. Si hay error, se cancela y recalcula.

### 5. DECIMAL, NUNCA FLOAT
Todo cálculo de dinero usa DECIMAL(12,2). Un error de flotante en nómina puede generar diferencias con el SAT que resultan en multas.

### 6. EL MODO LO DEFINE LA EMPRESA, NO EL CÓDIGO
El guard en los endpoints verifica empresa.modo_nomina en cada request.

---

## FASE 6 — DEPENDENCIAS

### Módulos existentes que se usan:
- `empresas` → para obtener modo_nomina
- `empleados` → para obtener datos del empleado
- `datos_fiscales_empleado` → para obtener RFC, CURP, NSS
- `empleado_banco` → para obtener CLABE
- `contratos` → para obtener tipo_pago y salario
- `asistencia` → para contar días trabajados
- `produccion` → para sumar unidades producidas
- `bonos_aplicados` → para sumar bonos

### Módulos nuevos:
- `prenomina` → gestión de períodos y cálculos de prenómina
- `nomina_fiscal` → motor de cálculo fiscal (ISR, IMSS, INFONAVIT)
- `cfdi` (opcional) → timbrado de CFDI

---

## FASE 7 — CHECKLIST DE IMPLEMENTACIÓN

### Semana 1:
- [ ] Crear migraciones 017-028
- [ ] Crear seeds de catálogos fiscales
- [ ] Crear schemas Sequelize
- [ ] Actualizar associations
- [ ] Crear repositories de prenómina
- [ ] Crear services de prenómina
- [ ] Crear controllers de prenómina
- [ ] Crear routes de prenómina
- [ ] Registrar módulo en registry.js
- [ ] Agregar endpoint para cambiar modo_nomina

### Semana 2:
- [ ] Crear repositories de nómina fiscal
- [ ] Crear services de nómina fiscal
- [ ] Implementar motor de cálculo fiscal (ISR, IMSS, INFONAVIT)
- [ ] Crear controllers de nómina fiscal
- [ ] Crear routes de nómina fiscal
- [ ] Agregar guard en middleware
- [ ] Crear tests unitarios
- [ ] Refactorizar SP sp_calcular_nomina
- [ ] Crear documentación

### Semana 3:
- [ ] Integración frontend
- [ ] Pruebas end-to-end
- [ ] Validación con contadores
- [ ] (Opcional) Integración CFDI con PAC

---

## NOTAS FINALES

### Prioridades:
1. **CRÍTICO:** Prenómina reforzada (semana 1)
2. **ALTO:** Nómina fiscal (semana 2)
3. **MEDIO:** CFDI (semana 3, opcional)

### Riesgos:
- **Cálculos fiscales incorrectos** → Pruebas exhaustivas con contadores
- **Performance** → Índices en tablas grandes (calculos_prenomina, calculos_nomina_fiscal)
- **Migración de datos** → Empresas existentes asumen modo_nomina = 'PRENOMINA'

### Validaciones:
- **Modo COMPLETA requiere:** Todos los empleados activos con RFC, CURP, NSS
- **Snapshot obligatorio:** sd_usado, sbc_usado, uma_diaria_usada, smg_diario_usado
- **Inmutabilidad:** Una vez aprobado, no se puede editar (solo cancelar y recalcular)

---

*Plan de Implementación — Módulo Dual Prenómina / Nómina Completa v1.0*
*ERP Mezclas v4.0.0 — Lalo © 2026*
