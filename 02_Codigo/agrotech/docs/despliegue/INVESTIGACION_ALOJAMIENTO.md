# Investigación de alojamiento gratuito · AgroTech

| Campo | Valor |
|---|---|
| Fecha de consulta | 14 de diciembre de 2026 (todas las fuentes) |
| Método | Solo documentación oficial de cada proveedor, leída página por página; las URL están en el anexo A |
| Objetivo | Producción a **0 COP/mes**, sin depender del ordenador del director, de Docker, de bases de datos locales, de PowerShell, de Expo Go, de Metro ni de túneles |
| Restricciones del director | Sin planes de pago, sin recursos facturables y sin dar métodos de pago. Todas las cuentas a su nombre. Sin credenciales reales de Wompi (solo Sandbox) |
| Resultado | Arquitectura principal y de respaldo en [ARQUITECTURA_PRODUCCION.md](ARQUITECTURA_PRODUCCION.md) |

Lo que no se pudo confirmar en una página oficial está marcado **NO VERIFICADO**. Ningún crédito temporal se presenta como
alojamiento gratuito permanente: las tres categorías van separadas (§2, §3 y §4).

## 1. Qué necesita AgroTech (del código)

| Servicio | Requisito técnico | Origen en el código |
|---|---|---|
| API | Proceso Node.js 22 persistente: REST y WebSocket `/ws` en el mismo proceso, tareas cada minuto (reintentos de push) y cada hora (cancelaciones, supresiones, depuración) | `api/src/server.js`, `tiempo-real/servidorWs.js` |
| Base de datos | PostgreSQL 17 con **PostGIS** (búsqueda por cercanía); migraciones 001–007; TLS | `db/migrations/`, `api/src/db/pool.js` |
| Fotos | Almacenamiento persistente: el disco del servidor no sirve si es efímero. Driver S3 con `FOTOS_S3_ENDPOINT` (R2, Neon u otro compatible) y `FOTOS_URL_BASE` público | `api/src/almacenamiento/fotos-s3.js` |
| Push | FCM HTTP v1 con una cuenta de servicio. La app registra el **token nativo de FCM** (`getDevicePushTokenAsync`), así que no hace falta el servicio Expo Push | `notificaciones/fcm.js`, `app/src/notificaciones/push.js` |
| HTTPS | Certificado gestionado. HSTS lo emite la API en producción | `api/src/app.js` |
| Wompi Sandbox | URL pública para `POST /api/v1/pagos/wompi/eventos` y `GET /api/v1/pagos/retorno` | `docs/pagos/` |
| APK | Compilación Android firmada fuera del ordenador del director | `app/eas.json` |
| Correo | SMTP para la recuperación de contraseña (la API no arranca en producción sin él) | `api/src/config/politicas.js` |

**Consumo de horas que impone el código.** La tarea de reintentos de push consulta la base de datos **cada minuto** mientras la API está despierta. Por eso, en un proveedor que apaga la base por inactividad (Neon, 5 min), la base estará activa todo el tiempo que la API esté despierta. Las horas de cómputo de la base hay que presupuestarlas igual que las de la API (§5).

## 2. Gratuito permanente (sin fecha de caducidad)

### 2.1 API Node.js con WebSocket

| Proveedor y plan | Capacidad | Inactividad y arranque en frío | WebSocket | Persistencia | Región más cercana a Colombia | Tarjeta | Uso en producción | GitHub | CLI y API |
|---|---|---|---|---|---|---|---|---|---|
| **Render Free** (servicio web) | 0,1 CPU y 512 MB; **750 h al mes por espacio de trabajo** (un servicio encendido todo el mes gasta 744 h). Al agotarlas, se suspende hasta el mes siguiente | Se suspende tras **15 min sin tráfico entrante** (los mensajes WS cuentan) y reanuda en **unos 60 s**. Puede reiniciarse en cualquier momento | Sí, sin duración máxima de conexión. Se cortan al redesplegar | Disco **efímero**; sin discos persistentes en Free | Virginia, Ohio, Oregón, Fráncfort y Singapur. **Sin región en Sudamérica** | **NO VERIFICADO** (las páginas leídas no lo exigen; sin método de pago, un exceso de ancho de banda suspende los servicios gratuitos, no factura) | La documentación dice que no se use para producción | Sí: despliegue desde el repositorio (GitHub App), Blueprint `render.yaml`, *deploy hooks* | Render CLI (`deploys create`, `logs`, `restart`) y API REST |
| **Koyeb Free** | 1 instancia por organización: 0,1 vCPU, 512 MB y 2 GB de SSD | Se apaga a cero tras **1 h sin tráfico**. Tiempo de arranque **NO VERIFICADO** | NO VERIFICADO en el plan gratuito (la tabla de precios no lo aclara) | Sin volúmenes | Solo Fráncfort o Washington D. C. | NO VERIFICADO | La documentación dice que no se use en producción | Sí (despliegue desde GitHub) | CLI `koyeb`, API, Terraform y Pulumi |

**Descartados como gratuitos permanentes:**
- **Fly.io:** el plan Free actual (desde el 23-nov-2026) da 1 USD de prueba; con tarjeta pasa a pago por uso automático. Riesgo de facturación.
- **Railway:** prueba única de 5 USD durante 30 días y después un crédito mensual mínimo; sin dominio propio en Free.
- **Northflank Sandbox:** exige tarjeta, y su documentación lo excluye de producción.
- **Google Cloud Run:** el nivel gratuito exige una cuenta de facturación.
- **Oracle Always Free:** tarjeta no verificada; recupera las instancias inactivas; riesgo alto de pérdida.

Las URL de las notas preliminares están en el anexo A.

### 2.2 PostgreSQL con PostGIS

| Proveedor y plan | Capacidad | Inactividad | Al superar el límite | Copias | PostGIS | Región | Tarjeta | CLI y API |
|---|---|---|---|---|---|---|---|---|
| **Neon Free** | **100 CU-h al mes por proyecto**, 1 GB por proyecto (20 GB por cuenta), hasta 100 proyectos, autoescalado hasta 2 CU, 5 GB de salida al mes por proyecto | Se apaga tras **5 min** sin actividad, sin poder desactivarlo; reanuda en milisegundos | **Sin cargos:** el cómputo se suspende hasta el mes siguiente (las conexiones fallan con SQLSTATE 53000). Al superar el almacenamiento fallan las escrituras, pero las lecturas y `pg_dump` siguen. No se borran datos | Restauración a un punto en el tiempo de **hasta 6 h** (máx. 1 GB de cambios), **1** *snapshot* manual y `pg_dump` en todos los planes | Sí (`CREATE EXTENSION postgis`). La versión para PG 17 queda **NO VERIFICADA** en esta tanda (las notas previas daban 3.5.7) | `aws-us-east-1` (Virginia), `aws-sa-east-1` (São Paulo) y otras. Se fija al crear el proyecto | **No exige tarjeta** | CLI `neon` (alias `neonctl`, paquete npm `neon`) y API REST |
| **Aiven for PostgreSQL Free** | 1 CPU, 1 GB de RAM, 1 GB de disco, **20 conexiones**, sin *pooling* | Puede apagarse tras un periodo sin actividad, con aviso previo; se vuelve a encender | No aplica (plan fijo) | «Copias para recuperación ante desastres» (retención **NO VERIFICADA**) | **Sí** (indicado en la página del plan gratuito) | «Regiones seleccionadas» (lista **NO VERIFICADA**) | **No exige tarjeta** | Aiven CLI y API |
| **Supabase Free** | 500 MB de base de datos, 2 proyectos activos | **Pausa tras 1 semana** de inactividad | — | **Sin copias automáticas** en Free (hay que exportar con `supabase db dump`) | No confirmado en las páginas leídas (**NO VERIFICADO**) | — | NO VERIFICADO | CLI `supabase` |

**Descartados:**
- **Render Postgres Free:** caduca a los **30 días**; después de 14 días de gracia se borra con todos sus datos, y no tiene copias.
- **Koyeb Postgres:** 5 h de cómputo al mes, insuficiente.

### 2.3 Fotografías (almacenamiento de objetos)

| Proveedor | Cuota gratuita | Compatible con S3 | Lectura pública | Tarjeta | Observaciones |
|---|---|---|---|---|---|
| **Neon Object Storage** | **5 GB por proyecto** en Free | Sí: un subconjunto de la API S3 contra el *endpoint* de la rama; credenciales con `neon credentials create` | Sí: *buckets* `public_read` y URL prefirmadas | **No** (el plan Free no la exige) | Una sola región, sin CDN. La salida comparte los **5 GB/mes** del proyecto con la base. Puede responder `503 SlowDown` con carga alta. Formato exacto del *endpoint* y de la URL pública **NO VERIFICADO** (páginas `storage/authentication` y `storage/buckets` sin leer) |
| **Cloudflare R2** | 10 GB-mes, 1 M de operaciones de clase A y 10 M de clase B al mes; **salida gratuita** | Sí | Sí: `r2.dev` (con límite de tasa, solo para desarrollo) o dominio propio en Cloudflare | Hay que completar el **checkout de la «R2 subscription»**. Que pida método de pago queda **NO VERIFICADO**, pero es lo esperable en un checkout | El exceso se factura por uso. **No hay tope de gasto para R2** (los límites solo cubren Workers y Durable Objects). Precio del almacenamiento estándar desde el 1-ene-2027: 0,0185 USD/GB-mes |
| **Supabase Storage** | 1 GB, archivos de hasta 50 MB, 5 GB de salida | Sí (protocolo S3 con *endpoints* no implementados; `forcePathStyle`) | NO VERIFICADO en las páginas leídas | NO VERIFICADO | El proyecto se **pausa tras 1 semana** de inactividad |
| **Backblaze B2** | 10 GB siempre gratis; salida gratis hasta 3 veces el almacenamiento | Sí, según su página | NO VERIFICADO | NO VERIFICADO (el pago por uso se hace con tarjeta o factura) | — |

**Conclusión:** Neon Object Storage es la única opción confirmada como **gratuita, sin tarjeta y compatible con S3**, y además en la misma cuenta que la base. Tiene dos condiciones:
- confirmar en el paquete de despliegue, con una prueba de humo, el *endpoint*, la URL pública y si hace falta `forcePathStyle`;
- presupuestar la salida compartida.

R2 queda como respaldo **solo si el director acepta registrar un método de pago** (decisión D-5); este paquete no lo da por supuesto.

### 2.4 Push, HTTPS, dominio y correo

| Servicio | Opción gratuita | Detalle |
|---|---|---|
| Push | **Firebase Cloud Messaging** en el plan **Spark** | FCM figura entre los productos «sin costo» de Spark, y Spark **no exige método de pago**. La API envía con FCM HTTP v1, sin Expo Push |
| HTTPS | Subdominio del proveedor de la API (`*.onrender.com`) con certificado gestionado | Sirve para la API, el WebSocket `wss` y las URL de Wompi Sandbox |
| Dominio | No es necesario | Las promociones de dominio del Student Pack están en §4 |
| Correo | **Resend** (D-6, 14-dic): plan gratuito de 100 correos al día y 3000 al mes, API HTTPS y SMTP, con dominio verificado (https://resend.com/docs/knowledge-base/account-quotas-and-limits y https://resend.com/docs/send-with-smtp) | **Render Free bloquea la salida a los puertos 25, 465 y 587** (https://render.com/changelog/free-web-services-will-no-longer-allow-outbound-traffic-to-smtp-ports y https://render.com/docs/free): se usa la API HTTPS (driver `resend`, puerto 443) |

### 2.5 Compilación del APK, CI y Wompi

| Servicio | Plan | Detalle |
|---|---|---|
| **EAS Build (Expo)** | Free, 0 USD/mes | Hasta **15 compilaciones de Android** («crédito de compilaciones»; el periodo exacto **NO VERIFICADO**), cola de prioridad baja (esperas de 90 min o más en horas pico), **45 min** máximos por compilación y gestión de credenciales de firma. Tarjeta **NO VERIFICADO** |
| **GitHub Actions** | Uso incluido: **12 USD/mes con GitHub Free y 18 USD/mes con GitHub Pro** | Equivale a unos **2.000 y 3.000 minutos de Linux** (cálculo propio a 0,006 USD/min). En repositorios **públicos**, los *runners* estándar son gratuitos. Sin método de pago, al agotarse el uso se bloquea (no se factura). Artefactos: 500 MB (Free) y 1 GB (Pro) |
| **Wompi Sandbox** | Gratuito | Eventos por `POST` JSON a la URL configurada en el panel; URL distinta para Sandbox y Producción; HTTPS **recomendado**. Hay que responder 200; si no, hasta 3 reintentos en 24 h (a los 30 min, 3 h y 24 h). Firma SHA-256 con el secreto de eventos, en la cabecera `X-Event-Checksum` |

## 3. Créditos educativos temporales (GitHub Student Developer Pack)

Ninguno de estos beneficios es permanente. Se registran para decidir, no para la arquitectura principal.

| Beneficio | Cantidad y duración | Tarjeta | Al terminar | ¿Encaja? |
|---|---|---|---|---|
| **Heroku** | 13 USD/mes durante 24 meses (312 USD), para *dynos*, Postgres y Key-Value; el saldo no se acumula de un mes a otro | **Sí la exige**. Lo que exceda de 13 USD/mes se cobra | Se paga o se apaga | **No**: exige método de pago |
| **Azure for Students** | 100 USD durante 12 meses, renovables mientras se sea estudiante | **No** | Las condiciones de baja de los recursos quedan **NO VERIFICADAS** | Solo como **respaldo temporal**, con fecha de fin conocida |
| **GitHub Pro** | Incluido en el Pack | No | Al perder la condición de estudiante | Sube el uso incluido de Actions a 18 USD/mes |
| **DigitalOcean** | Ya **no figura** en el Pack ni en la lista de socios | — | — | No |

- **Condiciones generales:** la verificación de estudiante dura 2 años. Si se canjea una oferta, el socio suele salir del Pack.
- **Edad:** para Heroku y Azure hay que tener 18 años o más.
- **Vigencia de la lista:** la lista de socios del repositorio de GitHub Education se actualizó por última vez el 15-oct-2024. Prevalece la página viva del Pack.

## 4. Promociones (tiempo limitado)

| Promoción | Duración | Nota |
|---|---|---|
| Dominio `.me` (Namecheap), con SSL | 1 año | Después se paga la renovación. **No es necesario** para AgroTech |
| Dominio `.TECH` | 1 año | Ídem |
| Dominio en Name.com (`.app`, `.dev`, `.live`, etc.) | 1 año | Ídem |
| Fly.io, 1 USD de prueba | Única | Descartado (§2.1) |
| Railway, 5 USD de prueba | 30 días | Descartado (§2.1) |

## 5. Presupuesto de consumo (arquitectura principal)

| Recurso | Límite gratuito | Consumo esperado | Margen |
|---|---|---|---|
| Render: horas de instancia | 750 h al mes | Como máximo 744 h si nunca se suspende; con suspensión, solo las horas con uso | Suficiente para **un** servicio. Un segundo servicio en el mismo espacio de trabajo agotaría las horas |
| Neon: cómputo | 100 CU-h al mes | Con 0,25 CU fijos (sin autoescalado), **400 h activas al mes**, unas 13 h al día. La base está activa mientras la API esté despierta (reintentos de push cada minuto) más 5 min | **Suficiente para el piloto y un uso diurno.** Si la API estuviera despierta las 24 h, el mes consumiría 186 CU-h: el cómputo se suspendería hacia el día 16 |
| Neon: almacenamiento | 1 GB por proyecto | Datos del piloto: decenas de MB | Amplio |
| Neon: salida | 5 GB al mes por proyecto (base, fotos y funciones) | Fotos de unos 100–200 KB: entre 25.000 y 50.000 visualizaciones al mes, menos lo que gasten las consultas | Suficiente para el piloto. A vigilar con el panel |
| Neon Object Storage | 5 GB por proyecto | Unas 25.000 fotos de 200 KB | Amplio |
| EAS | 15 compilaciones de Android | 1 o 2 por versión | Amplio |
| Actions | 12 o 18 USD/mes | CI y E2E por PR (medición real en la tanda C4) | Se mide antes de decidir |

**Medidas que se derivan:**
- **Neon:** fijar el autoescalado a 0,25 CU como máximo (mín. = máx. = 0,25).
- **Sin servicios de «despertar»:** un ping periódico mantendría la API y la base activas las 24 h y agotaría las CU-h de Neon a mitad de mes. Además, un *cron* de Actions en un repositorio privado consume minutos.
- **Alertas:** las alertas de consumo del panel de Neon y de Render quedan en el plan de despliegue.
- **Tareas horarias:** con la API dormida, la cancelación de pedidos vencidos no se pierde, se retrasa. `server.js` ejecuta las tareas 60 s después de cada arranque.

## 6. Latencia desde Colombia

Ningún proveedor gratuito de API tiene región en Sudamérica, salvo Neon para la base de datos (São Paulo). La API y la base deben estar en la misma zona, porque cada consulta cruza entre ellas. La elección es **Virginia (Render) + `aws-us-east-1` (Neon)**.
- **Latencia de ida y vuelta entre Colombia y la costa este de EE. UU.:** **NO VERIFICADA** (no se puede medir sin recursos creados). Se mide en la prueba de humo del paquete de despliegue con `curl -w` desde un teléfono con datos móviles.
- **Misma región de AWS:** que la región «Virginia» de Render sea la misma región de AWS que `aws-us-east-1` queda **NO VERIFICADO**.

## 7. Matriz de permisos y automatización

Las operaciones de cuenta las hace siempre el director: alta, verificación de identidad o CAPTCHA, aceptación de términos, inicio de sesión OAuth y emisión de tokens. Claude ejecuta el resto con la CLI o la API oficial, una vez que la credencial existe en la máquina del director, sin verla nunca.

| Proveedor | Herramienta oficial | Lo hace Claude con la CLI o la API | Exige la web | Solo el director | Guardián |
|---|---|---|---|---|---|
| GitHub (`ImSebass/AgroTech`) | `gh` (instalada, fuera del PATH) | Lectura de PR y de ejecuciones de Actions, `pr create`, `secret set` (el valor lo lee de un archivo o de la entrada estándar; Claude no lo ve) y `variable set` | Instalar las GitHub Apps de Render y de Neon (la cuenta personal puede instalarlas en su propio repositorio, eligiendo «solo repositorios seleccionados») | Fusionar los PR, aceptar los permisos de las Apps y la decisión D-1 sobre Dependabot | `gh` va siempre en **modo manual** (C4); el guardián lo deniega en automático |
| Render | Render CLI y API REST; Blueprint `render.yaml` | Desplegar (`deploys create`), ver registros y redesplegar; el Blueprint versionado describe el servicio | Crear el Blueprint la primera vez desde el panel e introducir los secretos (`sync: false`) | Alta de la cuenta, conexión con GitHub y emisión de la API key | CLI no instalada: su instalación es un diálogo |
| Neon | CLI `neon` (`neonctl`) y API REST | Crear el proyecto y la rama, obtener la cadena de conexión (`neon connection-string`) hacia un archivo que no se versiona, crear *buckets* y credenciales S3, y `pg_dump` | — | Alta e inicio de sesión (`neon login` o `NEON_API_KEY`) | CLI no instalada: su instalación es un diálogo; las operaciones van en modo manual |
| Firebase | Consola (la CLI `firebase` no gestiona FCM) | — | Crear el proyecto y la app Android, y descargar `google-services.json` y la cuenta de servicio | Todo: son credenciales | — |
| Expo / EAS | `eas-cli` | `eas build --profile <perfil> --platform android` y `eas env:set` (variables públicas) | Subir `GOOGLE_SERVICES_JSON` como variable de tipo archivo en el panel | `eas login` y descargar la copia del almacén de claves | `npx` está vedado: hace falta instalar `eas-cli` (diálogo) o que el director ejecute los comandos |
| Wompi | Panel de comercios | — | URL de eventos de Sandbox y secretos de integración | Todo | — |
| Cloudflare (solo si D-5) | `wrangler` | Crear el *bucket* y las claves | Checkout de la suscripción de R2 | Método de pago | — |

**Dependencia de Claude in Chrome:** ninguna. Todo lo que no tiene CLI o API son pasos de cuenta del director, que hace mejor en su propio navegador.

## Anexo A. Fuentes oficiales (consultadas el 14-dic-2026)

**Render:**
- https://render.com/docs/free
- https://render.com/pricing
- https://render.com/docs/websocket
- https://render.com/docs/regions
- https://render.com/docs/cli-reference.md (lectura parcial)
- https://render.com/docs/api.md
- https://render.com/docs/blueprint-spec (lectura parcial)
- https://render.com/docs/deploy-hooks

**Neon:**
- https://neon.com/docs/introduction/plans
- https://neon.com/pricing
- https://neon.com/docs/extensions/postgis
- https://neon.com/docs/introduction/regions
- https://neon.com/docs/manage/backups
- https://neon.com/docs/manage/backup-pg-dump
- https://neon.com/docs/storage
- https://neon.com/docs/reference/neon-cli

**Almacenamiento de objetos:**
- https://developers.cloudflare.com/r2/pricing/
- https://developers.cloudflare.com/r2/get-started/
- https://developers.cloudflare.com/r2/buckets/public-buckets/
- https://developers.cloudflare.com/billing/
- https://developers.cloudflare.com/billing/manage/spend-management/
- https://developers.cloudflare.com/billing/understand/usage-based-billing/
- https://supabase.com/pricing
- https://supabase.com/docs/guides/storage/s3/compatibility
- https://supabase.com/docs/guides/storage/s3/authentication
- https://supabase.com/docs/guides/platform/backups
- https://www.backblaze.com/cloud-storage/pricing

**Alternativas de API y base de datos:**
- https://www.koyeb.com/pricing
- https://www.koyeb.com/docs/reference/instances
- https://aiven.io/docs/products/postgresql/concepts/pg-free-tier
- https://aiven.io/free-postgresql-database
- https://docs.fly.io/about/free-plan
- https://docs.railway.com/reference/pricing/free-trial
- https://northflank.com/pricing
- https://cloud.google.com/run/pricing
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm

**App, push, CI y pagos:**
- https://expo.dev/pricing
- https://docs.expo.dev/build-reference/apk/
- https://docs.expo.dev/app-signing/managed-credentials/
- https://docs.expo.dev/app-signing/app-credentials/
- https://docs.expo.dev/app-signing/local-credentials.md
- https://docs.expo.dev/eas/environment-variables/
- https://docs.expo.dev/eas/environment-variables/manage.md
- https://firebase.google.com/pricing
- https://docs.github.com/en/billing/concepts/product-billing/github-actions
- https://docs.github.com/en/apps/using-github-apps/installing-a-github-app-from-a-third-party
- https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions
- https://docs.wompi.co/docs/colombia/eventos/
- https://docs.wompi.co/docs/en/ambientes-y-llaves

**Student Pack:**
- https://education.github.com/pack
- https://github.com/github-education-resources/Student-Developer-Pack-Current-Partners-FAQ
- https://www.heroku.com/github-students/
- https://learn.microsoft.com/en-us/azure/education-hub/about-azure-for-students

**Dependabot (Context7, repositorio oficial de la documentación de GitHub):**
- https://github.com/github/docs/blob/main/content/code-security/reference/supply-chain-security/dependabot-options-reference.md
