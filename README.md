# Plataforma SaaS de Fidelización y Publicidad Local

Plataforma multicomercio y multitenant de fidelización de clientes (sellos, puntos, niveles, cupones, recompensas y referidos) y publicidad local, diseñada inicialmente para comercios de **Caleta Olivia, Santa Cruz, Argentina**.

> **Estado actual:** Etapas 1 a 7 implementadas y verificadas (fundamentos, comercios, consumidores/QR, fidelización, promociones/niveles/referidos, directorio público y monetización base). El Paso 4 de Etapa 1 (Docker Compose / Nginx) queda **diferido intencionalmente** para el despliegue/piloto (ver [ADR-0002](docs/decisions/ADR-0002-diferimiento-docker-nginx.md)). Próximo paso: Etapa 8 (Piloto).

## Arquitectura general

Monolito modular organizado como monorepo con **npm workspaces**:

```text
.
├── apps/
│   ├── web/                  # PWA consumidores + paneles (React + TypeScript + Vite)
│   └── api/                  # API REST monolito modular (NestJS + TypeScript + Prisma)
├── packages/
│   ├── shared-types/         # Tipos, roles y contratos compartidos
│   ├── validation/           # Reglas y esquemas de validación compartidos
│   └── shared-utils/         # Utilidades puras compartidas
├── infrastructure/
│   ├── docker/               # Dockerfiles y configuración de contenedores
│   ├── nginx/                # Configuración de proxy inverso Nginx
│   └── scripts/              # Scripts de backup, restauración y operación
├── docs/
│   ├── architecture/         # Planes y diseño técnico por etapa
│   ├── decisions/            # Registros de decisiones de arquitectura (ADR)
│   └── api/                  # Especificación y notas de API / OpenAPI
├── .env.example              # Plantilla de variables de entorno sin secretos
├── .editorconfig             # Convenciones de formato
├── .gitignore                # Exclusiones de Git (protege .env y artefactos locales)
├── package.json              # Configuración del monorepo y workspaces
└── tsconfig.base.json        # Configuración TypeScript base
```

## Requisitos del entorno

- **Node.js:** `>= 22.0.0` (verificado con `v22.17.0`)
- **npm:** `>= 10.0.0` (verificado con `11.15.0`)
- **Git:** `>= 2.40`
- **Base de datos:** MySQL 8 (local para pruebas en Windows 10 o vía Docker Compose)
- **Despliegue:** Docker y Docker Compose (servidor objetivo: Ubuntu Server 24.04)

## Variables de entorno

1. Copia `.env.example` a `.env` si todavía no existe.
2. Completa los valores con credenciales seguras para tu entorno.
3. **Nunca** subas `.env` ni secretos reales al repositorio. `.gitignore` excluye `.env` y `.env.*` por defecto.

## Comandos base del monorepo

```bash
# Verificar workspaces configurados
npm pkg get name --workspaces

# Scripts globales (se irán activando a medida que avancen los pasos de Etapa 1)
npm run dev:api
npm run dev:web
npm run build
npm run test
npm run typecheck
```

## Roadmap de Etapa 1 (Fundamentos)

- [x] **Paso 1:** Estructura del monorepo, workspaces, Git, `.gitignore`, `.env.example` y documentación inicial.
- [x] **Paso 2:** Frontend (`apps/web`) con React + TypeScript + Vite + base responsive/PWA.
- [x] **Paso 3:** Backend (`apps/api`) con NestJS + TypeScript + validación de entorno + health check + OpenAPI/Swagger.
- [ ] **Paso 4:** Docker Compose con MySQL 8, red privada, volumen persistente, health checks y Nginx. **Diferido intencionalmente** para el despliegue/piloto ([ADR-0002](docs/decisions/ADR-0002-diferimiento-docker-nginx.md)).
- [x] **Paso 5:** Prisma ORM, diseño de esquema inicial de identidad/auditoría y primeras migraciones versionadas.
- [x] **Paso 6:** Autenticación base, sesiones con rotación/revocación de refresh tokens, OTP desacoplado y autorización inicial por roles/tenant.

**Verificación de Etapa 1 (entorno local Windows 10 + MySQL 8):**

```bash
npm run build
npm run typecheck
npm run test
npm run test:e2e --workspace=@loyalty/api
npm run prisma:migrate:status --workspace=@loyalty/api
npm test --prefix tests/e2e   # suite E2E opaca por tiers 1-4
```

## Roadmap de Etapa 2 (Comercios)

- [x] **Esquema y migración:** estado `PENDING` de comercio, catálogo de categorías, perfil comercial, sucursales y horarios.
- [x] **API de comercio:** perfil, sucursales con horarios y gestión de equipo con jerarquía OWNER/ADMIN/MANAGER/EMPLOYEE y aislamiento multitenant.
- [x] **Alta y gobernanza:** alta autoservicio `PENDING`, aprobación/activación/suspensión y alta directa desde superadministración.
- [x] **Paneles:** perfil, sucursales y equipo en el panel de comercio; listado y aprobación de comercios en superadmin.
- [x] **Pruebas:** unitarias, e2e de API de comercios y E2E opaca existente sin regresiones.

**Detalle:** [Plan de implementación — Etapa 2](docs/architecture/etapa-2-plan.md).

## Roadmap de Etapa 3 (Consumidores y QR)

- [x] **Perfil consumidor:** datos propios (nombre, nombre para mostrar, fecha de nacimiento, ciudad) y estado de teléfono verificado.
- [x] **Verificación de teléfono:** el OTP exitoso registra `phone_verified_at`.
- [x] **QR seguro:** token firmado con HMAC, TTL corto, nonce hasheado y uso único; el QR no contiene datos personales legibles.
- [x] **Escaneo en comercio:** validación de firma/expiración/uso, sucursal del tenant y auditoría de aceptados/rechazados.
- [x] **UI:** generación de QR real en `/mi-qr`, edición de perfil en `/perfil` y panel de escaneo en el panel de comercio.
- [x] **Pruebas:** unitarias, e2e de API de consumidor/QR y E2E opaca sin regresiones.

**Detalle:** [Plan de implementación — Etapa 3](docs/architecture/etapa-3-plan.md).

## Roadmap de Etapa 4 (Fidelización)

- [x] **Programas:** sellos (meta configurable) y puntos (tasa por importe y compra mínima).
- [x] **Recompensas:** costo en sellos/puntos, stock opcional y activación por comercio.
- [x] **Cuentas y movimientos:** saldos por consumidor/programa, transacciones inmutables con saldos resultantes y auditoría.
- [x] **Acreditación:** sellos por cantidad y puntos calculados por importe, con idempotencia y control optimista de concurrencia.
- [x] **Canjes:** validación de saldo, stock y programa, con idempotencia y movimiento negativo registrado.
- [x] **UI:** tarjetas e historial del consumidor; programas, clientes y acreditación/canje en el panel de comercio.
- [x] **Pruebas:** unitarias, e2e de API de fidelización y E2E opaca sin regresiones.

**Detalle:** [Plan de implementación — Etapa 4](docs/architecture/etapa-4-plan.md).

## Roadmap de Etapa 5 (Promociones, niveles y referidos)

- [x] **Promociones/cupones:** porcentaje, importe fijo, 2x1 y producto, con código, vigencia, compra mínima y límites.
- [x] **Canjes:** idempotencia, límites totales/por consumidor con control de concurrencia y auditoría.
- [x] **Niveles:** umbrales por puntos/sellos, beneficios, contadores de por vida y nivel actual en tarjetas.
- [x] **Referidos:** código único, aplicación, bloqueo de autorreferidos/duplicados y calificación con la primera acreditación.
- [x] **UI:** promociones y canjes en comercio; niveles y promociones en tarjetas; referidos en perfil.
- [x] **Pruebas:** unitarias, e2e de API de Etapa 5 y E2E opaca sin regresiones.

**Detalle:** [Plan de implementación — Etapa 5](docs/architecture/etapa-5-plan.md).

## Roadmap de Etapa 6 (PWA pública y directorio)

- [x] **Directorio público:** categorías, búsqueda, comercios activos con perfil y ficha por slug.
- [x] **Promociones públicas:** listado de promociones activas con filtros y condiciones.
- [x] **Publicidad identificada:** campañas por ubicación, orden destacado y etiqueta “Publicidad”.
- [x] **Métricas básicas:** impresiones server-side y registro de clics.
- [x] **UI:** inicio con destacados, explorar real y detalle de comercio.

**Detalle:** [Plan de implementación — Etapa 6](docs/architecture/etapa-6-plan.md).

## Roadmap de Etapa 7 (Monetización)

- [x] **Planes:** planes sembrados y CRUD desde superadmin con límites configurables.
- [x] **Suscripciones:** asignación de plan, estado, período y proveedor por comercio.
- [x] **Límites por plan:** validación en backend de sucursales, empleados, programas y promociones activas.
- [x] **Publicidad administrada:** alta/activación de campañas desde superadmin y métricas para el comercio.
- [x] **UI:** suscripción y publicidad en comercio; planes, suscripciones y campañas en superadmin.
- [ ] **Mercado Pago y facturación fiscal:** pendiente de credenciales y definición (ver plan).

**Detalle:** [Plan de implementación — Etapa 7](docs/architecture/etapa-7-plan.md).

## Documentación técnica

- [Guía de puesta en marcha y recorrido funcional](docs/guides/puesta-en-marcha.md)
- [Flujo de trabajo funcional y técnico](docs/guides/flujo-de-trabajo.md)
- [Contexto funcional y técnico](contexto_proyecto_saas_fidelizacion.md)
- [Plan de implementación — Etapa 1](docs/architecture/etapa-1-plan.md)
- [Plan de implementación — Etapa 2](docs/architecture/etapa-2-plan.md)
- [Plan de implementación — Etapa 3](docs/architecture/etapa-3-plan.md)
- [Plan de implementación — Etapa 4](docs/architecture/etapa-4-plan.md)
- [Plan de implementación — Etapa 5](docs/architecture/etapa-5-plan.md)
- [Plan de implementación — Etapa 6](docs/architecture/etapa-6-plan.md)
- [Plan de implementación — Etapa 7](docs/architecture/etapa-7-plan.md)
- [Guía de migraciones Prisma](docs/architecture/migraciones-prisma.md)
- [ADR-0001: Monorepo y gestor de paquetes](docs/decisions/ADR-0001-monorepo-y-package-manager.md)
- [ADR-0002: Diferimiento de Docker/Nginx en Etapa 1](docs/decisions/ADR-0002-diferimiento-docker-nginx.md)
