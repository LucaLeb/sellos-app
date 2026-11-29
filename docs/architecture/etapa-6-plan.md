# Plan de Implementación — Etapa 6 (PWA pública y directorio)

> **Estado:** implementada y verificada. La publicidad paga se identifica como “Publicidad”; la facturación de campañas se trata en Etapa 7.

## Objetivo

Publicar un directorio comercial público (sin autenticación) con fichas de comercios activos, categorías, búsqueda, promociones vigentes y espacios publicitarios claramente identificados, con métricas básicas de impresiones y clics.

## Modelo de datos

Migración: `apps/api/prisma/migrations/20261128220000_etapa6_7_directorio_monetizacion`.

- `AdPlacement` (`HOME`, `EXPLORE`, `PROMOTIONS`), `AdCampaignStatus`.
- `ad_campaigns`: campaña por tenant, ubicación, estado, ventana de vigencia, contadores `impressions` y `clicks`.

## API pública (`/api/v1/public`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/public/categories` | Categorías con cantidad de comercios activos |
| GET | `/public/merchants` | Búsqueda por texto/categoría, paginada; solo comercios `ACTIVE` con perfil |
| GET | `/public/merchants/:slug` | Ficha con sucursales, horarios y promociones vigentes |
| GET | `/public/promotions` | Promociones activas de comercios activos, con filtros |
| POST | `/public/ads/:campaignId/click` | Registrar clic en espacio publicitario |

Reglas:

- Solo se exponen comercios `ACTIVE` con perfil comercial.
- Las promociones deben estar `ACTIVE` y dentro de su ventana.
- Los comercios con campaña activa en `HOME`/`EXPLORE` aparecen primero y con `sponsored: true` y `sponsoredCampaignId`.
- Las impresiones se incrementan server-side cuando se listan campañas activas; los clics se registran vía endpoint público.
- El contenido patrocinado se etiqueta como “Publicidad” en la interfaz.

## Frontend

- **`/`**: sección “Comercios destacados” con patrocinados etiquetados y enlace al directorio.
- **`/explorar`**: directorio real con búsqueda, filtros por categoría, tarjetas de comercio y promociones activas; etiqueta “Publicidad”.
- **`/comercios/:slug`**: ficha pública con perfil, sucursales, horarios, contacto y promociones.
- Clic en tarjeta patrocinada registra el clic antes de navegar.

## Verificación

- `build`, `typecheck`, `lint`: OK.
- E2E API: escenarios públicos en `public-billing-ads.e2e-spec.ts` (directorio, exclusión de suspendidos/sin perfil, detalle, promociones, publicidad y tracking).
- Suite E2E opaca: 101/101 sin regresiones.

## Fuera de alcance / pendientes

- Búsqueda avanzada (geolocalización, orden por cercanía, filtros múltiples).
- SEO/Open Graph y páginas server-side.
- Subida de imágenes (logo/portada siguen siendo URL).
- Gestión de categorías desde superadmin.
- Publicidad segmentada por audiencias y métricas de conversión (Etapa 7/8).
