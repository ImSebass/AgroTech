# Preparación para el despliegue (Bloque P)

Lista de comprobación del backend y de la app móvil antes del primer despliegue real. La preparó AT-05-002; **nada de esto
está desplegado**. Cada punto indica en qué estado queda:

- **Implementado:** el código existe.
- **Probado:** tiene pruebas automáticas en local.
- **Desplegado:** está en un servidor real.
- **Habilitado:** se puede usar con usuarios reales.

Hoy ningún punto pasa de «probado».

## 1. Backend (Node.js + PostgreSQL/PostGIS)

| # | Comprobación | Estado | Cómo se verifica en el Bloque P |
|---|---|---|---|
| B-1 | `NODE_ENV=production` y `PORT` del alojamiento | Implementado | La API arranca y `GET /api/v1/salud` responde 200 |
| B-2 | `DATABASE_URL` con TLS hacia PostgreSQL 17 + PostGIS; usuario sin privilegios de superusuario | Implementado (config.) | `salud` informa la migración vigente; `SELECT postgis_version()` |
| B-3 | Migraciones 001–007 aplicadas con `npm run migrate` como paso explícito (`AUTO_MIGRAR=false`, R-03) | Probado | Registro del despliegue con la última migración |
| B-4 | `JWT_SECRETO` ≥ 32 caracteres, aleatorio, solo en el gestor de secretos del alojamiento | Probado (arranque) | La API no arranca con uno corto |
| B-5 | Correo: `CORREO_DRIVER=smtp` con `CORREO_SMTP_URL`, o `CORREO_DRIVER=resend` con `CORREO_API_KEY` (API HTTPS; obligatorio en Render Free, que bloquea el SMTP, ERR-55), y desde AT-11-001 `CORREO_REMITENTE` propio (SEG-07: sin ellos no arranca en producción) | Probado (`politicas.test.js`, `produccion.test.js`, `arranque-produccion.test.js`, `correo-resend.test.js`) | Recuperación de contraseña de punta a punta |
| B-6 | Wompi: llaves y secretos del **mismo ambiente**, `WOMPI_URL_RETORNO` en https (AT-05-002: sin ellos no arranca) | Probado (`politicas.test.js`) | Ver `docs/pagos/SANDBOX_WOMPI.md` |
| B-7 | Fotos: `FOTOS_DRIVER=s3` con AWS o con un compatible (`FOTOS_S3_ENDPOINT` y `FOTOS_URL_BASE` https obligatoria, sin SSE), lectura pública de `productos/` y `perfiles/` (ERR-52), o un disco persistente declarado con `FOTOS_DIR`. En producción, sin una de las dos opciones, no arranca | Probado (`fotos-s3`, `produccion.test.js`, AT-11-001) | Publicar un producto y ver la foto desde otro teléfono |
| B-8 | Push: `FCM_CREDENCIALES` (ruta) o `FCM_CREDENCIALES_JSON` (contenido JSON o base64, para alojamientos sin archivos secretos); nunca en el repositorio | Probado con FCM simulado (AT-11-001) | Aviso real en un APK piloto |
| B-9 | `CORS_ORIGINS` solo con los orígenes web reales (la app nativa no usa CORS) | Probado | Petición desde un origen no listado: bloqueada |
| B-10 | HTTPS terminado en el proxy del alojamiento; HSTS (`max-age` de 180 días) emitido por la API en producción | Probado (`produccion.test.js` y la prueba de humo `arranque-produccion`, AT-11-001) | `curl -I` muestra `strict-transport-security` |
| B-11 | WebSocket `/ws` a través del proxy (upgrade y tiempo de inactividad ≥ 60 s con el latido de la API) | Probado en local | Chat en tiempo real entre dos teléfonos |
| B-12 | Registros sin secretos ni datos personales; nivel de registro de producción | Implementado | Revisión de los registros tras la prueba de humo |
| B-13 | Tarea de cancelación de pedidos vencidos y conciliación de pagos (en el proceso de la API) | Probado | Un pedido pendiente de prueba se cancela a las 48 h |
| B-14 | Copias de seguridad diarias de la base y prueba de restauración | Procedimiento definido ([ARQUITECTURA_PRODUCCION.md](ARQUITECTURA_PRODUCCION.md) §4); se implementa en el paquete de despliegue | Restaurar en una rama o base de prueba |

### Observaciones de ADR-032 que se cierran aquí

| # | Observación | Qué hacer en el Bloque P |
|---|---|---|
| O-4 | SEG-03: ventana fija por IP; las IP compartidas de los operadores móviles (NAT) pueden agotar el límite | Medir con tráfico real de prueba; si hay varias instancias, almacén compartido (Redis) para los contadores. Ajustar con `LIMITE_*` sin tocar código |
| O-5 | DISC-04: `keepAliveTimeout` frente al `idle_timeout` del balanceador | **AT-11-001:** configurable con `KEEPALIVE_MS` (65 s por defecto; `headersTimeout` = +1 s). Queda comprobar en el alojamiento real que no hay `ECONNRESET` (paso 6 del plan) |
| O-6 | `trust proxy = 1` e `ipDe` del WebSocket suponen **un** proxy de confianza | **AT-11-001:** `TRUST_PROXY` (0–5 saltos) se aplica a Express y al WebSocket con la misma regla; hay pruebas de paridad y de `X-Forwarded-For` falsificado. Queda medir los saltos reales del alojamiento (paso 6) |
| O-7 | Falta la prueba de arranque real con `NODE_ENV=production` | **Hecho en AT-11-001:** 11 casos de fallo que nombran la variable sin mostrar su valor y una prueba de humo de `src/server.js` en producción (`salud` 200 con HSTS y cierre limpio) |
| O-9 | NAV-1255: Chromium 1255 en `ejecutar.mjs` y la CI en GitHub | Ejecutar las E2E en la CI de GitHub con el navegador fijado y guardar el registro |

## 2. Alojamiento: requisitos (sin contratar nada)

La elección del proveedor necesita autorización del director (gasto y servicio externo). Requisitos técnicos mínimos:

- Node.js 22 LTS o superior, proceso persistente (no funciones efímeras: hay WebSocket y tareas programadas);
- PostgreSQL 17 con la extensión **PostGIS** (descarta los servicios sin extensiones) y copias automáticas;
- HTTPS con certificado gestionado y soporte de WebSocket;
- una URL pública estable para el webhook de Wompi (`POST /api/v1/pagos/wompi/eventos`) y para `GET /api/v1/pagos/retorno`;
- almacenamiento persistente para las fotos, o un bucket S3 compatible;
- gestor de secretos o variables cifradas.

**AT-11-001:** precios, límites gratuitos y beneficios de GitHub Education consultados en fuentes oficiales el
14-dic-2026: [INVESTIGACION_ALOJAMIENTO.md](INVESTIGACION_ALOJAMIENTO.md). Propuesta en
[ARQUITECTURA_PRODUCCION.md](ARQUITECTURA_PRODUCCION.md) y pasos en [PLAN_DESPLIEGUE.md](PLAN_DESPLIEGUE.md).

## 3. App móvil (Expo SDK 58 · EAS)

| # | Comprobación | Estado | Nota |
|---|---|---|---|
| M-1 | Perfiles de `eas.json`: `desarrollo` (cliente de desarrollo, APK interno, API «auto»), `piloto` (APK interno, `autoIncrement`, entorno EAS `preview`) y `produccion` (AAB, entorno `production`). Desde AT-11-001 las URL son **marcadores** `https://api-piloto.reemplazar.invalid` y `https://api.reemplazar.invalid` (dominio reservado, RFC 2606); antes apuntaban a `agrotech.co`, un dominio que AgroTech no controla | Probado (`configuracionCompilacion.test.js`) | Sustituir el marcador por la URL de Render antes de compilar ([PROCEDIMIENTO_APK.md](PROCEDIMIENTO_APK.md)); cambiar la URL del perfil, nunca el código |
| M-2 | Ningún secreto en `EXPO_PUBLIC_*` (todo lo que empieza así queda dentro del APK) | Probado | Solo `EXPO_PUBLIC_API_URL` |
| M-3 | Identificador `com.imsebass.agrotech` (D-4 del director, AT-11-001; antes `co.edu.unipamplona.agrotech`, sin ningún APK publicado), versión `1.1.1` y `appVersionSource: remote` (EAS incrementa el código de versión) | Implementado | — |
| M-4 | SEG-05: SQLCipher (`useSQLCipher`) con la clave en el almacén seguro; sin SQLCipher la app no guarda datos (fallo cerrado) | Probado con simulador | **No verificado en un teléfono**: comprobar en el primer APK piloto que `PRAGMA cipher_version` responde y que el archivo `agrotech-local.db` no es legible sin la clave |
| M-5 | O-1: avisos push sin datos personales y filtrados por cuenta | Probado (API y app) | Comprobar en el APK: cerrar sesión en modo avión, enviar un pedido a esa cuenta y verificar que no aparece ningún aviso con nombres |
| M-6 | `google-services.json` como variable de archivo `GOOGLE_SERVICES_JSON` de EAS (nunca en el repositorio) | Implementado (`app.config.js`) | — |
| M-7 | Enlaces profundos con el esquema `agrotech` (incluido `agrotech://consumidor/pago`); lista de rutas permitidas para los enlaces externos (`src/app/+native-intent.js`) | Probado (unitario) | La reescritura en un teléfono real queda NO VERIFICADA hasta el APK. Los enlaces https universales quedan para cuando exista el dominio |
| M-8 | Splash con el plugin `expo-splash-screen` y el recurso `assets/splash-icon.png` | **Pendiente de D3** | La documentación del SDK actual exige el plugin; su instalación es un diálogo del director |
| M-9 | Cliente de desarrollo (`developmentClient`) | **Pendiente** | Necesita instalar `expo-dev-client` (autorización aparte) antes de compilar el perfil `desarrollo` |
| M-10 | Permisos declarados: cámara, fotos y ubicación «mientras se usa» con textos en español | Implementado | Revisar la ficha de permisos del APK |

### Lo que falta para generar el APK piloto

1. Cuenta de Expo/EAS del proyecto y sesión iniciada por el director (`eas login`): servicio externo.
2. Proyecto de Firebase con la app Android y `google-services.json` cargado en EAS como archivo secreto.
3. D3 (`expo-splash-screen`) y, para el perfil `desarrollo`, `expo-dev-client`.
4. La URL real de la API de piloto en `eas.json`.
5. Autorización del director para `eas build --profile piloto --platform android`. La distribución es interna; no se
   publica en tiendas.

## 4. Riesgos que solo se cierran con un APK real

- Cifrado SQLCipher efectivo en el dispositivo (M-4).
- Comportamiento de los avisos push con la app cerrada y la sesión cerrada sin señal (M-5).
- Retorno desde el checkout de Wompi a `agrotech://consumidor/pago` en el navegador del sistema.
- Tiempo de arranque con la base cifrada en teléfonos de gama baja.
