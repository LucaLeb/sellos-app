# Plan de Implementación — Etapa 5 (Promociones, niveles y referidos)

> **Estado:** implementada y verificada (los premios automáticos de referidos quedan pendientes de definición comercial). Docker/Nginx sigue diferido ([ADR-0002](../decisions/ADR-0002-diferimiento-docker-nginx.md)).

## Objetivo

Agregar cupones/promociones con límites y condiciones, niveles de fidelización por programa y un sistema básico de referidos con protección contra autorreferidos y duplicados.

## Modelo de datos

Migración: `apps/api/prisma/migrations/20261128200000_etapa5_promociones_niveles_referidos`.

- `PromotionType` (`PERCENTAGE`, `FIXED_AMOUNT`, `TWO_FOR_ONE`, `PRODUCT`), `PromotionStatus`, `ReferralStatus`.
- `promotions`: nombre, tipo, código opcional único por tenant, valor, ventana de vigencia, mínimo de compra, límite total, límite por consumidor, condiciones y estado.
- `promotion_redemptions`: canje inmutable con `slot` global, `userSlot` por consumidor, importe, valor aplicado y `idempotency_key` único por tenant. Los índices únicos `(promotionId, slot)` y `(promotionId, userId, userSlot)` evitan exceder límites bajo concurrencia.
- `loyalty_tiers`: niveles por programa con umbrales de puntos o sellos y beneficios.
- `loyalty_accounts.lifetime_points` / `lifetime_stamps`: contadores acumulados (no disminuyen al canjear). La migración hace backfill desde movimientos existentes.
- `referrals`: inviter/invitee, estado `PENDING`/`QUALIFIED`/`CANCELLED`, fecha de calificación y único por invitado. `users.referral_code` único.

## Reglas de negocio

### Promociones y cupones

- `PERCENTAGE` exige valor 0.01–100; `FIXED_AMOUNT` exige valor > 0; `2x1` y `PRODUCT` no requieren valor.
- Código opcional, normalizado a mayúsculas y único por tenant.
- Canje valida: tenant, estado, ventana (`startsAt`/`endsAt`), compra mínima, límite total y límite por consumidor.
- Porcentaje/importe fijo requieren `purchaseAmount`; el valor aplicado se calcula y persiste.
- Idempotencia por `idempotencyKey`; reintentos concurrentes usan slots únicos y se reintentan.
- Listado público autenticado de promociones activas para consumidores.

### Niveles

- Niveles por programa con umbral de puntos o sellos y beneficios.
- El nivel actual se calcula dinámicamente con los contadores de por vida; no se altera al canjear.
- El consumidor ve su nivel, próximo nivel y progreso en `/tarjetas`.
- El comercio administra niveles desde “Programas y recompensas”.

### Referidos

- Cada consumidor obtiene un código único de invitación bajo demanda.
- Aplicar un código crea una invitación `PENDING`; se bloquean autorreferidos y un segundo código por invitado.
- La invitación pasa a `QUALIFIED` con la primera acreditación de sellos/puntos del invitado.
- **Pendiente:** definición de la recompensa concreta (quién la financia y en qué programa) y su emisión automática. Hoy se registra la calificación y queda auditada.

## API (`/api/v1`)

| Método | Ruta | Roles |
| --- | --- | --- |
| GET | `/tenants/:tenantId/promotions` | cualquier miembro activo |
| POST | `/tenants/:tenantId/promotions` | OWNER, ADMIN |
| PATCH | `/tenants/:tenantId/promotions/:promotionId` | OWNER, ADMIN |
| POST | `/tenants/:tenantId/promotions/redeem` | cualquier miembro activo |
| GET | `/tenants/:tenantId/promotions/redemptions` | OWNER, ADMIN, MANAGER |
| GET | `/tenants/:tenantId/loyalty/programs/:programId/tiers` | cualquier miembro activo |
| POST | `/tenants/:tenantId/loyalty/programs/:programId/tiers` | OWNER, ADMIN |
| PATCH | `/tenants/:tenantId/loyalty/programs/:programId/tiers/:tierId` | OWNER, ADMIN |
| GET | `/consumer/promotions` | consumidor autenticado |
| GET | `/consumer/referral` | consumidor autenticado |
| POST | `/consumer/referral/apply` | consumidor autenticado |

Auditoría: `PROMOTION_CREATED/UPDATED/REDEEMED`, `LOYALTY_TIER_CREATED/UPDATED`, `REFERRAL_APPLIED`, `REFERRAL_QUALIFIED`.

## Frontend

- **Panel Comercio:**
  - “Promociones y cupones”: alta, activación/desactivación y últimos canjes.
  - “Programas y recompensas”: niveles con umbral/beneficios por programa.
  - “Acreditación y canjes QR”: además de sellos/puntos, aplicar promociones al cliente identificado.
- **Consumidor:**
  - `/tarjetas`: niveles, progreso y promociones activas.
  - `/perfil`: código de referido, copiar, aplicar código de otro consumidor e invitaciones.

## Verificación

- `build`, `typecheck`, `lint`: OK.
- Unitarias: API 64, web 32, paquetes 16.
- E2E API: 34 tests (5 nuevos de Etapa 5).
- Suite E2E opaca: 101/101 sin regresiones.

## Fuera de alcance / pendientes

- Recompensa automática de referidos (definir financiamiento y programa destino).
- Períodos de evaluación, permanencia y descenso de niveles.
- Segmentación avanzada de audiencias y publicidad (Etapa 6/7).
- Condiciones complejas de promociones (combinaciones, exclusiones, horarios).
- Página pública de promociones/directorio (Etapa 6).
- Próximo paso sugerido: Etapa 6 (PWA pública/directorio).
