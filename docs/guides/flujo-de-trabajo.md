# Flujo de trabajo — Sellos Kravix

Documento de referencia para operar el sistema y para desarrollar nuevas etapas sin romper las reglas del proyecto.

> Las etapas (1 a 8) son una herramienta interna de planificación. No se muestran en la interfaz de consumidores, comercios ni superadministración.

## 1. Actores y experiencias

| Actor | Dónde opera | Objetivo |
| --- | --- | --- |
| Consumidor | PWA (`/`, `/explorar`, `/tarjetas`, `/mi-qr`, `/perfil`) | Descubrir comercios, acumular sellos/puntos, canjear beneficios y gestionar su cuenta |
| Comercio | Panel comercio (`/comercio`) | Gestionar perfil, sucursales, equipo, programas, recompensas, promociones y atención en mostrador |
| Superadmin | Panel global (`/superadmin`) | Aprobar comercios, gestionar planes/suscripciones, publicidad y configuración de plataforma |

Un mismo usuario puede ser consumidor y miembro de uno o más comercios con una identidad central (teléfono/email).

## 2. Flujo funcional completo

### 2.1 Consumidor

1. **Exploración libre:** navega el directorio público y las fichas de comercios sin registrarse.
2. **Registro/acceso:** en `/ingresar` solicita un OTP por teléfono. En desarrollo el código aparece en los logs de la API (`[MockOtpProvider] ... code=XXXXXX`).
3. **Consentimientos:** acepta Términos y Privacidad (obligatorios); Marketing es opcional y no condiciona el uso.
4. **Perfil:** completa nombre, fecha de nacimiento y ciudad; ve su teléfono verificado y su código de referido.
5. **QR personal:** en `/mi-qr` genera un código firmado, de corto vencimiento y un solo uso. No contiene datos personales legibles.
6. **Tarjetas:** en `/tarjetas` consulta sellos, puntos, nivel, progreso, recompensas disponibles, promociones e historial.
7. **Referidos:** comparte su código o aplica el de otro consumidor; la invitación se califica con la primera acreditación del invitado.

### 2.2 Comercio

1. **Alta:**
   - autoservicio: un usuario autenticado registra el comercio y queda `PENDING` hasta la aprobación del superadmin;
   - o alta directa desde superadmin con un propietario.
2. **Configuración:** completa perfil público, categoría, contacto y dirección.
3. **Sucursales:** crea al menos una sucursal activa con horarios. Es necesaria para acreditar/canjear.
4. **Equipo:** agrega empleados/encargados y asigna roles (`OWNER`, `ADMIN`, `MANAGER`, `EMPLOYEE`).
5. **Programas:** crea programas de sellos (meta) o puntos (tasa por importe y compra mínima).
6. **Recompensas y niveles:** define recompensas con costo/stock y niveles con umbrales y beneficios.
7. **Promociones:** crea cupones con código, vigencia, compra mínima y límites totales/por consumidor.
8. **Atención en mostrador:**
   1. el consumidor muestra su QR;
   2. el empleado escanea/pega el contenido en “Acreditación y canjes QR”;
   3. el backend identifica al consumidor y valida firma, vencimiento y uso único;
   4. el empleado acredita sellos o puntos;
   5. si corresponde, aplica una promoción o canjea una recompensa;
   6. el movimiento queda auditado y visible para el consumidor.
9. **Suscripción y publicidad:** consulta su plan, límites y campañas asignadas por la plataforma.

### 2.3 Superadmin

1. **Comercios:** lista, crea, aprueba/activa, suspende o marca pendiente.
2. **Planes y suscripciones:** crea/edita planes, asigna plan y estado a cada comercio.
3. **Límites:** los límites del plan se aplican en backend al crear sucursales, empleados, programas y promociones activas cuando la suscripción está `ACTIVE`/`TRIAL`.
4. **Publicidad:** crea campañas por comercio y ubicación (`HOME`, `EXPLORE`, `PROMOTIONS`), activa/desactiva y consulta métricas.
5. **Directorio público:** los comercios activos con perfil aparecen en la PWA; los patrocinados se etiquetan como “Publicidad”.

## 3. Flujo técnico de desarrollo

### 3.1 Estructura

```text
apps/web        React + TypeScript + Vite + Tailwind (PWA y paneles)
apps/api        NestJS + Prisma + MySQL
packages/*      Tipos, validaciones y utilidades compartidas
tests/e2e       Suite E2E opaca por tiers
docs/           Arquitectura, decisiones, guías y flujos
```

### 3.2 Puesta en marcha

1. `npm install` y `npm install --prefix tests/e2e`.
2. Configurar `.env` y la base MySQL `sellos_app`.
3. `npm run build`.
4. `npm run prisma:migrate:deploy --workspace=@loyalty/api`.
5. Crear el primer superadmin (ver [puesta-en-marcha](puesta-en-marcha.md)).
6. `npm run dev:api` y `npm run dev:web`.

Detalle completo en [puesta-en-marcha.md](puesta-en-marcha.md).

### 3.3 Trabajo por etapas

1. Definir alcance y reglas de la etapa.
2. Diseñar el cambio de datos con migración Prisma versionada.
3. Implementar backend (servicios, DTOs, controladores, auditoría).
4. Implementar frontend (API, pantallas, estados y permisos).
5. Agregar pruebas unitarias y E2E.
6. Ejecutar verificación completa.
7. Actualizar documentación.
8. Commit al cerrar el hito.

### 3.4 Verificación antes de cerrar

```powershell
npm run build
npm run lint
npm run typecheck
npm run test
npm run test:e2e --workspace=@loyalty/api
npm test --prefix tests/e2e
```

Criterios:
- Build, lint y typecheck sin errores.
- Pruebas unitarias y E2E en verde.
- Aislamiento multitenant y permisos cubiertos.
- Migraciones reproducibles (`prisma migrate deploy`).
- Documentación actualizada.
- Sin secretos en el repositorio.

### 3.5 Migraciones

- No usar `db push` ni `migrate reset` en staging/producción.
- Aplicar con `prisma migrate deploy` y verificar con `prisma migrate status`.
- Para nuevas migraciones locales: `migrate diff` o una base shadow dedicada.
- Hacer backup antes de cambios destructivos. Ver [migraciones-prisma](../architecture/migraciones-prisma.md).

### 3.6 Reglas de seguridad y datos

- El tenant se resuelve desde la membresía autenticada; nunca desde un `tenant_id` enviado por el frontend.
- Todos los permisos se validan en backend.
- Movimientos de fidelización y canjes son inmutables; usar idempotencia y control de concurrencia.
- Contraseñas con Argon2id; OTP y refresh tokens hasheados.
- No registrar OTP, contraseñas ni tokens en logs de producción.
- Auditoría de operaciones críticas.

#### OTP en desarrollo y proveedor real (pendiente)

- Hoy **no hay servicio de mensajería**: no se envía SMS ni WhatsApp.
- Con `OTP_PROVIDER=mock` (solo `development`/`test`), `MockOtpProvider` únicamente escribe el código en la consola/logs de la API: `[MockOtpProvider] ... code=XXXXXX`.
- La UI del consumidor ya no ofrece OTP: usa email/contraseña o Google. Los endpoints OTP quedan para pruebas y compatibilidad.
- `OTP_PROVIDER=mock` está prohibido fuera de desarrollo/test. Los demás valores (`twilio`, `webhook`, etc.) usan hoy `DisabledOtpProvider` y responden 503 al intentar enviar.
- **Pendiente:** integrar un proveedor real (por ejemplo Twilio o WhatsApp Cloud API), con credenciales fuera del repositorio, y mantener el mock solo para desarrollo.

### 3.7 Datos demo locales

- Comercio demo: **Monaco Barber** (`monaco-barber`), con perfil, sucursal, programas, niveles, recompensas y cupón `MONACO10`.
- El owner existente conserva su contraseña.
- El superadmin local se crea/actualiza con fines de prueba.
- Las credenciales locales se guardan en `logs/demo-credentials.txt` (ignorado por Git, no versionar).
- La PWA y la API se levantan localmente; el OTP simulado se lee desde `logs/dev-api.log`.

### 3.8 Convención de commits

- Mensajes descriptivos por hito, en español.
- No commitear `.env`, `logs/`, `node_modules/`, `dist/` ni backups.
- Revisar `git status`, `git diff --cached` y que no haya secretos antes de commitear.

## 4. Roadmap interno

| Etapa | Estado |
| --- | --- |
| 1. Fundamentos | Completada |
| 2. Comercios | Completada |
| 3. Consumidores y QR | Completada |
| 4. Fidelización | Completada |
| 5. Promociones, niveles y referidos | Completada (premio automático de referidos pendiente) |
| 6. PWA pública y directorio | Completada |
| 7. Monetización base | Completada (Mercado Pago y facturación fiscal pendientes) |
| 8. Piloto | Pendiente |

Pendientes principales: integración real de Mercado Pago/ARCA, cobro de campañas, reglas de downgrade/período de gracia, premio automático de referidos, evaluación/descenso de niveles, Docker/Nginx/HTTPS, backups probados, hardening y lanzamiento.
