# Plan de Implementación — Etapa 3 (Consumidores y QR)

> **Estado:** implementada y verificada. Docker/Nginx sigue diferido ([ADR-0002](../decisions/ADR-0002-diferimiento-docker-nginx.md)).

## Objetivo

Completar la identidad del consumidor y habilitar un QR personal seguro para identificarse en comercios: perfil propio, verificación de teléfono registrada, emisión de QR firmado de corta duración y escaneo por personal del comercio con protección contra reutilización.

## Modelo de datos agregado

Migración: `apps/api/prisma/migrations/20261128160000_etapa3_consumidores_qr`.

- `users.phone_verified_at`: se completa al verificar OTP. Permite distinguir teléfonos verificados sin depender del historial de OTP.
- `customer_profiles` (1:1 con usuario): `display_name`, `birth_date`, `city`. No se solicita DNI.
- `qr_tokens`: `nonce_hash` único, `expires_at`, `consumed_at`, y trazabilidad del consumo (`consumed_by_user_id`, `consumed_by_tenant_id`, `consumed_at_branch_id`).

## Diseño del QR

Formato del contenido:

```text
<base64url(JSON)>.<HMAC-SHA256 base64url>
JSON = { "v": 1, "n": "<nonce aleatorio>", "e": <epoch segundos de vencimiento> }
```

- **Firma:** HMAC-SHA256 con `QR_SIGNING_SECRET` (secreto dedicado, distinto de JWT).
- **Privacidad:** el QR no incluye teléfono, nombre, saldo ni identificadores legibles; el servidor resuelve al usuario por el nonce.
- **Vencimiento:** `QR_TTL_SECONDS` (60 s por defecto); se valida tanto la expiración firmada como la persistida.
- **Uso único:** el nonce se guarda hasheado (SHA-256) y el consumo se hace con `updateMany` condicional (`consumed_at IS NULL`), lo que evita carreras.
- **Un QR activo por vez:** emitir uno nuevo invalida el anterior no consumido.
- **Sucursal:** el escaneo acepta `branchId` opcional; si se envía, debe pertenecer al tenant del contexto y estar `ACTIVE`.

## API implementada (`/api/v1`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/consumer/profile` | Perfil propio + estado de verificación de teléfono |
| PUT | `/consumer/profile` | Editar nombre, nombre para mostrar, fecha de nacimiento y ciudad |
| POST | `/consumer/qr` | Emitir QR personal firmado, de corta duración y un solo uso |
| POST | `/tenants/:tenantId/qr/scan` | Escanear QR desde el comercio (OWNER/ADMIN/MANAGER/EMPLOYEE) |

### Seguridad

- Todos los endpoints exigen JWT válido y usuario activo.
- El escaneo exige membresía `ACTIVE` en un comercio `ACTIVE` (`TenantMemberGuard`).
- Validación de firma con comparación de tiempo constante, expiración, nonce y reutilización.
- El escaneo nunca devuelve teléfono ni datos sensibles del consumidor.
- Auditoría: `QR_TOKEN_ISSUED`, `QR_SCAN_SUCCESS`, `QR_SCAN_REJECTED` (con motivo: firma inválida, vencido, reutilizado, sucursal inválida, etc.).
- Rate limiting: emisión 20/min; escaneo 60/min.

## Frontend

- **`/mi-qr`**: emisión real bajo demanda, render de QR con `qrcode` (local), cuenta regresiva, aviso de un solo uso y vencimiento; sin sesión muestra el acceso por OTP.
- **`/perfil`**: formulario real de perfil de consumidor (nombre, nombre para mostrar, fecha de nacimiento, ciudad) y estado de teléfono verificado.
- **Panel Comercio → Acreditación y canjes QR**: selección de sucursal, entrada por lector/pegado del contenido del QR, validación contra el backend y visualización del cliente identificado. La acreditación de sellos/puntos se indica explícitamente como Etapa 4.

## Verificación

- `build`, `typecheck`, `lint`: OK.
- Unitarias: API 64, web 31, paquetes 16.
- E2E API: 22 tests (6 nuevos de consumidor/QR): verificación de teléfono, perfil, emisión sin PII, escaneo y reutilización, firma inválida/vencido/sucursal cruzada o inactiva, invalidación del QR anterior y auditoría.
- Suite E2E opaca existente: 101/101 sin regresiones.

## Fuera de alcance / pendientes

- Escaneo con cámara integrada en el navegador (hoy funciona con lector físico, teclado o pegado del contenido).
- QR ligado a comercio/programa específico (el QR actual es identidad personal, según el contexto).
- Acreditación de sellos/puntos y canjes con idempotencia (Etapa 4).
- Vinculación de dispositivo y revocación avanzada de QR (evaluar en Etapa 8).
- Próximo paso sugerido: Etapa 4 (Fidelización).
