# ADR-0001: Estructura de monorepo y gestor de paquetes inicial

- **Estado:** Propuesto (adoptado inicialmente en Etapa 1 - Paso 1, revisable antes de instalar dependencias en Paso 2)
- **Fecha:** 2026-11-26

## Contexto

El proyecto requiere un monorepo con separación clara entre frontend (`apps/web`), backend (`apps/api`), paquetes compartidos (`packages/*`), infraestructura (`infrastructure/`) y documentación (`docs/`).

Al inspeccionar el entorno local de desarrollo (Windows 10) se verificó:
- Node.js `v22.17.0` instalado.
- `npm 11.15.0` instalado.
- `corepack 0.33.0` presente, pero `pnpm` no está instalado ni activado en el PATH.

## Alternativas evaluadas

1. **npm workspaces (recomendada inicialmente)**
   - Incluido por defecto con Node.js 22 (`npm 11`).
   - No requiere instalaciones globales ni modificar configuraciones del sistema en Windows 10.
   - Evita problemas frecuentes de symlinks/permisos en Windows 10.
   - Compatible de forma estándar con Docker multi-stage builds.
   - Costo: \$0.

2. **pnpm workspaces**
   - Más rápido en instalaciones repetidas y más estricto en el aislamiento de dependencias entre paquetes.
   - Mencionado como ejemplo en la estructura propuesta del documento de contexto.
   - Requiere habilitar `corepack` o instalar `pnpm` globalmente en Windows 10 (modificación global del entorno).
   - Costo: \$0.

## Decisión

Iniciar el monorepo con **npm workspaces** definido en el `package.json` raíz (`"workspaces": ["apps/*", "packages/*"]`), manteniendo la estructura de carpetas idéntica a la propuesta en el documento de contexto.

## Consecuencias

- Permite iniciar y verificar el Paso 1 de inmediato sin tocar la configuración global de Windows 10.
- Si el propietario del proyecto prefiere `pnpm`, el cambio antes del Paso 2 es trivial (agregar `pnpm-workspace.yaml` y activar `pnpm` con su autorización).
