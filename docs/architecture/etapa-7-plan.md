# Plan de Implementación — Etapa 7 (Monetización)

> **Estado:** implementada la gestión de planes, suscripciones, límites y campañas publicitarias con métricas. **Mercado Pago y facturación fiscal quedan pendientes de credenciales/definición.**

## Objetivo

Incorporar planes de suscripción por comercio, estados de suscripción, aplicación de límites por plan y administración de campañas publicitarias pagas con métricas, sin integrar aún cobros reales.

## Modelo de datos

- `SubscriptionStatus` (`TRIAL`, `PENDING`, `ACTIVE`, `PAST_DUE`, `PAUSED`, `CANCELLED`), `PaymentProvider` (`MANUAL`, `MERCADO_PAGO`).
- `plans`: código, nombre, precio, moneda, período, límites (`maxBranches`, `maxEmployees`, `maxPrograms`, `maxActivePromotions`, `maxCustomers`), features, estado y orden. La migración siembra planes `inicial`, `comercio` y `premium` con precio 0 (ilustrativo, pendiente de validación comercial).
- `subscriptions`: 1:1 con tenant, plan, estado, proveedor, período actual, fin de prueba, ID externo y notas.
- `ad_campaigns`: ver Etapa 6; se administra desde superadmin y el comercio ve sus métricas.

## API

| Método | Ruta | Rol |
| --- | --- | --- |
| GET/POST | `/admin/plans` | superadmin |
| PATCH | `/admin/plans/:planId` | superadmin |
| GET | `/admin/subscriptions` | superadmin |
| PUT | `/admin/tenants/:tenantId/subscription` | superadmin |
| GET | `/tenants/:tenantId/subscription` | OWNER, ADMIN |
| GET/POST | `/admin/ad-campaigns` | superadmin |
| PATCH | `/admin/ad-campaigns/:campaignId` | superadmin |
| GET | `/tenants/:tenantId/ad-campaigns` | OWNER, ADMIN |

### Límites por plan

- Se aplican solo cuando la suscripción está `ACTIVE` o `TRIAL`.
- Recursos controlados: sucursales activas, empleados activos (excluye OWNER), programas y promociones activas.
- Si no hay suscripción o no está operativa, no se aplican límites (compatibilidad con comercios existentes y pruebas).
- Los límites se validan en backend antes de crear el recurso; devuelven `403` con mensaje del plan.

### Publicidad

- Superadmin crea y activa/desactiva campañas por comercio y ubicación.
- Impresiones se registran al listar campañas activas en endpoints públicos; clics por endpoint público.
- El comercio ve estado y métricas; no puede crear campañas (las gestiona la plataforma).

## Frontend

- **Panel Comercio:**
  - “Suscripción y facturación”: plan, estado, período, proveedor, límites y notas. Aclara que el pago online no está habilitado.
  - “Publicidad”: campañas asignadas con impresiones y clics.
- **Superadmin:**
  - “Planes y suscripciones”: listado de planes, creación de planes y asignación/cambio de plan y estado por comercio.
  - “Espacios publicitarios”: alta de campañas, activación/desactivación y métricas.
- **Público:** los espacios patrocinados se etiquetan “Publicidad” (Etapa 6).

## Verificación

- `build`, `typecheck`, `lint`: OK.
- E2E API: planes/suscripciones, permisos, límites por plan, suspensión/cancelación de límites y administración de campañas en `public-billing-ads.e2e-spec.ts`.
- Suite E2E opaca: 101/101 sin regresiones.

## Fuera de alcance / pendientes

- **Mercado Pago:** checkout, preferencias, webhooks verificados y conciliación real. El modelo ya contempla `provider`, `externalId` y estados.
- **Facturación fiscal (ARCA)** y comprobantes.
- **Cobro de campañas publicitarias** y presupuestos/facturación publicitaria.
- **Período de gracia** ante `PAST_DUE` (la propuesta de 7 días no está confirmada).
- **Reglas de downgrade**: qué pasa si un comercio excede los límites de un plan inferior.
- Historial de pagos, invoices y reportes de ingresos.
- Notificaciones de vencimiento y renovación.
- Panel de métricas avanzadas por campaña y conversión.
