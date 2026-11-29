# Plan de Implementación — Etapa 4 (Fidelización)

> **Estado:** implementada y verificada. Docker/Nginx sigue diferido ([ADR-0002](../decisions/ADR-0002-diferimiento-docker-nginx.md)).

## Objetivo

Habilitar el motor de fidelización multicomercio: programas de sellos y puntos, recompensas, cuentas por consumidor, acreditaciones, canjes y historial inmutable, con idempotencia, control de concurrencia, aislamiento por comercio y auditoría.

## Modelo de datos

Migración: `apps/api/prisma/migrations/20261128180000_etapa4_fidelizacion`.

- `LoyaltyProgramType` (`STAMPS`, `POINTS`), `LoyaltyProgramStatus`, `RewardStatus`, `LoyaltyTransactionType`, `LoyaltyTransactionSource`.
- `loyalty_programs`: programa por tenant; sellos (`stamps_required`) o puntos (`points_per_unit`, `min_purchase_amount`).
- `rewards`: recompensas por programa con costo en sellos o puntos y stock opcional (`null` = ilimitado).
- `loyalty_accounts`: saldo de sellos/puntos por programa y consumidor, con `version` para control optimista de concurrencia. Único por `(program_id, user_id)`.
- `loyalty_transactions`: movimientos inmutables con deltas firmados, saldos resultantes, sucursal, actor, recompensa, importe de compra, motivo, metadata e `idempotency_key` único por tenant.

## Reglas de negocio

- **Sellos:** el empleado acredita una cantidad (1–50 por operación). Al alcanzar la meta, la respuesta marca `rewardAvailable`.
- **Puntos:** el empleado ingresa el importe; el backend calcula `floor(importe × points_per_unit)`. Se exige compra mínima si está configurada.
- **Idempotencia:** toda acreditación/canje exige `idempotencyKey`; repetir la misma clave devuelve el movimiento original sin duplicar saldos.
- **Concurrencia:** actualización condicional por `version`; si hay conflicto se reintenta una vez y luego se responde `409`.
- **Canjes:** validan programa activo, recompensa activa del programa, sucursal activa del tenant, saldo suficiente y stock (decremento condicional). Cada canje genera un movimiento `REWARD_REDEEM` con deltas negativos.
- **Inmutabilidad:** no existen endpoints de edición/borrado de movimientos; las correcciones se harán con movimientos compensatorios en una etapa posterior.
- **Aislamiento:** el tenant se resuelve siempre desde la membresía autenticada; programas, recompensas, sucursales y consumidores se validan contra ese tenant.
- **Auditoría:** `LOYALTY_PROGRAM_CREATED/UPDATED`, `LOYALTY_REWARD_CREATED/UPDATED`, `LOYALTY_STAMP_EARNED`, `LOYALTY_POINTS_EARNED`, `LOYALTY_REWARD_REDEEMED`.

## API (`/api/v1`)

| Método | Ruta | Roles |
| --- | --- | --- |
| GET | `/tenants/:tenantId/loyalty/programs` | cualquier miembro activo |
| POST | `/tenants/:tenantId/loyalty/programs` | OWNER, ADMIN |
| PATCH | `/tenants/:tenantId/loyalty/programs/:programId` | OWNER, ADMIN |
| GET | `/tenants/:tenantId/loyalty/programs/:programId/rewards` | cualquier miembro activo |
| POST | `/tenants/:tenantId/loyalty/programs/:programId/rewards` | OWNER, ADMIN |
| PATCH | `/tenants/:tenantId/loyalty/programs/:programId/rewards/:rewardId` | OWNER, ADMIN |
| POST | `/tenants/:tenantId/loyalty/earn` | OWNER, ADMIN, MANAGER, EMPLOYEE |
| POST | `/tenants/:tenantId/loyalty/redeem` | OWNER, ADMIN, MANAGER, EMPLOYEE |
| GET | `/tenants/:tenantId/loyalty/customers` | OWNER, ADMIN, MANAGER |
| GET | `/tenants/:tenantId/loyalty/customers/:userId` | cualquier miembro activo |
| GET | `/tenants/:tenantId/loyalty/transactions` | OWNER, ADMIN, MANAGER |
| GET | `/consumer/loyalty/accounts` | consumidor autenticado |
| GET | `/consumer/loyalty/transactions` | consumidor autenticado |

## Frontend

- **Consumidor `/tarjetas`:** tarjetas reales por comercio/programa, progreso de sellos, saldo de puntos, recompensas disponibles e historial reciente.
- **Panel Comercio:**
  - “Programas y recompensas”: alta de programas de sellos/puntos, activación/desactivación y recompensas con costo/stock.
  - “Acreditación y canjes QR”: tras escanear el QR, acreditar sellos/puntos y canjear recompensas sobre el cliente identificado.
  - “Clientes vinculados”: listado de consumidores con cuenta y saldos del comercio.

## Verificación

- `build`, `typecheck`, `lint`: OK.
- Unitarias: API 64, web 32, paquetes 16.
- E2E API: 29 tests (7 nuevos de fidelización: programas/recompensas, sellos, puntos, canjes, idempotencia, saldo/stock, aislamiento y endpoints de consumidor).
- Suite E2E opaca: 101/101 sin regresiones.

## Fuera de alcance / pendientes

- Movimientos compensatorios/reversos desde UI y API.
- Expiración de puntos, multiplicadores y bonificaciones configurables.
- Niveles y cupones/referidos (Etapa 5).
- Paginación avanzada de clientes/transacciones y reportes.
- Canje con aprobación o doble control.
- Acreditación atada criptográficamente al token QR escaneado (hoy el QR identifica y el empleado autenticado opera sobre el cliente identificado).
- Próximo paso sugerido: Etapa 5 (Promociones, cupones, referidos y niveles).
