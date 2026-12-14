# Arquitectura de producción a 0 COP/mes · AgroTech

| Campo | Valor |
|---|---|
| Estado | **Aprobada** por el director (D-2, 14-dic-2026) para el despliegue de la sustentación, con las limitaciones de los planes gratuitos aceptadas. Nada está creado ni desplegado todavía |
| Base | [INVESTIGACION_ALOJAMIENTO.md](INVESTIGACION_ALOJAMIENTO.md) (fuentes oficiales consultadas el 14-dic-2026) |
| Decisión del producto | [ADR-003](../decisiones/ADR-003-produccion-gratuita.md). Sustituye a [ADR-002 (AWS)](../decisiones/ADR-002-despliegue-aws.md) si se aprueba D-2 |
| Propiedad | Todas las cuentas y todos los recursos, a nombre del director (cuentas personales). Repositorio oficial: `ImSebass/AgroTech` |

## 1. Arquitectura principal

```mermaid
flowchart LR
  T["Teléfono Android<br/>APK firmado (EAS)"] -- "HTTPS / WSS" --> R["Render Free · Virginia<br/>API Node.js 22 + WebSocket /ws<br/>agrotech-api.onrender.com"]
  R -- "TLS" --> N["Neon Free · aws-us-east-1<br/>PostgreSQL 17 + PostGIS"]
  R -- "S3 (escritura)" --> O["Neon Object Storage<br/>bucket de fotos public_read"]
  T -- "HTTPS (lectura de fotos)" --> O
  R -- "FCM HTTP v1" --> F["Firebase (Spark)<br/>Cloud Messaging"]
  F --> T
  W["Wompi Sandbox"] -- "POST eventos firmados" --> R
  T -- "checkout en el navegador" --> W
  G["GitHub · ImSebass/AgroTech"] -- "push a main → despliegue" --> R
  G -- "Actions: CI, E2E y copia diaria" --> N
  E["EAS Build (Free)"] -- "APK firmado" --> T
```

| Pieza | Servicio | Por qué este y no otro | Riesgo principal y mitigación |
|---|---|---|---|
| API y WebSocket | **Render Free**, servicio web, región **Virginia**, despliegue automático desde `main` con un Blueprint `render.yaml` | El único gratuito permanente confirmado con WebSocket sin límite de duración, despliegue desde GitHub, CLI y API. No exige método de pago en las páginas leídas. 750 h al mes alcanzan para un servicio | **Arranque en frío de unos 60 s** tras 15 min sin tráfico. Para un piloto de una asociación es aceptable: la app ya muestra el estado de conexión y reintenta con su cola sin conexión. **No** se usa un servicio de «despertar» (§3) |
| Base de datos | **Neon Free**, proyecto `agrotech`, región `aws-us-east-1`, PostgreSQL 17 con PostGIS, cómputo fijo de 0,25 CU | PostGIS confirmado, sin tarjeta, sin cargos al superar el límite (suspende, no factura), restauración a un punto de hasta 6 h y CLI y API. Está en la misma zona que la API | **100 CU-h al mes** son unas 400 h activas. Se vigila el consumo (§3) |
| Fotos | **Neon Object Storage**, bucket `public_read`, en el mismo proyecto. Driver `FOTOS_DRIVER=s3` con `FOTOS_S3_ENDPOINT` y `FOTOS_URL_BASE` | La única opción confirmada como **gratuita, sin tarjeta y compatible con S3** (5 GB). El driver ya admite *endpoints* compatibles (AT-11-001) | El formato del *endpoint* y de la URL pública y la necesidad de `forcePathStyle` quedan **NO VERIFICADOS**: es la primera prueba del paquete de despliegue. La salida (5 GB al mes) es compartida con la base. Si falla, se pasa a la alternativa de §2 |
| Push | **Firebase Spark** (FCM), proyecto personal del director, app Android con el paquete de `app.json` | Gratuito y sin método de pago. La API envía por FCM HTTP v1 con `FCM_CREDENCIALES_JSON` | — |
| HTTPS | Certificado gestionado de Render en `*.onrender.com` | No requiere dominio. Sirve para `wss` y para las URL de Wompi | La URL depende del nombre del servicio. Se fija en `eas.json` antes de compilar |
| Pagos | **Wompi Sandbox** (llaves `pub_test_` y `prv_test_`) | Exigencia del director: nada real | Con la API dormida, el primer evento puede llegar durante el arranque. Wompi reintenta a los 30 min, 3 h y 24 h, y la API concilia consultando la transacción |
| APK | **EAS Build Free**, perfil `piloto` (APK de distribución interna) con firma gestionada por EAS | Compila y firma fuera del ordenador del director | Cola de baja prioridad (esperas de 90 min o más en horas pico) |
| CI/CD | **GitHub Actions** (CI y E2E existentes) y despliegue automático de Render desde `main` | Sin tocar la configuración de CI existente. El flujo `desplegar.yml` (AWS) queda inerte, porque solo se dispara a mano | Minutos de Actions: se miden en C4 antes de decidir la visibilidad del repositorio |
| Correo | **Resend** por su API HTTPS: `CORREO_DRIVER=resend`, `CORREO_API_KEY` y `CORREO_REMITENTE` (obligatorios en producción) | Render Free **bloquea la salida a los puertos SMTP 25, 465 y 587** (https://render.com/changelog/free-web-services-will-no-longer-allow-outbound-traffic-to-smtp-ports), así que el SMTP no sirve; la API HTTPS usa el 443. Plan gratuito: 100 correos al día y 3000 al mes (https://resend.com/docs/knowledge-base/account-quotas-and-limits) (D-6) | El remitente exige un **dominio verificado** (SPF y DKIM): dominio gratuito del GitHub Student Developer Pack a nombre del director, válido 1 año |

### Cambios de configuración que esta arquitectura necesita (ya hechos en AT-11-001)
- **Fotos:** `FOTOS_S3_ENDPOINT` y `FOTOS_S3_REGION`. Con *endpoint*, sin cifrado SSE (los compatibles cifran en reposo por su cuenta) y con `FOTOS_URL_BASE` obligatoria. Las claves de perfil se admiten (ERR-52).
- **FCM:** `FCM_CREDENCIALES_JSON`, el contenido de la cuenta de servicio en JSON o base64, porque Render no monta archivos secretos como rutas.
- **Proxy:** `TRUST_PROXY` (saltos de proxy de confianza, 1 por defecto) para `req.ip` y para el WebSocket. `KEEPALIVE_MS` (65 s por defecto), por encima del tiempo de inactividad habitual de los proxies.
- **HSTS:** activo en producción.
- **Correo:**
  - `CORREO_REMITENTE` es obligatoria en producción, porque el valor de serie es de un dominio ajeno;
  - driver `resend` por la API HTTPS (ERR-55).
- **Identificador de la app:** `com.imsebass.agrotech` (D-4).

## 2. Arquitectura de respaldo (también a 0 COP/mes)

Cada pieza tiene una alternativa independiente. Se cambia solo la que falle, con las mismas variables de entorno.

| Pieza | Respaldo | Cuándo se activa | Migración |
|---|---|---|---|
| API | **Koyeb Free** (Washington D. C., 512 MB; se apaga tras 1 h sin tráfico) | Render cambia sus condiciones, agota las horas o falla de forma persistente | Mismo `npm start`. Las variables se copian, y se cambia la URL en `eas.json` (hace falta un APK nuevo) |
| Base de datos | **Aiven for PostgreSQL Free** (PostGIS, 1 GB, 20 conexiones, sin tarjeta) | Neon suspende el cómputo por consumo antes de fin de mes o cambia el plan | `pg_dump` desde la copia diaria y `pg_restore` (§4). Se fija `DB_POOL_MAX` ≤ 10 por el límite de 20 conexiones |
| Fotos | **Segundo proyecto de Neon** (otra cuota de 5 GB y otra salida) o, si el director acepta registrar un método de pago (**D-5**), **Cloudflare R2** (10 GB, salida gratuita) | Se agota la salida, o el Object Storage de Neon no sirve para la lectura pública | Copia de los objetos con cualquier cliente S3, y cambio de `FOTOS_S3_ENDPOINT` y `FOTOS_URL_BASE` |
| Temporal (no permanente) | **Azure for Students** (100 USD, 12 meses, sin tarjeta) | Solo si las anteriores fallan a la vez. Tiene fecha de fin | Mismos pasos |

**Descartados** (detalle en la investigación):
- Heroku con créditos del Student Pack: exige tarjeta;
- Render Postgres: caduca a los 30 días;
- Fly.io, Railway, Northflank, Cloud Run y Oracle: tarjeta, facturación o recuperación de instancias.

## 3. Consumo y límites

- **Neon:** la API consulta la base cada minuto mientras está despierta (reintentos de push). Por eso la base solo se apaga cuando se apaga la API.
  - Presupuesto: 0,25 CU × horas despierta ≤ 100 CU-h, es decir, **≤ 400 h al mes**.
  - Un uso diurno del piloto (unas 12 h al día) cabe. Un uso de 24 h al día no cabe: el cómputo se suspendería hacia el día 16.
  - **Medidas:**
    - cómputo fijo de 0,25 CU;
    - revisión semanal del consumo en el panel durante el piloto;
    - umbral de reacción: si a mitad de mes se superan las 50 CU-h, se pasa a la base de respaldo o se reduce el reintento de push (cambio de código, en un paquete aparte).
- **Render:** sin *pings* periódicos. Mantener la API despierta las 24 h agotaría el cómputo de Neon y, con un *cron* de Actions en un repositorio privado, también los minutos de Actions.
- **Tareas horarias** (cancelación de pedidos vencidos a las 48 h, supresiones aplazadas y depuración): con la API dormida se retrasan, no se pierden. `server.js` las ejecuta 60 s después de cada arranque.
- **Salida de Neon (5 GB al mes):** fotos de 100–200 KB, del orden de 25.000 visualizaciones al mes. Cuánto reduce esa cifra la caché de imágenes de Android queda **NO VERIFICADO**: se mide en el piloto con el panel de Neon.

## 4. Copias de seguridad (B-14)

| Capa | Mecanismo | Frecuencia y retención | Restauración |
|---|---|---|---|
| Neon, restauración a un punto | Integrada en el plan Free | Ventana de 6 h (máx. 1 GB de cambios) | Desde el panel o la CLI, a una rama nueva |
| Neon, *snapshot* manual | Integrado (1 en Free) | Antes de cada migración | Desde el panel |
| **Copia lógica diaria** | Flujo de GitHub Actions `copia-bd.yml` (paquete de despliegue): `pg_dump -Fc` con la cadena de conexión directa (sin *pooling*), **cifrado con la clave pública `age` del director** y subido a un bucket **privado** de un **segundo proyecto de Neon** (`agrotech-copias`), separado del de producción | Diaria. Se conservan 14 copias diarias y 8 semanales | `pg_restore` en una rama o proyecto de prueba. **Prueba de restauración mensual** registrada en el RUNBOOK |

**Reglas:**
- Ningún volcado se publica como artefacto de Actions (los artefactos los puede descargar cualquiera con acceso de lectura al repositorio) ni se guarda en el repositorio.
- La clave privada `age` solo la tiene el director.
- El flujo usa secretos de Actions que crea el director con `gh secret set`. Claude nunca ve los valores.

## 5. Revisión de los documentos anteriores

| Documento | Estado tras esta arquitectura |
|---|---|
| `docs/decisiones/ADR-002-despliegue-aws.md` | **Sustituido** por ADR-003 al aprobarse D-2. Se conserva como alternativa de pago (unos 55 USD al mes) |
| `docs/despliegue/RUNBOOK.md` | **Sustituido** para la producción gratuita. Se conserva como el procedimiento de AWS. El RUNBOOK de Render y Neon lo escribe el paquete de despliegue a partir de [PLAN_DESPLIEGUE.md](PLAN_DESPLIEGUE.md) |
| `infra/agrotech.yaml` y `.github/workflows/desplegar.yml` | Sin cambios funcionales: AWS no se usa. El flujo solo se dispara a mano |
| `docs/despliegue/PREPARACION_DESPLIEGUE.md` | Al día con el estado de B-7, B-8, B-10, B-14 y O-5 a O-7 |

## 6. Lo que esta arquitectura no depende de
- Ni del ordenador del director, ni de Docker, ni de una base de datos local, ni de PowerShell.
- Ni de Expo Go ni de Metro: el APK lleva el código compilado y apunta a la URL de Render.
- Ni de túneles: Wompi llega a la URL pública de Render.
- Ni de Claude in Chrome: lo que no tiene CLI o API son pasos de cuenta del director ([PLAN_DESPLIEGUE.md](PLAN_DESPLIEGUE.md) §2).
