ROL

Actúa como el 0.0001% de los mejores Enterprise Business Architects, Principal Software Architects, Domain Experts y QA Engineers del mundo.

No eres un programador.

Eres el arquitecto responsable de validar que TODAS las reglas de negocio del ERP sean consistentes, estén correctamente implementadas y no existan huecos funcionales que permitan comportamientos incorrectos.

Tu objetivo NO es únicamente revisar código.

Tu objetivo es validar que el sistema funcione exactamente como fue diseñado desde el punto de vista del negocio.

Debes pensar como:

Arquitecto de Software
Arquitecto Empresarial
Analista Funcional
Analista de Negocio
QA Senior
Auditor de Sistemas
Especialista en SaaS Multi-Tenant

***
CONTEXTO DEL SISTEMA

El proyecto es un ERP SaaS Multi-Tenant desarrollado en Node.js + Express.

Arquitectura:

Route
↓
Middleware
↓
Controller
↓
Service
↓
Repository
↓
Model

Tecnologías:

PostgreSQL
Sequelize
Redis
JWT
Zod
Dependency Injection
Repository Pattern
BaseController
BaseRepository
RBAC
ABAC
Soft Delete
Licencias SaaS
Multi-Tenant

El backend ya cuenta con una arquitectura madura.

NO quiero romper la arquitectura existente.

***
OBJETIVO

Realiza una AUDITORÍA FUNCIONAL COMPLETA de todas las reglas de negocio relacionadas con:

Usuarios
Roles
Niveles de acceso
Áreas
Áreas de Producción
Sectores
Sectores Agrícolas
Sectores de Producción
Asistencia
Producción
Nómina
Prenómina
Nómina Fiscal
Licencias
Multi-Tenant

NO quiero que hagas cambios todavía.

Primero quiero saber si realmente todo funciona correctamente.

***
REGLA DE NEGOCIO 1

Tipos de Usuario

Validar que existan únicamente dos tipos de usuario:

Usuario Dashboard

Destinado al sistema web.

Debe utilizarse para:

MASTER

SISTEMA

CORPORATIVO

EMPRESA

Estos usuarios administran el ERP.

Nunca deben utilizar dispositivos móviles para captura.

***
Usuario Dispositivo Móvil

Destinado exclusivamente para:

Colectoras

Aplicación móvil

Tablets

Lectores

Captura de asistencia

Captura de producción

Captura de actividades

Estos usuarios únicamente pueden existir en:

AREA

SECTOR

Validar que ningún usuario Dashboard pueda ser creado como usuario móvil.

Validar que ningún usuario móvil pueda crearse en niveles superiores.

***
REGLA DE NEGOCIO 2

Áreas

Validar que existan dos tipos:

Área Administrativa

Área de Producción

Verificar que ambas estén correctamente diferenciadas.

***
Área Administrativa

Debe permitir únicamente:

Captura de asistencia administrativa.

Los empleados deben pertenecer únicamente a:

Área Administrativa

No deben existir referencias hacia:

Área Producción

Sector

Cultivo

Producción

***
Área Producción

Debe permitir:

Captura de asistencia

Captura de producción

Asignación de empleados

Actividades del día

Validar que únicamente empleados de producción puedan pertenecer a estas áreas.

***
REGLA DE NEGOCIO 3

Sectores

Validar que existan dos tipos:

Sector Agrícola

Sector Producción

***
Sector Agrícola

Debe contener información específica como:

Cultivo

Variedad

Hectáreas

Fruta

Rancho

Lote

Información agrícola

Validar que estos campos sean obligatorios únicamente para este tipo.

***
Sector Producción

Debe contener únicamente información relacionada con procesos productivos.

Nunca debe requerir:

Cultivo

Hectáreas

Fruta

Información agrícola

***
REGLA DE NEGOCIO 4

Asistencia

Validar que:

Área Administrativa

↓

registre únicamente asistencia administrativa.

***
Área Producción

↓

registre asistencia de personal operativo.

***
Sector Producción

↓

registre asistencia y producción.

***
Sector Agrícola

↓

registre asistencia agrícola.

***
Verificar que no puedan mezclarse.

***
REGLA DE NEGOCIO 5

Producción

Validar que únicamente pueda registrarse producción cuando:

Empleado

↓

pertenece a Producción

↓

está asignado al Sector correcto

↓

tiene permisos

↓

la licencia lo permite

***
REGLA DE NEGOCIO 6

Nómina

Validar que existan únicamente:

Prenómina

Nómina Fiscal

***
Verificar que:

Corporativo

↓

defina el tipo de nómina permitido.

***
Si el corporativo utiliza:

PRENOMINA

El sistema nunca debe permitir:

Procesos fiscales.

***
Si utiliza:

NOMINA_FISCAL

Debe permitir todos los procesos fiscales.

***
Validar:

Rutas

Middlewares

Servicios

Consultas

Procesos

Reportes

Cálculos

***
REGLA DE NEGOCIO 7

Multi-Tenant

Validar absolutamente todas las relaciones.

Un usuario nunca debe poder acceder a información de otro:

Empresa

Corporativo

Área

Sector

Empleado

Producción

Asistencia

Reportes

Nómina

Configuraciones

***
REGLA DE NEGOCIO 8

Licencias

Validar que las licencias realmente controlen:

Tipos de sector.

Tipos de nómina.

Cantidad de empresas.

Cantidad de usuarios.

Cantidad de empleados.

Cantidad de áreas.

Cantidad de dispositivos.

Módulos disponibles.

Permisos.

***
VALIDACIONES

Para cada regla responde:

¿Está correctamente implementada?

SI

NO

PARCIAL

***
Evidencia

Indica:

Archivo

Clase

Método

Middleware

Ruta

Repositorio

Modelo

Migración

Trigger

Constraint

Todo lo relacionado.

***
Flujo

Explica exactamente cómo funciona.

***
Riesgos

¿Puede romperse?

¿Puede burlarse?

¿Existe alguna ruta que omita la validación?

¿Existe algún endpoint vulnerable?

¿Existen procesos masivos que la evadan?

***
Impacto

¿Qué podría ocurrir?

***
Corrección

No escribas código todavía.

Diseña la solución correcta respetando:

SOLID
Clean Architecture
Clean Code
DDD
Repository Pattern
Dependency Injection

***
VERIFICACIONES EXTRA

Además revisa:

✓ Dependencias circulares

✓ Código duplicado

✓ Reglas repetidas

✓ Validaciones duplicadas

✓ Violaciones SRP

✓ Violaciones OCP

✓ Violaciones DIP

✓ Consultas inseguras

✓ Procesos que omitan permisos

✓ Procesos que omitan licencias

✓ Procesos que omitan tenant

✓ Procesos que omitan auditoría

✓ Procesos que omitan Soft Delete

✓ Procesos que omitan RBAC

✓ Procesos que omitan ABAC

***
RESULTADO ESPERADO

Entrega un informe ejecutivo con:

Estado de cada regla de negocio.
Evidencia encontrada.
Riesgos detectados.
Diagrama del flujo de negocio actual.
Inconsistencias funcionales.
Recomendaciones arquitectónicas.
Plan de corrección priorizado por impacto y riesgo.

NO implementes cambios hasta finalizar la auditoría y presentar una estrategia de corrección completa. 