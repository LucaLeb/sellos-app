# Plan de Implementación — Etapa 2 (Comercios)

> **Estado:** implementada y verificada. Docker/Nginx sigue diferido ([ADR-0002](../decisions/ADR-0002-diferimiento-docker-nginx.md)).

## Objetivo

Incorporar la gestión real de comercios (tenants): perfil comercial, sucursales con horarios, equipo con roles internos, alta autoservicio con aprobación y gobernanza desde superadministración, manteniendo aislamiento estricto entre comercios y autorización en backend.

## Modelo de datos agregado

Migración versionada: `apps/api/prisma/migrations/20261128140000_etapa2_comercios`.

- `TenantStatus` ahora incluye `PENDING` (default permanece `ACTIVE`; el alta autoservicio crea explícitamente `PENDING`).
- `tenant_categories`: catálogo de rubros con `slug` único y `sort_order`. La migración siembra 5 categorías base (gastronomía, almacenes, salud, indumentaria, servicios).
- `merchant_profiles`: perfil comercial 1:1 con tenant (categoría, descripción, contacto, dirección, logo/portada como URL).
- `branches`: sucursales por tenant con `status ACTIVE/INACTIVE` (baja lógica), `is_primary` y domicilio/teléfono.
- `business_hours`: horarios por sucursal y día (`day_of_week` 0–6, minutos de apertura/cierre, `is_closed`), único por sucursal+día.

## API implementada (`/api/v1`)

| Método | Ruta | Roles |
| --- | --- | --- |
| GET | `/tenant-categories` | cualquier usuario autenticado |
| POST | `/tenants` | usuario autenticado (alta autoservicio → `PENDING`, creador `OWNER`) |
| GET | `/tenants/:tenantId/profile` | cualquier miembro activo |
| PUT | `/tenants/:tenantId/profile` | OWNER, ADMIN |
| GET | `/tenants/:tenantId/branches` | cualquier miembro activo |
| POST | `/tenants/:tenantId/branches` | OWNER, ADMIN |
| PATCH | `/tenants/:tenantId/branches/:branchId` | OWNER, ADMIN |
| DELETE | `/tenants/:tenantId/branches/:branchId` | OWNER, ADMIN (baja lógica) |
| GET | `/tenants/:tenantId/members` | OWNER, ADMIN, MANAGER |
| POST | `/tenants/:tenantId/members` | OWNER, ADMIN |
| PATCH | `/tenants/:tenantId/members/:memberId` | OWNER, ADMIN |
| DELETE | `/tenants/:tenantId/members/:memberId` | OWNER, ADMIN (suspensión) |
| GET | `/admin/tenants` | platform admin |
| POST | `/admin/tenants` | platform admin |
| PATCH | `/admin/tenants/:tenantId/status` | platform admin |

### Reglas de autorización

- `JwtAuthGuard` valida identidad y estado del usuario en cada request.
- `TenantMemberGuard` resuelve la membresía desde la base de datos; nunca acepta `tenant_id` del frontend. Exige membresía `ACTIVE` y tenant `ACTIVE`.
- Jerarquía de equipo:
  - OWNER puede asignar/administrar cualquier rol.
  - ADMIN solo puede administrar y asignar MANAGER/EMPLOYEE.
  - Nadie puede modificar su propia membresía (evita autobloqueo).
  - Siempre debe quedar al menos un OWNER activo.
- OWNER/ADMIN crean y editan perfil y sucursales. MANAGER puede consultar el equipo; EMPLOYEE solo lectura de perfil/sucursales.
- Superadministración exclusiva mediante `PlatformAdminGuard` + `RequirePlatformAdmin`.

### Seguridad y consistencia

- Slugs de comercio generados por `slugify` (shared-utils) con reintento ante colisión.
- Contraseñas iniciales de nuevos integrantes con Argon2id; nunca se devuelven ni se registran en auditoría.
- Operaciones sensibles auditadas: `MERCHANT_REGISTRATION_REQUESTED`, `MERCHANT_PROFILE_UPDATED`, `MERCHANT_BRANCH_CREATED/UPDATED/DEACTIVATED`, `MERCHANT_MEMBER_ADDED/UPDATED/DEACTIVATED`, `TENANT_CREATED`, `TENANT_STATUS_CHANGED`.
- Sucursal principal única por comercio (se desmarca la anterior en transacción).
- Todas las consultas por `branchId`/`memberId` validan pertenencia al tenant del contexto (404/403 ante cruces).

## Frontend

- Panel Comercio:
  - Perfil del comercio (categoría, contacto, dirección, URLs de logo/portada).
  - Sucursales con editor de horarios por día, marca de principal y baja lógica.
  - Equipo: alta de miembros, cambio de rol, suspensión/reactivación.
  - Alta autoservicio del comercio cuando el usuario no tiene membresías.
  - Estado `PENDING`/`SUSPENDED` del tenant reflejado en `/auth/me` y bloqueando operación.
- Superadmin:
  - Listado de comercios con filtro por estado/búsqueda.
  - Alta directa de comercio con propietario opcional.
  - Aprobar/activar, suspender y marcar pendiente.

## Verificación

- `npm run build`, `npm run typecheck`, `npm run lint`: OK.
- Unitarias: API 64, web 30, paquetes compartidos 16.
- E2E API (`apps/api/test/merchants.e2e-spec.ts`): 6 escenarios (perfil, sucursales, equipo, alta PENDING/aprobación, superadmin y auditoría).
- E2E de API totales: 16 tests.
- Suite E2E opaca existente: 101/101 tests.

## Fuera de alcance / pendientes

- Subida de archivos multimedia (hoy logo/portada son URL).
- Invitaciones por email con token y expiración (hoy alta directa con contraseña inicial).
- Horarios que cruzan medianoche (validación exige apertura < cierre).
- Límites por plan/suscripción (Etapa 7) y directorio público (Etapa 6).
- Próximo paso sugerido: Etapa 3 (Consumidores y QR).
