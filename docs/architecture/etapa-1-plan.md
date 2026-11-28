# Plan de Implementación — Etapa 1 (Fundamentos)

Este documento detalla los pasos incrementales y verificables de la Etapa 1, respetando las decisiones definitivas de `contexto_proyecto_saas_fidelizacion.md`.

> **Estado de la etapa:** Pasos 1, 2, 3, 5 y 6 **completados y verificados**. El Paso 4 (Docker Compose / Nginx) está **diferido intencionalmente** para el despliegue/piloto; ver [ADR-0002](../decisions/ADR-0002-diferimiento-docker-nginx.md). La suite E2E opaca (`tests/e2e`) codifica esa omisión en `T1-A1`.

## Objetivo de Etapa 1

Dejar una base funcional, segura, probada y reproducible sobre la cual construir los módulos de comercios (Etapa 2), consumidores y QR (Etapa 3) y fidelización (Etapa 4), sin incorporar infraestructura innecesaria ni servicios pagos.

## Pasos ordenados

### Paso 1 — Estructura del repositorio (completado)
- Monorepo con separación explícita entre `apps/`, `packages/`, `infrastructure/` y `docs/`.
- Workspaces configurados en `package.json` con `npm` (ver `ADR-0001`).
- Repositorio Git inicializado con `.gitignore` estricto (protegiendo `.env`).
- Plantilla `.env.example` sin secretos y `README.md` inicial.
- **Verificación:** `git status`, `git check-ignore -v .env`, inspección de workspaces con `npm`.

### Paso 2 — Frontend (`apps/web`)
- Proyecto React + TypeScript + Vite en `apps/web`.
- Estructura modular inicial preparada para las tres experiencias (consumidor PWA, panel comercio, superadmin).
- Diseño responsive mobile-first y configuración base de PWA (`manifest`, íconos base, registro preparado de service worker).
- Estilos según decisión confirmada (Tailwind CSS recomendado).
- **Verificación:** `npm run build --workspace=@loyalty/web`, `typecheck` y pruebas unitarias básicas con Vitest.

### Paso 3 — Backend (`apps/api`)
- Proyecto NestJS + TypeScript en `apps/api` con arquitectura de monolito modular.
- Validación estricta de variables de entorno al arranque (fail-fast).
- Seguridad HTTP base (`helmet`, CORS restringido, rate limiting con `@nestjs/throttler`, validación de DTOs).
- Documentación OpenAPI/Swagger habilitada en desarrollo.
- Endpoints de salud (`GET /api/v1/health/live` y `GET /api/v1/health/ready`).
- **Verificación:** compilación, tests unitarios y e2e del health check.

### Paso 4 — Docker y MySQL 8 (`infrastructure/` + `docker-compose.yml`) — DIFERIDO INTENCIONALMENTE

> **Decisión:** este paso se pospone al despliegue/piloto ([ADR-0002](../decisions/ADR-0002-diferimiento-docker-nginx.md)). Durante la Etapa 1 el desarrollo y las pruebas se ejecutan sobre MySQL 8 local en Windows 10, y `infrastructure/{docker,nginx,scripts}` permanece con `.gitkeep`. La suite E2E verifica explícitamente que no existan Dockerfiles, `docker-compose` ni configuraciones Nginx (`T1-A1`). Al implementarse, se actualizarán esta sección, el test y el `README`.

- `docker-compose.yml` reproducible con contenedores dedicados: `mysql`, `api`, `web` y `nginx`.
- Red Docker privada interna; MySQL sin exposición pública a Internet.
- Volumen persistente propio para datos de MySQL.
- Health checks en contenedores y dependencias ordenadas (`depends_on: condition: service_healthy`).
- Configuración inicial de Nginx como proxy inverso (HTTP en entorno local/pruebas, listo para HTTPS con dominio).
- **Verificación:** validación sintáctica de compose, documentación de operación y pruebas en entorno con Docker (y compatibilidad verificada con MySQL local en Windows 10).

### Paso 5 — Base de datos y Prisma (`apps/api/prisma`)
- Configuración de Prisma apuntando a MySQL 8.
- Diseño documentado del esquema inicial mínimo para Etapa 1:
  - `users` (identidad central única)
  - `tenants` (estructura mínima para membresías y aislamiento)
  - `tenant_members` (vínculo usuario-comercio y rol)
  - `user_sessions` (refresh tokens hasheados, rotación, familia de tokens y revocación)
  - `otp_challenges` (desafíos OTP hasheados, vencimiento, intentos máximos y propósito)
  - `consents` (versión, fecha y alcance según Ley 25.326)
  - `audit_logs` (auditoría de eventos críticos de autenticación y seguridad)
- Primera migración versionada y guía de aplicación/reversión segura.
- **Verificación:** ejecución real de migración contra MySQL 8, consulta en `health/ready` y verificación de persistencia.

### Paso 6 — Autenticación y autorización base (`apps/api/src/modules/auth`)
- Identidad central única (un usuario puede ser consumidor y miembro de uno o más comercios).
- JWT de corta duración (`accessToken`) + `refreshToken` opaco/hasheado en DB con rotación, detección de reuso y revocación por sesión.
- Contraseñas hasheadas con Argon2id (según estrategia confirmada para paneles).
- Interfaz desacoplada `OtpProvider` con implementación simulada estrictamente bloqueada fuera de `development`/`test`.
- Rate limiting específico en endpoints de login y OTP.
- Guards y decoradores en backend para extraer identidad y validar membresía/rol de tenant sin confiar nunca en el frontend.
- **Verificación:** suite de pruebas automatizadas (flujo de auth, rotación y revocación de refresh tokens, expiración y límite de intentos de OTP, y pruebas de aislamiento entre tenants).
