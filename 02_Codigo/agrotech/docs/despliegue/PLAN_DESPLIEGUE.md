# Plan de despliegue · AgroTech (producción a 0 COP/mes)

| Campo | Valor |
|---|---|
| Estado | Plan listo para autorizar. **Nada creado ni desplegado** (AT-11-001). Objetivo del director: un despliegue funcional, seguro y gratuito para la sustentación |
| Arquitectura | [ARQUITECTURA_PRODUCCION.md](ARQUITECTURA_PRODUCCION.md) (**aprobada**, D-2) |
| APK | [PROCEDIMIENTO_APK.md](PROCEDIMIENTO_APK.md) |
| Propiedad | Todas las cuentas son **personales del director**: es el propietario de cada recurso y de cada credencial. Claude opera con las CLI y API oficiales, sin ver los valores secretos |

## 1. Decisiones del director (antes del despliegue)

| # | Decisión | Recomendación | Efecto si no se decide |
|---|---|---|---|
| D-1 | PR de Dependabot | **Decidida (14-dic):** agrupar y limitar; prioridad a la seguridad que afecte al producto; sin mayores de Expo ni de React Native antes de la sustentación; sin fusiones automáticas. Pendiente en el paquete de despliegue: cerrar #15 y #16 (SDK 59) | — |
| **D-2** | Arquitectura (ADR-003) | **Aprobada (14-dic)** | — |
| D-3 | Licencia del producto (`package.json` dice `UNLICENSED`) | Mantener `UNLICENSED` (todos los derechos reservados) mientras el repositorio sea privado | Ninguno |
| D-4 | Identificador de la app | **Decidida (14-dic):** `com.imsebass.agrotech`, ya aplicado en `app.json` (nombre visible: AgroTech) | — |
| D-5 | Fotos de respaldo en Cloudflare R2, que exige el checkout de la suscripción y, previsiblemente, un método de pago | **No**: el respaldo es un segundo proyecto de Neon | Respaldo sin R2 |
| D-6 | Correo | **Decidida (14-dic):** Resend por API HTTPS (driver `resend`), porque Render Free bloquea el SMTP. Necesita un dominio verificado: dominio gratuito del Student Pack a nombre del director (alta en T-1) | Sin dominio verificado, no hay correos de recuperación |
| D-7 | Visibilidad de `ImSebass/AgroTech` (privado o público). Público: Actions gratuito sin límite; privado: 12 USD/mes de uso incluido, o 18 USD con GitHub Pro | Privado mientras haya datos del piloto en la documentación; se decide tras medir los minutos en C4 | Sigue privado |
| D-8 | Plazo de destrucción de la tabla código-persona del piloto: propuesto «al publicar el informe y como máximo 3 meses» (consentimiento) | Aceptar o fijar otro antes del piloto | Se usa el propuesto |

## 2. Intervenciones del director, agrupadas

Tres sesiones en total. Cada una se hace en el navegador propio del director; en la sesión T-2 Claude prepara los comandos.

### Sesión T-1 · Altas de cuentas (unos 45 min, una sola vez)

| Cuenta | Qué hace el director | Qué queda para Claude |
|---|---|---|
| Render | Alta con su cuenta de GitHub. Instalar la **GitHub App de Render** solo en `ImSebass/AgroTech` («Only select repositories»). Emitir una **API key** | Desplegar con el Blueprint y la CLI o API |
| Neon | Alta (sin tarjeta). Emitir una **API key** | Crear los proyectos `agrotech` y `agrotech-copias`, la base y los buckets con la CLI `neon` |
| Firebase | Proyecto personal (Spark). App Android con el paquete de D-4. Descargar `google-services.json` y la **cuenta de servicio** (JSON) para FCM | — |
| Expo | Alta. `eas login` en su terminal | `eas init`, la configuración y la compilación |
| Wompi | Comprobar el acceso al **Sandbox** y anotar sus llaves `pub_test_` y `prv_test_` y los secretos de integridad y de eventos (**nunca** en un chat ni en un archivo del repositorio) | — |
| Dominio (D-6) | Reclamar un dominio gratuito del GitHub Student Developer Pack (Namecheap `.me` o Name.com, 1 año) a su nombre | Registros DNS de Resend (SPF y DKIM), si el registrador tiene API; si no, se los indica al director |
| Resend (D-6) | Alta, verificación del dominio y una **API key** con permiso solo de envío | — |
| Copias | Generar un par de claves `age` (`age-keygen`): la pública se entrega a Claude y la privada se guarda en el gestor de contraseñas | El flujo de copias |

### Sesión T-2 · Credenciales en su sitio (unos 20 min)

| Dónde | Qué introduce el director |
|---|---|
| Render (panel, al crear el Blueprint) | Los valores secretos `sync: false` de la tabla §4 |
| EAS (panel) | `GOOGLE_SERVICES_JSON` (archivo, secret) en `preview` y `production` |
| GitHub (`gh secret set`, en su terminal) | `NEON_URL_COPIAS`, `COPIAS_S3_*`, `AGE_CLAVE_PUBLICA` y `RENDER_DEPLOY_HOOK_URL` (si se usa). El valor se teclea o se lee de un archivo local; no pasa por Claude |
| Wompi (panel de comercios, Sandbox) | URL de eventos `https://<servicio>.onrender.com/api/v1/pagos/wompi/eventos` |

### Sesión T-3 · Prueba en el teléfono (unos 60 min)
Instalar el APK y recorrer la lista T-1 a T-11 de [PROCEDIMIENTO_APK.md](PROCEDIMIENTO_APK.md) §5, junto con Claude.

**Herramientas locales:**
- Claude no instala CLI sin autorización: `eas-cli`, la CLI `neon` y la de Render se instalan en una **tanda de diálogos** (modo manual) al empezar el paquete.
- La alternativa es que el director ejecute los comandos que Claude le prepara.
- `npx` está vedado por el guardián.

## 3. Secuencia de implementación (paquete de despliegue)

```mermaid
flowchart TD
  A[D-2, D-4 y D-6 decididas] --> B[T-1: altas de cuentas]
  B --> C[Neon: proyecto agrotech, PostGIS, bucket y credenciales S3]
  C --> D[Migraciones 001–007 desde Actions o la CLI]
  B --> E[Firebase: cuenta de servicio y google-services.json]
  C --> F[render.yaml en el repositorio · PR · fusión]
  F --> G[T-2: secretos en Render y EAS]
  D --> G
  E --> G
  G --> H[Despliegue en Render y prueba de humo]
  H --> I[Fijar URL en eas.json · PR · eas build piloto]
  H --> J[URL de eventos de Wompi Sandbox]
  H --> K[Flujo de copias diarias y primera restauración]
  I --> L[T-3: lista de comprobación en el teléfono]
  J --> L
  L --> M[Informe, evidencias y cierre]
```

| # | Paso | Depende de | Quién | Verificación |
|---|---|---|---|---|
| 1 | Prueba de humo del Object Storage de Neon: subir y leer públicamente una foto con el driver S3 (`FOTOS_S3_ENDPOINT`, `forcePathStyle` si hace falta) | T-1 (Neon) | Claude (CLI `neon`) | URL pública https que devuelve la imagen. **Si falla, se pasa a la alternativa de fotos (§2 de la arquitectura) antes de seguir** |
| 2 | Proyecto `agrotech` en `aws-us-east-1`, PostgreSQL 17, cómputo 0,25 CU; `CREATE EXTENSION postgis` | T-1 | Claude | `SELECT postgis_version()` |
| 3 | Migraciones 001–007 con `npm run migrate` y `DATABASE_URL` directa (sin *pooling*) | 2 | Claude (desde un flujo manual de Actions con un secreto, o desde la CLI en modo manual) | `salud` informa la migración 007 |
| 4 | `render.yaml` en el repositorio (los campos `rootDir` y `generateValue` se comprueban contra la especificación del Blueprint antes de escribirlo: en esta tanda la página solo se leyó en parte): servicio web `free` en `virginia`, `buildCommand` `npm ci --omit=dev`, `startCommand` `npm start`, `healthCheckPath` `/api/v1/salud`, `autoDeployTrigger: checksPass`, `rootDir` `02_Codigo/agrotech/api` y variables de §4 (secretos con `sync: false`) | D-2 | Claude (PR) | CI en verde; el Blueprint valida |
| 5 | Introducir los secretos | 4 y T-2 | Director | — |
| 6 | Primer despliegue y prueba de humo | 5 | Claude (CLI o API de Render) | `GET /api/v1/salud` 200 con `strict-transport-security`, sin `x-powered-by`; `wss` conecta; `X-Forwarded-For` falsificado no cambia la IP limitada (**O-6**: se ajusta `TRUST_PROXY` a los saltos reales); sin `ECONNRESET` (**O-5**); latencia medida desde Colombia |
| 7 | URL real en `eas.json`; compilar el APK `piloto` | 6 y T-1 (Expo y Firebase) | Claude (PR y `eas build`) | APK descargable |
| 8 | URL de eventos de Wompi Sandbox; pago de prueba de punta a punta | 6 | Director (panel) y Claude (verificación) | Evento firmado aceptado y pedido pagado |
| 9 | Flujo `copia-bd.yml` (diario, cifrado con `age`, bucket privado de `agrotech-copias`) y **primera restauración** en una rama de prueba | 3 y T-2 | Claude (PR) y director (secretos) | Restauración con el recuento de tablas correcto (**B-14**) |
| 10 | Lista T-1 a T-11 en el teléfono | 7 y 8 | Director y Claude | Informe con evidencias |
| 11 | Alertas de consumo (Neon y Render) y revisión del presupuesto de CU-h | 6 | Director (panel) | Captura del panel sin datos personales |

## 4. Variables de entorno de la API en Render (solo nombres)

`api/.env.example` está protegido en este paquete; esta tabla lo complementa con las variables nuevas de AT-11-001.

| Variable | Valor o fuente | Secreta |
|---|---|---|
| `NODE_ENV` | `production` | No |
| `PORT` | La pone Render | No |
| `HOST` | Vacía (escucha en todas las interfaces) | No |
| `TRUST_PROXY` | `1` inicial; se ajusta en el paso 6 (O-6) | No |
| `KEEPALIVE_MS` | `65000` (se revisa en el paso 6, O-5) | No |
| `DATABASE_URL` | Cadena de Neon con `sslmode=require` (con *pooling*) | **Sí** |
| `DB_POOL_MAX` | `5` | No |
| `AUTO_MIGRAR` | `false` (las migraciones son un paso explícito) | No |
| `CORS_ORIGINS` | Vacía (la app nativa no usa CORS) | No |
| `JWT_SECRETO` | Aleatorio, ≥ 32 caracteres (generado por Render si el Blueprint lo admite; si no, lo introduce el director) | **Sí** |
| `JWT_EXPIRA_EN`, `BCRYPT_COSTO`, `AVISO_PRIVACIDAD_VERSION` | Valores de serie | No |
| `FOTOS_DRIVER` | `s3` | No |
| `FOTOS_S3_BUCKET`, `FOTOS_S3_ENDPOINT`, `FOTOS_S3_REGION`, `FOTOS_URL_BASE` | Del paso 1 | No |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Credenciales S3 de Neon (`neon credentials create`) | **Sí** |
| `WOMPI_AMBIENTE` | `test` | No |
| `WOMPI_LLAVE_PUBLICA` | `pub_test_…` | No |
| `WOMPI_LLAVE_PRIVADA`, `WOMPI_SECRETO_INTEGRIDAD`, `WOMPI_SECRETO_EVENTOS` | Panel del Sandbox | **Sí** |
| `WOMPI_URL_RETORNO` | `https://<servicio>.onrender.com/api/v1/pagos/retorno` | No |
| `CORREO_DRIVER` | `resend` (Render Free bloquea el SMTP) | No |
| `CORREO_API_KEY` | API key de Resend, solo de envío (D-6) | **Sí** |
| `CORREO_REMITENTE` | Dirección del dominio verificado en Resend (obligatoria en producción desde AT-11-001) | No |
| `FCM_CREDENCIALES_JSON` | Cuenta de servicio de Firebase (JSON o base64) | **Sí** |
| `HORAS_CANCELACION`, `LIMITES_ACTIVOS`, `LIMITE_*` | Valores de serie (`LIMITES_ACTIVOS=false` no arranca en producción) | No |

**App (EAS):** `EXPO_PUBLIC_API_URL` (en `eas.json`) y `GOOGLE_SERVICES_JSON` (archivo, secret).

**Actions (copias):** `NEON_URL_COPIAS`, `COPIAS_S3_ENDPOINT`, `COPIAS_S3_BUCKET`, `COPIAS_S3_CLAVE`, `COPIAS_S3_SECRETO` y `AGE_CLAVE_PUBLICA`.

## 5. Siguiente paquete (borrador para autorizar)

El ID lo asigna el ROADMAP (Bloque P, actividades 12–15). **Despliegue del backend de pruebas con HTTPS, fotos, push, Sandbox de Wompi y APK**.

| Elemento | Contenido |
|---|---|
| **Objetivos** | Pasos 1 a 11 de §3, con sus verificaciones como criterios de aceptación. Además, por indicación del director (14-dic):<br/>• **Entorno de demostración** para la sustentación: el despliegue es un entorno *demo*, con datos ficticios sembrados (productores, consumidores, administrador, catálogo con las fotos de referencia, pedidos, chat y pagos Sandbox). Los proyectos de Neon y el servicio de Render llevan el sufijo `-demo`. Un futuro entorno con usuarios reales será **otro** proyecto y otro servicio, sin datos sembrados.<br/>• Las cuentas ficticias usan un dominio reservado (`.test`) o el dominio propio verificado, nunca `@demo.agrotech.co` (O-AT11-1).<br/>• **Comprobación antes de la sustentación:** procedimiento breve (`docs/despliegue/COMPROBACION_SUSTENTACION.md`): despertar la API unos 2 minutos antes, `salud` 200, el WebSocket conecta, consumo de CU-h y de Resend del mes, foto de prueba, pago Sandbox y aviso push |
| **Archivos autorizados** | Producto y repositorio (en el clon de `ImSebass/AgroTech`): <br/>• `render.yaml` en la raíz del repositorio;<br/>• `.github/workflows/copia-bd.yml` y, si se elige, `migrar.yml`;<br/>• `02_Codigo/agrotech/app/eas.json`;<br/>• `02_Codigo/agrotech/app/app.json` (`extra.eas.projectId` y D-4);<br/>• `02_Codigo/agrotech/docs/despliegue/**`;<br/>• si el paso 1 lo exige, `api/src/almacenamiento/**` y sus pruebas. |
| **Operaciones con diálogo** | Instalar `eas-cli` y la CLI `neon` (y la de Render, si se usa); `gh` de lectura, `pr create` y `secret list`; `git` de rama, commit y push en el clon |
| **Reservado al director** | Sesiones T-1, T-2 y T-3; fusiones; decisiones D-2, D-4 y D-6 |
| **Prohibido** | Planes de pago; métodos de pago; credenciales reales de Wompi; publicar en tiendas; volcados en artefactos o en el repositorio; *pings* periódicos para mantener despierta la API |
| **Riesgos** | Arranque en frío; consumo de CU-h; compatibilidad del Object Storage (paso 1); cola de EAS |

## 6. Observaciones registradas en AT-11-001
- **O-AT11-1:** las cuentas de demostración de `sembrar.js` usan `@demo.agrotech.co`, un dominio que AgroTech no controla.
  - No se siembra nunca una base con usuarios reales (`docs/piloto/README.md`).
  - Para el entorno de demostración de la sustentación, el paquete de despliegue cambia antes el dominio a uno reservado (`.test`) o propio.
- **O-AT11-2:** la tarea de reintentos de push consulta la base cada minuto, y eso fija el consumo de Neon al tiempo que la API está despierta.
  - Si el presupuesto de CU-h se queda corto, se hace configurable el intervalo, en un paquete aparte con pruebas.
