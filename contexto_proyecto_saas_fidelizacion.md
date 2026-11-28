# Plataforma SaaS de fidelización y publicidad local

## Documento de contexto y traspaso técnico

**Estado:** especificación funcional y técnica inicial cerrada; Etapa 1
pendiente de implementación.\
**Mercado piloto:** Caleta Olivia, Santa Cruz, Argentina.\
**Idioma de trabajo:** español.\
**Nombre comercial:** pendiente de definición.\
**Dominio:** todavía no adquirido.\
**Presupuesto:** minimizar costos hasta validar el producto.

------------------------------------------------------------------------

# 1. Propósito del documento

Este documento consolida las decisiones y requisitos definidos para
construir una plataforma SaaS de fidelización de clientes y publicidad
local, inicialmente para comercios de Caleta Olivia.

Debe utilizarse como contexto de trabajo por cualquier asistente de IA,
desarrollador o colaborador que participe en el proyecto. No es una
transcripción literal del chat: es una especificación consolidada.

La IA que reciba este documento debe respetar las decisiones aquí
establecidas, identificar explícitamente cualquier supuesto nuevo y no
inventar costos, proveedores, requisitos legales ni capacidades
técnicas.

# 2. Visión del producto

Construir una plataforma centralizada, multicomercio y multitenant que
permita a distintos negocios ofrecer programas de fidelización y
promociones a consumidores mediante una única aplicación web progresiva
(PWA).

El consumidor tendrá una cuenta gratuita que podrá utilizar en distintos
comercios. Cada comercio administrará su propio programa, sus puntos,
sellos, niveles, recompensas y promociones.

Los saldos y beneficios estarán aislados por comercio/programa: no serán
transferibles ni convertibles entre comercios.

La plataforma también funcionará como canal de difusión publicitaria
local. Los comercios podrán pagar por ubicaciones destacadas y campañas.
El directorio comercial básico será gratuito.

El lanzamiento inicial se limitará a Caleta Olivia. La arquitectura debe
permitir incorporar otras localidades más adelante, sin diseñar
prematuramente una infraestructura distribuida.

# 3. Decisiones definitivas

  -----------------------------------------------------------------------
  Área                                Decisión
  ----------------------------------- -----------------------------------
  Marca                               Independiente; nombre pendiente

  Mercado inicial                     Caleta Olivia, Santa Cruz,
                                      Argentina

  Experiencia consumidor              Una PWA para todos los comercios

  Exploración                         Libre, sin registro obligatorio

  Acumulación/canje                   Requiere cuenta y teléfono
                                      verificado

  Identificación                      Teléfono + QR

  Comercios                           Plataforma multitenant

  Sucursales                          Soportar múltiples sucursales desde
                                      el diseño inicial

  Puntos                              El empleado ingresa el importe de
                                      la compra

  Fidelización                        Sellos, puntos, niveles, cupones,
                                      recompensas y referidos

  Recompensas                         Cada comercio financia sus propios
                                      beneficios

  Directorio                          Gratuito

  Publicidad                          Solo espacios y campañas pagas

  Monetización principal              Suscripción mensual fija por
                                      comercio

  Ingresos complementarios            Publicidad destacada y campañas

  Infraestructura                     Servidor propio Ubuntu Server 24.04

  Despliegue                          Docker / Docker Compose

  Dominio                             Todavía no disponible

  Presupuesto                         Minimizar gastos hasta validar el
                                      producto

  Desarrollo                          El usuario desarrollará con
                                      asistencia de IA
  -----------------------------------------------------------------------

No se ha definido todavía el nombre del producto, el proveedor OTP, el
proveedor de correo, el dominio, el diseño visual definitivo ni los
precios comerciales finales.

# 4. Usuarios y experiencias

## 4.1 Consumidor (PWA)

Debe permitir:

-   Explorar comercios, categorías, fichas y promociones sin iniciar
    sesión.
-   Crear una cuenta gratuita cuando quiera acumular o canjear.
-   Verificar el teléfono mediante OTP.
-   Consultar tarjetas y programas de cada comercio.
-   Consultar sellos, puntos, niveles, recompensas y cupones.
-   Consultar historial de movimientos.
-   Mostrar un QR personal para identificarse en un comercio.
-   Consultar promociones y beneficios disponibles.
-   Administrar perfil, preferencias y consentimientos.
-   Retirar consentimiento de marketing y gestionar preferencias de
    comunicación.

Navegación inicial sugerida:

-   Inicio
-   Tarjetas
-   Mi QR
-   Explorar
-   Perfil

El QR no debe contener el teléfono, saldo, puntos ni información
personal legible. Debe ser firmado, tener vencimiento corto y contar con
nonce o mecanismo equivalente para evitar reutilización.

La exploración pública no debe requerir registro. El registro será
necesario para acumular y canjear beneficios.

## 4.2 Panel del comercio

Cada comercio podrá administrar exclusivamente su información:

-   Perfil comercial.
-   Una o varias sucursales.
-   Horarios, ubicación, redes y material multimedia.
-   Empleados y permisos.
-   Clientes vinculados a sus propios programas.
-   Programas de fidelización.
-   Reglas de sellos y puntos.
-   Niveles.
-   Recompensas y canjes.
-   Cupones y promociones.
-   Referidos.
-   Publicidad y campañas contratadas.
-   Estadísticas.
-   Suscripción y estado de cuenta.

Roles iniciales propuestos:

-   Propietario: control total del comercio.
-   Administrador: configuración y operación.
-   Encargado: operaciones y consultas autorizadas.
-   Empleado: operaciones de acreditación y canje permitidas.

Los permisos deben comprobarse siempre en el backend. Ocultar botones en
el frontend no es control de seguridad.

## 4.3 Superadministración

El equipo propietario de la plataforma podrá administrar:

-   Comercios y estados.
-   Usuarios y permisos globales.
-   Planes y funcionalidades.
-   Suscripciones y pagos.
-   Espacios publicitarios y campañas.
-   Categorías del directorio.
-   Moderación de contenido.
-   Métricas globales.
-   Auditoría.
-   Parámetros generales.

# 5. Reglas de negocio fundamentales

## 5.1 Aislamiento multitenant

-   Cada comercio es un tenant.
-   Los datos comerciales deben estar asociados al tenant
    correspondiente.
-   Las entidades que dependen de una sucursal deben incluir su relación
    con la sucursal.
-   El backend determina el tenant a partir de la identidad y permisos
    autenticados.
-   Nunca se debe confiar en un `tenant_id` enviado libremente por el
    frontend.
-   Un usuario puede ser consumidor y también empleado o propietario de
    uno o más comercios, con una sola identidad central.
-   Un comercio nunca puede consultar la lista de clientes, teléfonos ni
    actividad privada de otro comercio.
-   Las campañas segmentadas se distribuyen desde la plataforma,
    respetando consentimiento y privacidad. El anunciante no recibe
    listados de teléfonos de otros comercios.

## 5.2 Identidad y teléfono

-   No solicitar DNI como requisito rutinario.
-   Verificar el teléfono con OTP mediante un proveedor que se definirá
    más adelante.
-   Aplicar límites de intentos, expiración, protección contra abuso y
    rate limiting.
-   No exponer el número de teléfono en el QR.
-   Separar identidad central del vínculo entre consumidor y comercio.

## 5.3 Programas de fidelización

La plataforma debe contemplar:

### Sellos

-   Por visita, servicio o condición definida por el comercio.
-   Meta configurable.
-   Recompensa al completar la tarjeta.
-   Registro de cada acreditación y canje.

### Puntos

-   El empleado ingresa el importe de la compra.
-   El backend calcula los puntos conforme a las reglas vigentes del
    programa.
-   Permitir multiplicadores o bonificaciones configurables.
-   Permitir reglas de canje y expiración.
-   Registrar importe declarado, regla aplicada, puntos acreditados y
    actor.

### Niveles

-   Niveles iniciales ilustrativos: bronce, plata y oro.
-   Umbrales y beneficios configurables.
-   Períodos de evaluación y reglas de permanencia o descenso.
-   Niveles separados por comercio/programa.

### Cupones y promociones

-   Porcentaje de descuento.
-   Importe fijo.
-   2x1.
-   Producto o servicio.
-   Horarios, vigencia y límites de uso.
-   Condiciones y restricciones visibles al consumidor.

### Referidos

-   Código o enlace de invitación.
-   Relación entre invitador e invitado.
-   Recompensa solo después de cumplirse una condición válida.
-   Protección contra autorreferidos y cuentas duplicadas.

## 5.4 Inmutabilidad de movimientos

-   Los movimientos de puntos, sellos y canjes no se editan ni eliminan
    como mecanismo ordinario.
-   Los errores se corrigen mediante movimientos compensatorios.
-   Guardar actor, fecha, sucursal, comercio, programa, referencia,
    motivo y saldo resultante cuando corresponda.
-   Usar transacciones de base de datos.
-   Implementar idempotencia para evitar dobles acreditaciones por
    reintentos.
-   Controlar concurrencia y posibles canjes simultáneos.
-   No permitir que una modificación posterior de las reglas altere
    retroactivamente operaciones ya registradas.

## 5.5 Operación con QR

Flujo previsto:

1.  Consumidor abre su QR desde la PWA.
2.  Empleado autenticado escanea el QR.
3.  Backend valida firma, vencimiento, nonce y uso.
4.  Backend valida comercio, sucursal, programa, empleado y permisos.
5.  Empleado ingresa el importe de compra cuando corresponde.
6.  Backend aplica las reglas vigentes y límites.
7.  Backend registra el movimiento de forma transaccional e idempotente.
8.  Se devuelve el resultado al empleado y al consumidor.
9.  El movimiento queda auditado.

El QR identifica al usuario, pero no autoriza por sí solo una
acreditación o canje.

# 6. Publicidad y directorio

## 6.1 Directorio gratuito

Cada comercio podrá tener una ficha básica con:

-   Nombre y descripción.
-   Categoría.
-   Dirección y sucursales.
-   Horarios.
-   Redes sociales.
-   Fotos.
-   Promociones o beneficios habilitados.

## 6.2 Publicidad paga

Modalidades previstas:

-   Comercios destacados.
-   Ubicaciones patrocinadas en Inicio y Explorar.
-   Promociones destacadas.
-   Categorías patrocinadas.
-   Campañas especiales.
-   Campañas segmentadas según criterios permitidos y consentimientos.

Medición:

-   Impresiones.
-   Clics.
-   Cupones activados.
-   Canjes.
-   Conversiones cuando exista evidencia verificable.

No confundir impresiones o clics con ventas reales.

Los espacios pagos deben identificarse claramente como publicidad.

# 7. Monetización y planes

Modelo principal: suscripción mensual fija por comercio. La publicidad y
campañas serán ingresos complementarios.

No establecer como regla inicial una comisión por cada sello, punto o
cliente.

Planes hipotéticos discutidos, aún no validados comercialmente:

  -----------------------------------------------------------------------
  Plan ilustrativo                    Límites/funciones
  ----------------------------------- -----------------------------------
  Inicial                             1 sucursal, 1 empleado, hasta 50
                                      clientes, 1 programa, 1 promoción
                                      activa y directorio

  Comercio                            1 sucursal, 3 empleados, clientes
                                      ilimitados, 3 programas, 5
                                      promociones y estadísticas
                                      completas

  Premium                             Hasta 5 sucursales, 10 empleados,
                                      programas y promociones ilimitados,
                                      estadísticas avanzadas, publicidad
                                      destacada y campañas segmentadas
  -----------------------------------------------------------------------

Los precios mencionados anteriormente eran ejemplos no validados y no
deben tratarse como tarifas aprobadas. Se deben investigar costos y
validar disposición a pagar antes de fijarlos.

Cada comercio financia sus propias recompensas. La plataforma no asumirá
el costo de los premios.

La integración de Mercado Pago para suscripciones podrá incorporarse en
una etapa posterior. Los webhooks deben verificarse y el backend debe
consultar el estado real del pago/suscripción. Mercado Pago no reemplaza
las obligaciones de facturación fiscal ante ARCA.

Estados de suscripción considerados: `trial`, `pending`, `active`,
`past_due`, `paused`, `cancelled`. Un período de gracia de siete días
fue una propuesta, no una decisión definitiva.

# 8. Arquitectura técnica acordada

## 8.1 Enfoque

-   Monolito modular.
-   API REST.
-   Aplicación web responsive/PWA.
-   Base de datos relacional.
-   Separación por módulos de dominio.
-   No usar microservicios en la primera versión.
-   Evitar dependencias pagas hasta que sean necesarias.

## 8.2 Stack recomendado

-   Frontend: React + TypeScript + Vite.
-   PWA: soporte instalable y responsive.
-   Estilos: Tailwind CSS, sujeto a confirmación durante el setup.
-   Backend: Node.js + TypeScript + NestJS.
-   Base de datos: MySQL 8.
-   ORM: Prisma.
-   Validación: Zod o validación equivalente en API.
-   API: REST y OpenAPI/Swagger.
-   Pruebas: Jest/Vitest y Playwright según capa.
-   Infraestructura: Docker Compose.
-   Servidor: Ubuntu Server 24.04.
-   Proxy web: Nginx.
-   HTTPS: configurar cuando exista dominio.
-   Redis: opcional en el futuro para colas, caché o rate limiting; no
    introducirlo en el MVP sin necesidad demostrada.

El stack es una propuesta técnica acordada para iniciar; cualquier
cambio debe justificarse y consultarse antes de reemplazarlo.

## 8.3 Monorepo propuesto

``` text
loyalty-platform/
├── apps/
│   ├── web/                 # React + TypeScript + Vite (PWA)
│   └── api/                 # NestJS + TypeScript
├── packages/
│   ├── shared-types/        # Tipos compartidos
│   ├── validation/          # Esquemas y validaciones compartidas
│   └── shared-utils/        # Utilidades sin lógica de dominio duplicada
├── infrastructure/
│   ├── docker/
│   ├── nginx/
│   └── scripts/
├── docs/
│   ├── architecture/
│   ├── decisions/
│   └── api/
├── .env.example
├── .gitignore
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

Se puede ajustar la estructura por razones técnicas, pero debe
mantenerse clara la separación entre frontend, API, paquetes compartidos
e infraestructura.

# 9. Modelo de datos preliminar

El modelo definitivo debe diseñarse y documentarse antes de crear
migraciones. Entidades candidatas:

## Identidad y acceso

-   `users`
-   `customer_profiles`
-   `tenant_members`
-   `roles`
-   `permissions`
-   `user_sessions`
-   `otp_challenges`
-   `consents`

## Comercios

-   `tenants`
-   `tenant_categories`
-   `branches`
-   `business_hours`
-   `merchant_profiles`
-   `merchant_media`

## Fidelización

-   `loyalty_programs`
-   `loyalty_rules`
-   `customer_programs`
-   `loyalty_accounts`
-   `loyalty_transactions`
-   `stamp_cards`
-   `stamp_transactions`
-   `reward_definitions`
-   `reward_redemptions`
-   `loyalty_tiers`
-   `customer_tier_history`
-   `coupons`
-   `coupon_redemptions`

## Publicidad

-   `campaigns`
-   `campaign_creatives`
-   `campaign_audiences`
-   `campaign_events`
-   `merchant_promotions`
-   `promotion_redemptions`
-   `advertising_slots`
-   `sponsored_placements`

## Administración y monetización

-   `plans`
-   `plan_features`
-   `subscriptions`
-   `subscription_events`
-   `payments`
-   `invoices`
-   `audit_logs`
-   `notifications`
-   `notification_preferences`

No es obligatorio implementar todas estas tablas en Etapa 1. El esquema
debe evolucionar por módulos y migraciones pequeñas, justificadas y
versionadas.

# 10. Seguridad, privacidad y cumplimiento

-   Aplicar la Ley argentina 25.326 de Protección de Datos Personales y
    revisar requisitos aplicables con asesoramiento legal.
-   Consentimiento para marketing separado y opcional respecto de la
    aceptación necesaria para crear y utilizar la cuenta.
-   No condicionar el uso de tarjetas a aceptar publicidad.
-   Registrar versión, fecha y alcance de consentimientos.
-   Permitir baja de comunicaciones y gestión de preferencias.
-   Diseñar procesos de acceso, rectificación y supresión de datos.
-   Definir retención y anonimización.
-   Definir acuerdos y responsabilidades entre plataforma y comercios.
-   No entregar a comercios teléfonos ni bases de clientes de otros
    comercios.
-   Cifrar comunicaciones mediante HTTPS.
-   Guardar secretos en variables de entorno, nunca en Git.
-   Aplicar rate limiting, validación de entrada, protección de sesión y
    controles de acceso.
-   Registrar auditoría de acciones críticas.
-   Hacer backups y probar restauraciones.
-   No publicar MySQL directamente en Internet.
-   No exponer información sensible en logs.
-   Diseñar aislamiento multitenant y probarlo explícitamente.

Esta sección es una guía de diseño, no un dictamen legal ni una
certificación de seguridad.

# 11. Infraestructura y restricciones operativas

La plataforma se desplegará inicialmente en el servidor del usuario con
Ubuntu Server 24.04 y Docker.

Requisitos:

-   Contenedores propios del proyecto.
-   Base de datos propia del proyecto.
-   Volumen persistente propio.
-   Red Docker privada.
-   MySQL accesible únicamente desde la red interna de Docker o
    administración controlada.
-   No reutilizar bases de datos de otros sistemas.
-   No asumir que el servidor actual tiene recursos suficientes: antes
    de producción evaluar CPU, RAM, disco, almacenamiento disponible,
    firewall, exposición de puertos, backups y aislamiento.
-   Configuración reproducible mediante Docker Compose.
-   Archivo `.env.example` sin secretos.
-   Backups externos o fuera del volumen principal, con procedimiento
    probado de restauración.
-   Nginx como proxy inverso.
-   HTTPS cuando se adquiera dominio.
-   Antes de dominio, desarrollo en localhost o entorno de prueba
    controlado.

No inventar IP, rutas, credenciales, nombres de dominio ni puertos
existentes. Pedir los datos necesarios antes de tocar el servidor.

# 12. MVP y criterio de aceptación

El MVP debe demostrar un flujo completo, no solo pantallas:

1.  Superadmin crea o habilita un comercio.
2.  Comercio configura una sucursal.
3.  Comercio crea un programa de fidelización simple de cinco sellos.
4.  Consumidor se registra y verifica su teléfono.
5.  Consumidor abre su QR.
6.  Empleado autenticado escanea el QR.
7.  Empleado acredita un sello.
8.  Consumidor ve el sello en su tarjeta.
9.  Al completar cinco sellos, el consumidor obtiene una recompensa.
10. Empleado valida y registra el canje.
11. El mismo canje no puede reutilizarse.
12. El historial y auditoría reflejan cada operación.
13. Las pruebas demuestran que un comercio no puede acceder a datos de
    otro.

Luego se amplía a puntos por importe, cupones, niveles, referidos,
publicidad y suscripciones.

# 13. Roadmap propuesto

  -----------------------------------------------------------------------
  Etapa                               Contenido
  ----------------------------------- -----------------------------------
  1\. Fundamentos                     Repositorio, workspace, React,
                                      NestJS, MySQL, Docker, migraciones,
                                      configuración y autenticación base

  2\. Comercios                       Alta, perfiles, sucursales,
                                      empleados, roles y paneles

  3\. Consumidores y QR               Registro, OTP, perfil consumidor,
                                      QR y escaneo

  4\. Fidelización                    Sellos, puntos, recompensas,
                                      canjes, historial y auditoría

  5\. Promociones                     Cupones, descuentos, referidos y
                                      niveles

  6\. PWA pública                     Directorio, búsqueda, categorías,
                                      fichas y promociones

  7\. Monetización                    Planes, suscripciones, Mercado
                                      Pago, publicidad y estadísticas

  8\. Piloto                          Seguridad, concurrencia, backups,
                                      restauración, capacitación y
                                      lanzamiento
  -----------------------------------------------------------------------

No fijar fechas sin conocer disponibilidad horaria y capacidad real de
trabajo del usuario.

# 14. Etapa 1: tareas inmediatas

La tarea inmediata es comenzar por fundamentos técnicos, sin adelantarse
a implementar toda la plataforma.

Entregables de Etapa 1:

1.  Confirmar versiones compatibles y herramientas necesarias.
2.  Definir y crear el monorepo.
3.  Configurar package manager y workspaces.
4.  Crear frontend React + TypeScript + Vite.
5.  Crear backend NestJS + TypeScript.
6.  Configurar Docker Compose para API, web y MySQL 8.
7.  Crear volumen persistente y red privada.
8.  Configurar variables de entorno y `.env.example`.
9.  Configurar Prisma y primera migración.
10. Definir tablas iniciales mínimas para usuarios, OTP,
    sesiones/refresh tokens y auditoría de autenticación, según diseño
    elegido.
11. Implementar autenticación segura inicial.
12. Documentar cómo ejecutar, detener, migrar, probar y reconstruir el
    entorno.
13. Verificar health checks y persistencia de datos.

### Autenticación: requisitos

-   Diseñar autenticación preparada para consumidores, empleados y
    administradores.
-   Una identidad central por usuario.
-   Autorización basada en roles/permisos y membresías de tenant.
-   No implementar un usuario global compartido para todos los
    comercios.
-   Definir claramente access token y refresh token, expiración,
    rotación y revocación.
-   Contraseñas, si se utilizan para paneles, deben almacenarse con hash
    robusto (Argon2id o alternativa segura).
-   OTP por teléfono: dejar interfaz de proveedor desacoplada. Para
    desarrollo puede existir un proveedor simulado solo en entorno
    local, que nunca se habilite accidentalmente en producción.
-   Nunca registrar OTP ni tokens sensibles en logs de producción.
-   Proteger endpoints de autenticación con límites de intentos.
-   No asumir proveedor SMS/WhatsApp hasta comparar opciones y costos.
-   El usuario no ha decidido todavía si el acceso de empleados será
    exclusivamente OTP, contraseña o combinación. Proponer una solución
    y explicar sus implicancias antes de fijarla.

# 15. Cómo debe trabajar la IA desarrolladora

La IA debe actuar como arquitecto y desarrollador principal, con foco en
implementación real y verificable.

Reglas de trabajo:

1.  Leer este documento completo antes de proponer cambios.
2.  Respetar decisiones definitivas.
3.  No inventar información del servidor, credenciales, IPs, dominio,
    rutas o archivos existentes.
4.  No asumir que puede acceder al servidor o al repositorio si no tiene
    una herramienta conectada.
5.  Antes de modificar un proyecto existente, inspeccionar su estructura
    y archivos relevantes.
6.  Trabajar una etapa y una tarea concreta por vez.
7.  Explicar qué archivo crea o modifica y entregar su contenido
    completo cuando corresponda.
8.  Evitar pseudocódigo si el usuario pidió implementación.
9.  No generar decenas de archivos de una sola vez sin validar primero
    la estructura.
10. Ejecutar o indicar comandos de prueba y verificar resultados.
11. No declarar una tarea terminada si no se ha probado.
12. Usar migraciones versionadas; no alterar producción manualmente.
13. Mantener `.env.example` y nunca incluir secretos reales.
14. Incluir manejo de errores, validación y logs adecuados.
15. Agregar pruebas para reglas críticas, especialmente aislamiento
    entre tenants, concurrencia e idempotencia.
16. Mantener documentación técnica actualizada.
17. Si hay varias alternativas, recomendar una, explicar brevemente el
    motivo y señalar costos o riesgos.
18. No agregar servicios pagos, Redis, microservicios o infraestructura
    innecesaria al MVP.
19. Antes de ejecutar acciones destructivas o comandos sobre el
    servidor, explicar el impacto y pedir confirmación.
20. Si falta un dato imprescindible, hacer una pregunta concreta en vez
    de inventarlo.

# 16. Primer pedido a la IA

A partir de este contexto:

**Comienza la Etapa 1.**

Primero presenta un plan de implementación corto y una propuesta
concreta de estructura del repositorio. Luego solicita únicamente los
datos imprescindibles del entorno local o servidor que todavía no estén
disponibles.

No implementes todavía toda la plataforma. Comienza por el esqueleto del
monorepo y la configuración reproducible. Después avanza por pasos
pequeños: Docker Compose, MySQL, Prisma, health checks y autenticación
base.

Al finalizar cada paso, informa: - Archivos creados o modificados. -
Comandos ejecutados. - Resultado esperado. - Pruebas realizadas. -
Problemas pendientes. - Próximo paso concreto.

El objetivo es construir un producto funcional, seguro y mantenible,
validando cada etapa con el usuario.
