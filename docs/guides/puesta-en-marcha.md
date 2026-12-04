# Guía de puesta en marcha y recorrido funcional

Esta guía explica cómo arrancar el sistema en Windows 10 con MySQL 8 local y cómo recorrer las funcionalidades implementadas hasta la Etapa 7.

> **Alcance actual:** Etapas 1 a 5 (fundamentos, comercios, consumidores/QR, fidelización y promociones/niveles/referidos). Docker/Nginx está diferido intencionalmente ([ADR-0002](../decisions/ADR-0002-diferimiento-docker-nginx.md)).

## 1. Requisitos

- Node.js 22+ y npm 10+ (verificado con Node 22.17 / npm 11).
- MySQL 8 en `localhost:3306`.
- Chrome o Edge instalado (solo para las pruebas E2E).
- No hace falta Docker.

Opcional: Git para versionar.

## 2. Instalar dependencias

Desde la raíz del repositorio:

```powershell
npm install
npm install --prefix tests/e2e
```

La segunda instalación es independiente porque la suite E2E tiene su propio `package.json`.

## 3. Crear la base de datos y el usuario MySQL

Ejecutá en MySQL (ajustá la contraseña):

```sql
CREATE DATABASE sellos_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'sellos_app'@'localhost' IDENTIFIED BY 'TU_PASSWORD';
GRANT ALL PRIVILEGES ON sellos_app.* TO 'sellos_app'@'localhost';
FLUSH PRIVILEGES;
```

> El usuario de aplicación no necesita permisos `CREATE DATABASE`; las migraciones se aplican con `prisma migrate deploy`.

## 4. Configurar `.env`

En la raíz existe `.env.example`. Si no existe `.env`, copialo y completá:

```powershell
Copy-Item .env.example .env
```

Variables mínimas:

```env
NODE_ENV=development
API_PORT=3000
WEB_PORT=5173
CORS_ORIGIN=http://localhost:5173

DB_HOST=localhost
DB_PORT=3306
DB_NAME=sellos_app
DB_USER=sellos_app
DB_PASSWORD=TU_PASSWORD
DATABASE_URL="mysql://sellos_app:TU_PASSWORD@localhost:3306/sellos_app"

JWT_ACCESS_SECRET=un_secreto_largo_y_distinto
JWT_REFRESH_SECRET=otro_secreto_largo_y_distinto
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=30d

OTP_PROVIDER=mock
OTP_TTL_SECONDS=300
OTP_MAX_ATTEMPTS=5

GOOGLE_CLIENT_ID=

QR_SIGNING_SECRET=un_secreto_largo_para_firmar_qr
QR_TTL_SECONDS=60
```

Importante:

- `JWT_ACCESS_SECRET` y `JWT_REFRESH_SECRET` deben ser distintos.
- `OTP_PROVIDER=mock` solo funciona en `development`/`test`; en producción el arranque falla a propósito.
- `VITE_GOOGLE_CLIENT_ID` se configura en `apps/web/.env` (copiá `apps/web/.env.example`), no en el `.env` de la raíz.
- Nunca subas `.env` al repositorio.

## 5. Preparar la base, Prisma y dependencias compartidas

```powershell
npm run build
npm run prisma:migrate:deploy --workspace=@loyalty/api
npm run prisma:migrate:status --workspace=@loyalty/api
```

Resultado esperado: `Database schema is up to date!` y 8 migraciones aplicadas.

El primer `npm run build` también genera el cliente Prisma y compila los paquetes compartidos que consumen la API y la web.

## 5.1 Poblar comercios, promociones y consumidor demo

El seed es idempotente y está pensado solo para desarrollo/test:

```powershell
npm run db:seed
```

Crea categorías, seis comercios ficticios de Caleta Olivia, sus dueños, sucursales, programas de sellos, recompensas, niveles, promociones activas, campañas publicitarias y un consumidor demo con tarjetas.

Credenciales locales por defecto:

- Consumidor: `demo@kravix.test`
- Contraseña: `KravixDemo2026!`
- Owners: `dueno.cafedelpuerto@kravix.test`, `dueno.etrigal@kravix.test`, `dueno.aurora@kravix.test`, `dueno.neptuno@kravix.test`, `dueno.patitas@kravix.test`, `dueno.polar@kravix.test` (misma contraseña demo).

Podés definir `SEED_DEMO_PASSWORD` para usar otra contraseña. El seed se bloquea si `NODE_ENV=production` salvo que se pase `SEED_ALLOW_PRODUCTION=true` de forma explícita.

## 6. Crear el primer superadministrador

No hay endpoint público para crear un superadmin. Crearlo una vez desde `apps/api` (Node 22 carga el `.env` de la raíz):

```powershell
cd apps/api
$jsCode = @'
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');

(async () => {
  const prisma = new PrismaClient();
  const email = 'superadmin@selloskravix.com';
  const passwordHash = await argon2.hash('Teff1982*', { type: argon2.argon2id });

  await prisma.user.upsert({
    where: { email },
    update: { passwordHash, isPlatformAdmin: true, status: 'ACTIVE' },
    create: { email, fullName: 'Superadmin', passwordHash, isPlatformAdmin: true, status: 'ACTIVE' }
  });

  console.log('Superadmin listo:', email);
  await prisma.$disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
'@

node --env-file=../../.env -e $jsCode
cd ../..
```

Cambiá email y contraseña antes de usarlo en un entorno real.

## 6.1 Configurar Google OAuth

Usamos el flujo **Sign in with Google con ID token**: el frontend recibe un ID token firmado y el backend lo valida. No hace falta Client Secret.

1. Entrá a [Google Cloud Console](https://console.cloud.google.com/) y creá o seleccioná un proyecto.
2. En **APIs y servicios → Pantalla de consentimiento de OAuth**:
   - Tipo de usuario: **Externo** (para pruebas podés dejar la app en modo Testing y agregar test users).
   - Completá nombre de la app, email de soporte y contacto del desarrollador.
   - Scopes: `openid`, `email` y `profile`.
3. En **APIs y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth**:
   - Tipo de aplicación: **Aplicación web**.
   - Orígenes JavaScript autorizados:
     - `http://localhost:5173`
     - `https://sellos.kravix.com.ar`
   - No hace falta agregar URI de redirección para este flujo.
4. Copiá el **Client ID** y configurá:
   - En `.env` de la raíz: `GOOGLE_CLIENT_ID=...`
   - En `apps/web/.env`: `VITE_GOOGLE_CLIENT_ID=...`
5. Reiniciá API y web. Si falta el Client ID, el botón de Google no aparece y el login por email/contraseña sigue funcionando.
6. Para producción, publicá la pantalla de consentimiento y agregá el dominio del túnel o dominio final en orígenes autorizados.

Nunca pongas el Client Secret en el frontend ni lo commitees. El Client ID es público y puede estar en la configuración de la web.

## 7. Levantar la aplicación

Abrí dos terminales:

```powershell
# Terminal 1 - API (http://localhost:3000)
npm run dev:api
```

```powershell
# Terminal 2 - Web (http://localhost:5173)
npm run dev:web
```

El frontend usa el proxy de Vite: `/api` → `http://localhost:3000`.

URLs útiles:

- Web: http://localhost:5173
- Health: http://localhost:3000/api/v1/health/live y `/api/v1/health/ready`
- Swagger (solo `development`): http://localhost:3000/api/docs

## 8. Recorrido guiado para ver el sistema

### 8.1 Superadmin

1. Entrá a http://localhost:5173/superadmin.
2. Ingresá con el email/contraseña creados en el paso 6.
3. En “Comercios” podés crear un comercio directamente con un propietario (email + contraseña inicial) o aprobar uno pendiente.

### 8.2 Consumidor

1. Entrá a http://localhost:5173/ingresar.
2. Podés crear una cuenta con email y contraseña, o continuar con Google.
3. Si el email ya está registrado, el backend devuelve un conflicto y no crea una cuenta duplicada.
4. La cuenta nueva acepta Términos y Privacidad; las comunicaciones de marketing son opcionales.
5. Para probar rápido podés usar el consumidor demo del seed: `demo@kravix.test` / `KravixDemo2026!`.
6. En `/perfil` podés editar tus datos, ver tu email, tu código de referido y aplicar códigos de otros.
7. En `/mi-qr` generá tu QR personal (vence en 60 s y es de un solo uso). Debajo del QR aparece un código manual agrupado, por ejemplo `ABCD-EFGH`, para dictar si el comercio no tiene lector.
8. En `/tarjetas` y en la home autenticada verás saldos, sellos, niveles, recompensas y promociones cuando el comercio acredite movimientos.
9. En `/comercio` → **Escanear QR**, el comercio puede usar la cámara, un lector físico o ingresar el código manual. El QR y el código manual son equivalentes, vencen juntos y son de un solo uso. La cámara requiere HTTPS o `localhost`; si el navegador no la permite, usá el código manual.

> OTP sigue existiendo en el backend para pruebas y compatibilidad, pero ya no se ofrece en la UI del consumidor. No hay envío real de SMS/WhatsApp; el proveedor de mensajería sigue pendiente.

> Limitaciones actuales: el registro con email/contraseña no envía un correo de verificación ni tiene recuperación de contraseña porque todavía no hay proveedor de email. Google sí valida el email. El acceso legacy por OTP queda solo para pruebas y soporte.

### 8.3 Alta de comercio por autoservicio

1. Con la sesión de consumidor, entrá a `/comercio`.
2. Si no tenés membresías, aparece “Registrar mi comercio”.
3. Enviá la solicitud: queda en estado `PENDING`.
4. Con el superadmin, aprobala desde “Comercios”.
5. Volvé a `/comercio` (la sesión se actualiza al refrescar el perfil) y ya podés operar como OWNER.

### 8.4 Configurar el comercio

En `/comercio`:

1. **Perfil del comercio:** nombre, categoría, contacto, dirección y URLs de logo/portada.
2. **Sucursales y horarios:** creá al menos una sucursal activa (es obligatoria para acreditar/canjear).
3. **Programas y recompensas:**
   - Creá un programa de sellos (ej. meta 5) o de puntos (ej. 0.1 puntos por unidad, mínimo $100).
   - Agregá recompensas con costo en sellos/puntos y stock opcional.
   - Agregá niveles (ej. Bronce 0, Plata 100, Oro 300) con beneficios.
4. **Promociones y cupones:** creá un cupón (ej. 15% con código `CAFE15`, compra mínima $100, máximo 1 por persona) o una promoción 2x1.
5. **Empleados y permisos:** agregá empleados/encargados y asigná roles.

### 8.5 Acreditar sellos/puntos y canjear

1. Como consumidor, generá el QR en `/mi-qr` y copiá su contenido.
2. Como empleado/owner del comercio, entrá a `/comercio` → “Acreditación y canjes QR”.
3. Elegí la sucursal, pegá el contenido del QR (o usá un lector) y validá.
4. El cliente queda identificado. En “Fidelización”:
   - Acreditá sellos (cantidad) o puntos (importe de compra).
   - Canjeá una recompensa si hay saldo y stock.
5. En “Promociones y cupones” de la misma pantalla podés aplicar una promoción al cliente identificado.
6. El consumidor ve el resultado en `/tarjetas` y el historial.

### 8.6 Referidos

1. En `/perfil`, copiá tu código.
2. Con otra cuenta, aplicá el código.
3. Cuando la cuenta invitada reciba su primera acreditación de sellos/puntos, la invitación pasa a `QUALIFIED`.
4. La emisión automática del premio por referido todavía está pendiente de definición comercial.

### 8.7 Directorio público y publicidad

1. Sin iniciar sesión, entrá a `/explorar`: verás búsqueda, categorías y comercios activos con perfil.
2. Abrí una ficha en `/comercios/:slug` para ver sucursales, horarios y promociones vigentes.
3. Con el superadmin, creá una campaña en “Espacios publicitarios” (por ejemplo ubicación `EXPLORE`) para un comercio.
4. Al refrescar `/explorar`, el comercio aparece primero y con la etiqueta **Publicidad**. El panel del comercio muestra impresiones y clics.

### 8.8 Planes y suscripciones

1. En `/superadmin` → “Planes y suscripciones”, asigná un plan a un comercio y elegí el estado (`TRIAL`, `ACTIVE`, etc.).
2. En el panel del comercio, “Suscripción y facturación” muestra plan, estado, período y límites.
3. Los límites del plan se aplican al crear sucursales, empleados, programas y promociones activas cuando la suscripción está `ACTIVE`/`TRIAL`.
4. Mercado Pago y facturación fiscal todavía no están integrados: la suscripción se gestiona manualmente desde superadmin.

## 9. Pruebas

```powershell
npm run lint
npm run typecheck
npm run test
npm run test:e2e --workspace=@loyalty/api
npm test --prefix tests/e2e
```

- `test:e2e` y la suite de `tests/e2e` requieren MySQL accesible y usan la base real `sellos_app`; limpian sus fixtures.
- La suite opaca tarda varios minutos porque compila y levanta API/web.
- Si no encuentra el navegador: `$env:E2E_CHROME_PATH = 'C:\ruta\a\chrome.exe'`.

## 10. Problemas frecuentes

- **La API no arranca:** revisá que `.env` exista, que `DATABASE_URL` use `mysql://` y que los secretos estén definidos y sean distintos.
- **El OTP no llega:** en desarrollo el código solo se imprime en la consola de la API (`OTP_PROVIDER=mock`).
- **Error CORS en el navegador:** `CORS_ORIGIN` debe coincidir con el origen de la web (por defecto `http://localhost:5173`).
- **Cambiaste `API_PORT`:** actualizá también el proxy de `apps/web/vite.config.ts` (apunta a `localhost:3000`).
- **Migraciones pendientes:** `npm run prisma:migrate:deploy --workspace=@loyalty/api`.
- **Base desincronizada en desarrollo:** hacé respaldo antes de cualquier operación destructiva. No uses `prisma migrate reset` ni `db push` en staging/producción.

Respaldo recomendado (ver también [migraciones-prisma.md](../architecture/migraciones-prisma.md)):

```powershell
mysqldump --host=127.0.0.1 --port=3306 --user=sellos_app --password --single-transaction --routines --triggers sellos_app > respaldo_sellos_app.sql
```

## 11. Estado y pendientes del proyecto

### Implementado

- **Etapa 1:** monorepo, PWA, API NestJS, seguridad base, Prisma/MySQL, auth OTP/Argon2id, sesiones con rotación y refresh tokens.
- **Etapa 2:** comercios, categorías, perfil, sucursales/horarios, equipo/roles, alta con aprobación y superadmin.
- **Etapa 3:** perfil consumidor, verificación de teléfono, QR firmado de corto TTL y un solo uso, escaneo auditado.
- **Etapa 4:** programas de sellos/puntos, recompensas, cuentas, movimientos inmutables, acreditaciones y canjes idempotentes.
- **Etapa 5:** promociones/cupones con límites, niveles por programa, referidos con calificación inicial.
- **Etapa 6:** directorio público con búsqueda/categorías, ficha por comercio, promociones públicas, publicidad identificada y métricas de impresiones/clics.
- **Etapa 7:** planes, suscripciones, límites por plan, campañas publicitarias administradas y métricas para el comercio.

### Pendiente por etapa

- **Etapa 8 — Piloto:** Docker Compose, Nginx, HTTPS, backups/restauración probada, hardening, pruebas de concurrencia y lanzamiento.

### Pendientes transversales

- Recompensa automática de referidos (definir quién la financia y en qué programa).
- Períodos de evaluación, permanencia y descenso de niveles.
- Condiciones complejas de promociones (combinaciones, exclusiones, horarios).
- Invitaciones por email con token y expiración.
- Subida real de imágenes (hoy logo/portada son URL).
- Horarios que cruzan medianoche.
- Seed/gestión de superadmins desde interfaz.
- Mercado Pago: checkout, webhooks verificados y conciliación real de suscripciones.
- Facturación fiscal (ARCA), comprobantes y cobro de campañas publicitarias.
- Reglas de downgrade/upgrade de planes y período de gracia para `PAST_DUE`.
- Proveedor OTP real (SMS/WhatsApp) y proveedor de email.
- Dominio, HTTPS, CI, observabilidad y remoto Git.
- Documentos legales (Términos/Privacidad) y flujos de acceso/supresión de datos (Ley 25.326).
- Paginación/reportes avanzados de clientes, movimientos y canjes.
