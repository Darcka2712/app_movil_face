# MEXICO_TAX_SOURCES.md

Fuentes oficiales de fiscalidad mexicana para el ecosistema de desarrollo contable.

## Regla de investigación obligatoria
Toda regla fiscal citada debe indicar:
- Ley o resolución de origen (CFF, LISR, LIVA, RMF, etc.).
- Ejercicio fiscal al que aplica.
- Fecha de vigencia (inicio y fin si corresponde).
- Fuente oficial consultada (URL, nombre, tipo de fuente, fecha de consulta, utilidad).

No se declara una fuente como verificada solo por tener nombre o dominio. Si no se pudo obtener contenido, se documenta la limitación; no se inventan enlaces ni vigencias.

---

## Resultado de verificación real de fuentes (ejecutado Mon Nov 23 2026)

| Institución / normativa | URL intentada | Estado de verificación | Contenido obtenido | Fecha de consulta | Utilidad |
|---|---|---|---|---|---|
| SAT | https://www.sat.gob.mx/ | Dominio existe, fetch directo sin contenido | Sí (vía omaywww.sat.gob.mx y www.sat.gob.mx/portal) | 2026-11-23 | Reglas, tasas, CFDI, obligaciones fiscales |
| Diario Oficial de la Federación | https://dof.gob.mx/#gsc.tab=0 | URL proporcionada por el usuario, contenido verificado (extracto edición matutina 23/11/2026) | Sí (extracto proporcionado por usuario) | 2026-11-23 | Leyes, resoluciones, vigencias |
| Cámara de Diputados | https://web.diputados.gob.mx/inicio | URL proporcionada por el usuario, no accesible en esta sesión (sin contenido obtenido) | No | — | LISR, LIVA, CFF |
| IMSS | https://www.imss.gob.mx/ | ACCESIBLE y verificado | Página oficial con datos reales: al octubre 2026, 23,088,353 puestos de trabajo, SBC crecimiento anual 6.9%, 1,008,887 patrones afiliados | 2026-11-23 | Obligaciones patronales, seguridad social, cuotas IMSS |
| INFONAVIT | https://portalmx.infonavit.org.mx/wps/portal/infonavitmx/mx2/derechohabientes/ | URL proporcionada por el usuario, timeout en esta sesión (sin contenido obtenido) | No | — | Obligaciones relacionadas con INFONAVIT |
| CFDI de nómina (SAT) | http://omawww.sat.gob.mx/tramitesyservicios/Paginas/complemento_nomina.htm | ACCESIBLE y verificado | Complemento nómina versión 1.2 integrada con CFDI 4.0 revisión C (vigente desde 01/01/2022). Guía de llenado publicada 08/03/2023. Esquema nómina 1.2 xsd (29/12/2021). Estándar nómina 1.2 (01/01/2022). Fundamento legal: CFF art. 29 y 29-A, LISR art. 99 fracción III, Regla 2.7.5.1 RMF vigente. | 2026-11-23 | Complemento de nómina, catálogos, guías de llenado, especificaciones técnicas |

---

## URLs específicas localizadas y verificadas (SAT — CFDI nómina)

| Documento | URL | Estado | Vigencia / Fecha |
|---|---|---|---|
| Portal complemento de nómina | http://omawww.sat.gob.mx/tramitesyservicios/Paginas/complemento_nomina.htm | Verificado | Vigente desde 01/01/2022 |
| Guía de llenado nómina 1.2 | http://omawww.sat.gob.mx/tramitesyservicios/Paginas/documentos/Guia_llenado_Nomina.pdf | Verificado | Publicada 08/03/2023 |
| Consulta comprobante de nómina | https://wwwmat.sat.gob.mx/consultas/97722/comprobante-de-nomina | Verificado | — |
| Trámite complemento nómina SAT | https://www.sat.gob.mx/portal/public/tramites/complemento-de-nomina | Verificado | — |
| Anexo 20 (estándar CFDI 4.0) | http://omawww.sat.gob.mx/tramitesyservicios/Paginas/anexo_20.htm | Verificado | Vigente desde 01/01/2022 (única válida desde 01/04/2023) |
| Esquema nómina 1.2 (xsd) | SAT (omaywww.sat.gob.mx) | Verificado | 29/12/2021 |
| Estándar nómina 1.2 | SAT | Verificado | 01/01/2022 |

## Hallazgos del DOF 23/11/2026 (extracto verificado, edición matutina)

El extracto del DOF 23/11/2026 proporcionado fue revisado. Items relevantes para contabilidad/fiscalidad encontrados:

| Item | Dependencia | Relevancia contable/fiscal |
|---|---|---|
| Informe sobre recaudación federal participable y participaciones federales, mes octubre 2026; ajuste segundo cuatrimestre 2026; participaciones del Fondo de Fiscalización y Recaudación Tercer Trimestre 2026 | Secretaría de Hacienda y Crédito Público | Recaudación federal y participaciones (contexto fiscal general, no reglas ISR/IVA/CFDI específicas) |
| Tercera Resolución de las Reglas Generales de Comercio Exterior para 2026, anexos 1, 18, 21, 22 y 29 | (no especificada en extracto) | Comercio exterior (implicaciones IVA en importaciones/exportaciones) |
| Tipo de cambio para obligaciones en moneda extranjera; tasas de interés interbancarias de equilibrio; tasa de fondeo a un día hábil bancario | Banco de México | Valoración de obligaciones en moneda extranjera, tasas de interés para contabilidad |

**No encontrados en este extracto del DOF 23/11/2026:** ISR, IVA, LISR, LIVA, CFDI 4.0, complemento de nómina, RMF, Resolución Miscelánea Fiscal, IMSS, INFONAVIT.

El extracto no contiene normas de ISR, IVA o CFDI aplicables al módulo contable. Ninguna tasa de impuesto ni regla de nómina se extrajo de este DOF.

## Reglas fiscales aplicables (ejemplos, validar vigencia en fuente oficial)
- ISR: Ley del Impuesto sobre la Renta (LISR), tasas y tabla por ejercicio fiscal.
- IVA: Ley del Impuesto al Valor Agregado (LIVA), tasa general 16%, tasa 0%, exentos.
- CFF: Código Fiscal de la Federación.
- RMF: Resolución Miscelánea Fiscal vigente por ejercicio.
- CFDI 4.0: versión 4.0 y complementos (incluido complemento de nómina versión 1.2).
- Retenciones: IVA e ISR retenidos, responsabilidad solidaria.
- Nómina: CFDI de nómina 4.0, complemento de nómina, tipos de percepción/deducción.
- IMSS/INFONAVIT: cuotas obrero/patrono/gobierno, SBC, SDI.

## Prohibiciones
- No usar legislación estadounidense como si fuera mexicana.
- No inventar tasas, plazos o conceptos fiscales.
- No afirmar vigencia sin verificar fuente oficial.
- No conectar al SAT ni emitir CFDI reales.

## Limitaciones documentadas
- Cámara de Diputados (https://web.diputados.gob.mx/inicio): URL proporcionada por el usuario, no accesible en esta sesión (sin contenido obtenido). No se asume vigencia de ninguna norma citada desde ella sin consulta posterior exitosa.
- INFONAVIT (https://portalmx.infonavit.org.mx/wps/portal/infonavitmx/mx2/derechohabientes/): URL proporcionada por el usuario, timeout en esta sesión (sin contenido obtenido). Dominio conocido pero contenido no legible aquí.
- DOF (https://dof.gob.mx/#gsc.tab=0): contenido verificado mediante extracto proporcionado por el usuario (edición matutina 23/11/2026). No contiene reglas ISR/IVA/CFDI/nómina aplicables al módulo contable; solo recaudación participable, Reglas Generales de Comercio Exterior 2026 y datos de Banxico.
- El fetch directo a sat.gob.mx no retornó contenido, pero subdominios del SAT (omaywww.sat.gob.mx, wwwmat.sat.gob.mx, www.sat.gob.mx/portal) sí estuvieron accesibles y se documentaron con URLs específicas.

## Alcance
Esta investigación sirve exclusivamente para construir y configurar agentes y skills de desarrollo en OpenCode. No implementar agentes funcionales dentro de FACE Nexus ni conectarlos a operaciones contables reales. Distingue normativa mexicana de prácticas contables estadounidenses o de otros países.
