# Plataforma SaaS de Fidelización y Publicidad Local

Plataforma multicomercio y multitenant de fidelización de clientes (sellos, puntos, niveles, cupones, recompensas y referidos) y publicidad local, diseñada inicialmente para comercios de **Caleta Olivia, Santa Cruz, Argentina**.

> **Estado actual:** Etapa 1 (Fundamentos) implementada y verificada — Pasos 1, 2, 3, 5 y 6 completos. El Paso 4 (Docker Compose / Nginx) queda **diferido intencionalmente** para el despliegue/piloto (ver [ADR-0002](docs/decisions/ADR-0002-diferimiento-docker-nginx.md)).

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

## Documentación técnica

- [Contexto funcional y técnico](contexto_proyecto_saas_fidelizacion.md)
- [Plan de implementación — Etapa 1](docs/architecture/etapa-1-plan.md)
- [Guía de migraciones Prisma](docs/architecture/migraciones-prisma.md)
- [ADR-0001: Monorepo y gestor de paquetes](docs/decisions/ADR-0001-monorepo-y-package-manager.md)
- [ADR-0002: Diferimiento de Docker/Nginx en Etapa 1](docs/decisions/ADR-0002-diferimiento-docker-nginx.md)
