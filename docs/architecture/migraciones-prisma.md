# Guía Operativa de Migraciones con Prisma y MySQL 8 (`@loyalty/api`)

Este documento define el flujo seguro para validar esquemas, generar el cliente Prisma, crear y aplicar migraciones versionadas en MySQL 8 (`sellos_app`) y ejecutar procedimientos de recuperación o reversión controlada en el backend `@loyalty/api`.

---

## 1. Configuración y resolución de `.env` en `@loyalty/api`

- **Versión fijada:** `@loyalty/api` utiliza **Prisma 6 (`6.19.3`)** (`prisma` y `@prisma/client`) con el archivo de esquema ubicado en `apps/api/prisma/schema.prisma`.
- **Fuente única de variables de entorno:** En desarrollo local, el archivo `.env` reside exclusivamente en la raíz del repositorio (`c:\Proyectos\sellos-kravix\.env`) y permanece ignorado por Git. **No** debe crearse una copia `apps/api/.env`.
- **Wrapper CLI (`apps/api/prisma/run-prisma.cjs`):** Cuando se ejecutan scripts desde la raíz mediante `npm run ... --workspace=@loyalty/api`, el directorio de trabajo es `apps/api/`, y el CLI de Prisma 6 no asciende automáticamente a `../../.env`. Por ello, todos los scripts `prisma:*` de `apps/api/package.json` invocan `node prisma/run-prisma.cjs`:
  - Si `DATABASE_URL` **no** está definida en `process.env` y `SKIP_DOTENV !== 'true'`, carga las variables desde `.env` en la raíz del monorepo usando `node:util` (`parseEnv`).
  - Si `DATABASE_URL` ya fue inyectada en el entorno (CI/CD, producción o tests E2E) o `SKIP_DOTENV=true`, respeta el entorno existente sin leer archivos `.env`.
  - Nunca imprime ni expone credenciales en consola.

---

## 2. Comandos seguros de validación, generación y estado

Todos los comandos pueden ejecutarse desde la raíz del monorepo:

```powershell
# 1. Validar sintaxis y consistencia de apps/api/prisma/schema.prisma
npm run prisma:validate --workspace=@loyalty/api

# 2. Generar Prisma Client (@prisma/client)
npm run prisma:generate --workspace=@loyalty/api

# 3. Verificar estado de migraciones aplicadas vs pendientes
npm run prisma:migrate:status --workspace=@loyalty/api
```

Si `DATABASE_URL` ya está exportada en la shell con `cwd = apps/api`, también es válido ejecutar directamente:

```powershell
npx prisma validate
npx prisma generate
npx prisma migrate status
```

Para confirmar en MySQL 8 qué migraciones quedaron registradas, se puede consultar la tabla de control `_prisma_migrations` (sin exponer credenciales):

```sql
SELECT migration_name, finished_at, rolled_back_at, applied_steps_count
FROM _prisma_migrations
ORDER BY started_at DESC;
```

---

## 3. Crear nuevas migraciones en desarrollo

### 3.1 Restricción de Shadow Database en MySQL 8 (`P3014` / `ER_DBACCESS_DENIED_ERROR`)

Por principio de mínimo privilegio, el usuario de aplicación configurado en `.env` puede crear y modificar tablas dentro de `sellos_app`, pero **no** tiene permisos `CREATE DATABASE` / `DROP DATABASE`. Al ejecutar `prisma migrate dev` sin una base shadow preexistente, Prisma intenta crear una base temporal y falla con código `P3014`.

Existen dos formas seguras de trabajar según los permisos disponibles:

1. **Opción A — Base Shadow dedicada (si el DBA aprovisionó una base vacía exclusiva, p. ej. `sellos_app_shadow`):**
   - Definir `SHADOW_DATABASE_URL` en `.env` apuntando únicamente a esa base dedicada vacía (nunca apuntar a `sellos_app` ni a una base con datos reales, ya que Prisma la reinicia por completo).
   - Declarar `shadowDatabaseUrl = env("SHADOW_DATABASE_URL")` en el bloque `datasource db` de `schema.prisma` cuando el entorno utilice esa base dedicada, y ejecutar:
     ```powershell
     npx prisma migrate dev --name nombre_descriptivo_del_cambio
     ```

2. **Opción B — Flujo determinista con `prisma migrate diff` + `prisma migrate deploy` (cuando no hay permisos `CREATE DATABASE`):**
   - Mantener la base local `sellos_app` sincronizada con las migraciones previas (`npm run prisma:migrate:status --workspace=@loyalty/api`).
   - Editar `apps/api/prisma/schema.prisma` y validar con `npm run prisma:validate --workspace=@loyalty/api`.
   - Crear el directorio versionado con timestamp UTC (`YYYYMMDDHHMMSS_<descripcion>`), por ejemplo `apps/api/prisma/migrations/20261126210000_agregar_indice/migration.sql`, y generar el SQL en UTF-8 **sin BOM**:
     ```powershell
     # Compara el esquema actual de la base (o vacío con --from-empty en la migración inicial)
     # contra el nuevo schema.prisma y genera el script SQL:
     npm run prisma:migrate:diff --workspace=@loyalty/api '--' --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script --output prisma/migrations/<TIMESTAMP>_<nombre>/migration.sql
     ```
     *(En PowerShell, `--` debe ir entre comillas `'--'` para que PowerShell no lo consuma como separador propio antes de pasarlo a `npm` -> Prisma; evitar también `>` porque puede escribir archivos UTF-16 con BOM, usando siempre `--output` directamente).*
   - **Inspeccionar manualmente** el `migration.sql` generado (índices, claves foráneas, enums, valores por defecto y ausencia de `DROP` accidentales).
   - Aplicar la migración sobre la base local mediante:
     ```powershell
     npm run prisma:migrate:deploy --workspace=@loyalty/api
     npm run prisma:migrate:status --workspace=@loyalty/api
     npm run prisma:generate --workspace=@loyalty/api
     ```

---

## 4. Aplicar migraciones en staging y producción

En staging y producción:

- **Permitido únicamente:**
  ```powershell
  npm run prisma:migrate:deploy --workspace=@loyalty/api
  npm run prisma:migrate:status --workspace=@loyalty/api
  ```
- **Estrictamente prohibido en staging/producción:**
  - `prisma migrate dev` (intenta usar shadow DB y puede pedir reinicio destructivo).
  - `prisma db push` (omite el historial versionado en `_prisma_migrations` y puede provocar pérdida de datos).
  - `prisma migrate reset` (elimina todas las tablas y destruye los datos existentes).

Antes de ejecutar `prisma migrate deploy` en producción:
1. Tomar un respaldo lógico consistente con `mysqldump` (sección 5.1).
2. Revisar en revisión de código cada archivo `migration.sql` pendiente.
3. Ejecutar `prisma migrate deploy` y verificar con `prisma migrate status` que el código de salida sea `0` (`Database schema is up to date!`).

---

## 5. Procedimientos seguros para revertir y recuperar migraciones

MySQL 8 ejecuta la mayoría de las sentencias DDL (`CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`) con **commit implícito** (no son transaccionales). Si una migración falla a mitad de ejecución o introduce un problema tras desplegar, seguir este protocolo estricto:

### 5.1 Respaldo previo obligatorio (`backup`)

Antes de cualquier intervención manual o reversión sobre la base de datos:

```powershell
mysqldump --host=127.0.0.1 --port=3306 --user=<USUARIO> --password --single-transaction --routines --triggers --set-gtid-purged=OFF sellos_app > respaldo_sellos_app_$(Get-Date -Format "yyyyMMdd_HHmmss").sql
```

### 5.2 Estrategia recomendada ante error funcional: Forward-Fix

Cuando una migración ya se aplicó correctamente y se detecta un bug en producción:
- **No** editar ni borrar archivos de migración ya aplicados ni alterar manualmente `_prisma_migrations`.
- Crear una **nueva migración compensatoria** (*forward-fix*) que agregue, restaure o ajuste columnas/índices de forma compatible hacia adelante (preservando datos), y desplegarla con `prisma migrate deploy`.

### 5.3 Recuperación ante migración fallida a mitad de ejecución

Si `prisma migrate deploy` falla y deja una migración en estado pendiente/fallido en `_prisma_migrations` (`finished_at IS NULL`):

1. **Inspeccionar estado:**
   ```powershell
   npm run prisma:migrate:status --workspace=@loyalty/api
   ```
   y verificar en MySQL qué pasos del `migration.sql` llegaron a ejecutarse.

2. **Escenario A — Rollback manual + `resolve --rolled-back`:**
   - Si se decide revertir lo ejecutado parcialmente, aplicar un SQL inverso exacto contra MySQL (solo tras confirmar el respaldo de la sección 5.1) para dejar el esquema igual que antes de la migración fallida.
   - Registrar el rollback en Prisma para desbloquear el historial (ejecutar desde `apps/api`):
     ```powershell
     Set-Location apps/api
     node prisma/run-prisma.cjs migrate resolve --rolled-back "<NOMBRE_CARPETA_MIGRACION>"
     ```
   - Corregir el archivo `migration.sql` (o generar una nueva migración corregida) y volver a ejecutar `npm run prisma:migrate:deploy --workspace=@loyalty/api`.

3. **Escenario B — Completar manualmente + `resolve --applied`:**
   - Si se aplicaron en MySQL los pasos restantes del `migration.sql` fallido hasta dejar el esquema idéntico al esperado por esa migración (ejecutar desde `apps/api`):
     ```powershell
     Set-Location apps/api
     node prisma/run-prisma.cjs migrate resolve --applied "<NOMBRE_CARPETA_MIGRACION>"
     ```
   - Confirmar estado limpio con `npm run prisma:migrate:status --workspace=@loyalty/api`.

### 5.4 Restauración desde respaldo (`mysqldump`)

Si ocurrió una pérdida o corrupción grave de datos tras una operación destructiva, restaurar el último respaldo validado en una ventana de mantenimiento:

```powershell
mysql --host=127.0.0.1 --port=3306 --user=<USUARIO> --password sellos_app < respaldo_sellos_app_YYYYMMDD_HHMMSS.sql
```

Luego verificar la consistencia del historial ejecutando `npm run prisma:migrate:status --workspace=@loyalty/api`.
