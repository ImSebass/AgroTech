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
| B-5 | Correo: `CORREO_DRIVER=smtp` y `CORREO_SMTP_URL` (SEG-07: sin ellos no arranca en producción) | Probado | Recuperación de contraseña de punta a punta |
| B-6 | Wompi: llaves y secretos del **mismo ambiente**, `WOMPI_URL_RETORNO` en https (AT-05-002: sin ellos no arranca) | Probado (`politicas.test.js`) | Ver `docs/pagos/SANDBOX_WOMPI.md` |
| B-7 | Fotos: `FOTOS_DRIVER=s3` (bucket privado de escritura, lectura pública solo de `productos/`) o disco persistente | Probado (`fotos-s3`) | Publicar un producto y ver la foto desde otro teléfono |
| B-8 | Push: `FCM_CREDENCIALES` como secreto de archivo; nunca en el repositorio | Probado con FCM simulado | Aviso real en un APK piloto |
| B-9 | `CORS_ORIGINS` solo con los orígenes web reales (la app nativa no usa CORS) | Probado | Petición desde un origen no listado: bloqueada |
| B-10 | HTTPS terminado en el proxy del alojamiento; HSTS | Pendiente | `curl -I` muestra `strict-transport-security` |
| B-11 | WebSocket `/ws` a través del proxy (upgrade y tiempo de inactividad ≥ 60 s con el latido de la API) | Probado en local | Chat en tiempo real entre dos teléfonos |
| B-12 | Registros sin secretos ni datos personales; nivel de registro de producción | Implementado | Revisión de los registros tras la prueba de humo |
| B-13 | Tarea de cancelación de pedidos vencidos y conciliación de pagos (en el proceso de la API) | Probado | Un pedido pendiente de prueba se cancela a las 48 h |
| B-14 | Copias de seguridad diarias de la base y prueba de restauración | Pendiente | Restaurar en una base de prueba |

### Observaciones de ADR-032 que se cierran aquí

| # | Observación | Qué hacer en el Bloque P |
|---|---|---|
| O-4 | SEG-03: ventana fija por IP; las IP compartidas de los operadores móviles (NAT) pueden agotar el límite | Medir con tráfico real de prueba; si hay varias instancias, almacén compartido (Redis) para los contadores. Ajustar con `LIMITE_*` sin tocar código |
| O-5 | DISC-04: `keepAliveTimeout` frente al `idle_timeout` del balanceador | Fijar `keepAliveTimeout` por encima del tiempo de inactividad del proxy real y comprobar que no hay `ECONNRESET` |
| O-6 | `trust proxy = 1` e `ipDe` del WebSocket suponen **un** proxy de confianza | Fijar `trust proxy` a la topología real del alojamiento (número de saltos o subredes) y probar con `X-Forwarded-For` falsificado |
| O-7 | Falta la prueba de arranque real con `NODE_ENV=production` | Prueba de humo: arranque sin correo y sin Wompi → falla con un mensaje claro; con todo → `salud` 200 |
| O-9 | NAV-1255: Chromium 1255 en `ejecutar.mjs` y la CI en GitHub | Ejecutar las E2E en la CI de GitHub con el navegador fijado y guardar el registro |

## 2. Alojamiento: requisitos (sin contratar nada)

La elección del proveedor necesita autorización del director (gasto y servicio externo). Requisitos técnicos mínimos:

- Node.js 22 LTS o superior, proceso persistente (no funciones efímeras: hay WebSocket y tareas programadas);
- PostgreSQL 17 con la extensión **PostGIS** (descarta los servicios sin extensiones) y copias automáticas;
- HTTPS con certificado gestionado y soporte de WebSocket;
- una URL pública estable para el webhook de Wompi (`POST /api/v1/pagos/wompi/eventos`) y para `GET /api/v1/pagos/retorno`;
- almacenamiento persistente para las fotos, o un bucket S3 compatible;
- gestor de secretos o variables cifradas.

**No verificado:** precios, límites gratuitos y beneficios actuales de GitHub Education por proveedor. Se consultan al
preparar la orden del Bloque P (actividad 12, ADR-008).

## 3. App móvil (Expo SDK 58 · EAS)

| # | Comprobación | Estado | Nota |
|---|---|---|---|
| M-1 | Perfiles de `eas.json`: `desarrollo` (cliente de desarrollo, APK interno, API «auto»), `piloto` (APK interno, `https://api-piloto.agrotech.co`) y `produccion` (AAB, `https://api.agrotech.co`) | Probado (`configuracionCompilacion.test.js`) | Los dominios son provisionales hasta contratar el alojamiento: cambiar la URL del perfil, nunca el código |
| M-2 | Ningún secreto en `EXPO_PUBLIC_*` (todo lo que empieza así queda dentro del APK) | Probado | Solo `EXPO_PUBLIC_API_URL` |
| M-3 | Identificador `co.edu.unipamplona.agrotech`, versión `1.1.1` y `appVersionSource: remote` (EAS incrementa el código de versión) | Implementado | — |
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
