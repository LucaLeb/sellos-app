# ADR-0002: Diferimiento de Docker Compose y Nginx en Etapa 1

- **Estado:** Aceptado
- **Fecha:** 2026-11-28

## Contexto

El plan de Etapa 1 (`docs/architecture/etapa-1-plan.md`) contempla un Paso 4 con `docker-compose.yml` (MySQL 8, API, web y Nginx), red privada, volumen persistente y health checks.

Al cerrar la Etapa 1 se verificó que:

- El entorno de desarrollo real es Windows 10 con **MySQL 8 local**, suficiente para build, migraciones Prisma, pruebas unitarias y la suite E2E opaca.
- Todavía no existe dominio, servidor de producción configurado ni proveedor OTP definitivo.
- Incorporar contenedores ahora agrega complejidad operativa (volúmenes, redes, healthchecks, proxy) sin habilitar ninguna funcionalidad de producto que no esté ya cubierta por el entorno local.
- La suite E2E de aceptación (`tests/e2e`, test `T1-A1`) codifica que en esta etapa **no** deben existir Dockerfiles, `docker-compose` ni configuraciones Nginx.

## Alternativas evaluadas

1. **Implementar Docker/Nginx ahora (plan original).**
   - Reproducibilidad temprana del entorno.
   - Costo: más superficie de configuración a mantener y validar sin servidor objetivo ni dominio; contradice la suite E2E actual.
2. **Diferir Docker/Nginx al despliegue/piloto (recomendada).**
   - Mantiene la Etapa 1 enfocada en código, seguridad y pruebas sobre MySQL local.
   - Costo: el entorno queda atado a la instalación local de MySQL hasta la etapa de despliegue.
3. **Eliminar Docker/Nginx del alcance definitivamente.**
   - Reduce trabajo, pero contradice el requisito de despliegue con Docker del documento de contexto.

## Decisión

Diferir la implementación de Docker Compose y Nginx hasta la etapa de despliegue/piloto (Roadmap, Etapa 8). Durante la Etapa 1:

- El entorno de desarrollo y pruebas usa MySQL 8 local (`sellos_app` en Windows 10).
- `infrastructure/{docker,nginx,scripts}` permanece con archivos `.gitkeep`.
- La suite E2E mantiene la verificación de omisión (`T1-A1`).
- `README.md` y `docs/architecture/etapa-1-plan.md` reflejan este estado.

## Consecuencias

- Se cierra la Etapa 1 sin deuda funcional de producto; solo queda pendiente la infraestructura de despliegue.
- Al iniciar el despliegue se deberá crear `docker-compose.yml`, Dockerfiles de `api`/`web`, configuración Nginx, red privada, volumen persistente, health checks y scripts de backup/restore.
- En ese momento se actualizarán `T1-A1` (hoy exige su ausencia), este ADR y la documentación de operación.
- Sin impacto en costos: no se agregan servicios pagos ni infraestructura adicional.
