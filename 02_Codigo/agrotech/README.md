# AgroTech: guía técnica

App móvil para la comercialización directa de productos agrícolas en Norte de Santander. Esta guía explica cómo preparar,
ejecutar y probar el código. La presentación general del proyecto está en el [README principal](../../README.md).

## Estructura

| Carpeta | Contenido |
|---|---|
| `app/` | App móvil React Native (Expo SDK 58, Expo Router) |
| `api/` | API REST y servidor WebSocket en Node.js (Express 5) |
| `db/migrations/` | Migraciones SQL versionadas de PostgreSQL + PostGIS (001 a 007) |
| `e2e/` | Pruebas de sistema CP-01…CP-30 y banco BP-001…BP-103 (Playwright) |
| `demo/` | Arranque y parada de la demostración en Linux (`.sh`) y Windows (`.ps1`) |
| `revision/` | Lanzador común de la demostración, datos ficticios y simulador de pagos |
| `infra/` | Plantilla de infraestructura y scripts de servidor (referencia; el alojamiento definitivo está por decidir) |
| `docs/` | API, diseño, pagos, pruebas, despliegue y decisiones técnicas |

## Documentación

| Tema | Documento |
|---|---|
| Preparar el equipo (Linux y Windows) | [`docs/desarrollo/ENTORNO_LOCAL.md`](docs/desarrollo/ENTORNO_LOCAL.md) |
| Manual técnico y manual de usuario | [`docs/MANUAL_TECNICO.md`](docs/MANUAL_TECNICO.md) · [`docs/MANUAL_USUARIO.md`](docs/MANUAL_USUARIO.md) |
| Demostración en el teléfono | [`docs/demo/DEMO_EXPO_GO.md`](docs/demo/DEMO_EXPO_GO.md) |
| Contrato de la API | [`docs/API.md`](docs/API.md) |
| Convenciones de trabajo | [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md) · [`CHANGELOG.md`](CHANGELOG.md) |
| Plan de desarrollo y decisiones | [`docs/PLAN_DESARROLLO.md`](docs/PLAN_DESARROLLO.md) · [`docs/decisiones/`](docs/decisiones/) |
| Diseño | [`docs/diseno/SISTEMA_DE_DISENO.md`](docs/diseno/SISTEMA_DE_DISENO.md) · [`docs/diseno/PROTOTIPOS.md`](docs/diseno/PROTOTIPOS.md) · [`docs/diseno/REVISION_LOCAL.md`](docs/diseno/REVISION_LOCAL.md) |
| Pagos | [`docs/pagos/PAGOS_WOMPI.md`](docs/pagos/PAGOS_WOMPI.md) · [`docs/pagos/SANDBOX_WOMPI.md`](docs/pagos/SANDBOX_WOMPI.md) |
| Plan y diseño de pruebas | [`docs/pruebas/PLAN_Y_DISENO_PRUEBAS.md`](docs/pruebas/PLAN_Y_DISENO_PRUEBAS.md) |
| Pruebas de sistema y banco | [`docs/pruebas/INFORME_PRUEBAS_SISTEMA.md`](docs/pruebas/INFORME_PRUEBAS_SISTEMA.md) · [`docs/pruebas/BANCO_PRUEBAS.md`](docs/pruebas/BANCO_PRUEBAS.md) |
| Registro de errores | [`docs/pruebas/REGISTRO_DE_ERRORES.md`](docs/pruebas/REGISTRO_DE_ERRORES.md) |
| Preparación del despliegue | [`docs/despliegue/PREPARACION_DESPLIEGUE.md`](docs/despliegue/PREPARACION_DESPLIEGUE.md) |
| Piloto con la asociación | [`docs/piloto/`](docs/piloto/README.md) (protocolo, SUS, validación UCD) |

## Arquitectura (tres niveles)

- **Presentación:** `app/`.
- **Lógica:** `api/`, organizada en capas: rutas → servicios → repositorios.
- **Datos:** PostgreSQL 17 + PostGIS 3.5 (`db/migrations`) y almacenamiento de fotos en disco local o compatible con S3.

## Requisitos

- Node.js 22.13 o superior y npm.
- PostgreSQL con la extensión PostGIS (local o en contenedor, por ejemplo `postgis/postgis:17-3.5`).
- Docker, para la demostración y la base de pruebas.
- Para la app en el teléfono: Expo Go compatible con SDK 58. La vista web (`npm run web`) sirve para revisar pantallas.

## Puesta en marcha

### Base de datos

```bash
createdb agrotech
createdb agrotech_test
```

### API

```bash
cd api
cp .env.example .env          # ajustar DATABASE_URL y generar JWT_SECRETO (ver el comentario del archivo)
npm ci
npm run migrate               # aplica db/migrations
npm run dev                   # http://localhost:3000/api/v1/salud (aplica solo las migraciones pendientes al arrancar)
npm test                      # pruebas unitarias y de integración
npm run sembrar               # datos de demostración (cuentas *@agrotech-demo.test, contraseña de desarrollo cosecha2026)
ADMIN_CONTRASENA='<contraseña robusta>' npm run crear-admin -- --correo admin@ejemplo.co --telefono 3001234567 --municipio Pamplona
```

Pago en línea (RF-21, [ADR-001](docs/decisiones/ADR-001-pasarela-de-pago.md)): sin estas variables la API responde `503 PASARELA_NO_CONFIGURADA` y la app ofrece solo contra entrega.

| Variable | Origen |
|---|---|
| `WOMPI_LLAVE_PUBLICA` | Panel de comercios de Wompi → Desarrolladores → llave pública de pruebas (`pub_test_…`) |
| `WOMPI_SECRETO_INTEGRIDAD` | Mismo panel → secreto de integridad (firma del checkout) |
| `WOMPI_SECRETO_EVENTOS` | Mismo panel → secreto de eventos (firma del webhook) |
| `WOMPI_AMBIENTE` | `test` (sandbox) o `prod` |
| `WOMPI_URL_RETORNO` | `https://<api>/api/v1/pagos/retorno` |
| URL de eventos (en el panel) | `https://<api>/api/v1/pagos/wompi/eventos` |

Las llaves nunca se suben al repositorio (`.env` está en `.gitignore`).

Avisos push (RF-16a · Firebase Cloud Messaging):

| Dónde | Qué |
|---|---|
| API · `FCM_CREDENCIALES` | Ruta al JSON de la cuenta de servicio (consola de Firebase → Configuración del proyecto → Cuentas de servicio). Sin ella el push queda desactivado y los avisos llegan solo por WebSocket |
| App · `app/google-services.json` | Archivo de la app Android registrada en Firebase con el paquete `com.imsebass.agrotech`. En EAS: variable de tipo archivo `GOOGLE_SERVICES_JSON` (ver `app.config.js`) |
| Teléfono | El push se prueba con una compilación de desarrollo o con el APK |

Ninguno de los dos archivos de Firebase se sube al repositorio (`.gitignore`).
El chat y los avisos dentro de la app usan el WebSocket de la API (`/ws`, mismo puerto).

### App

```bash
cd app
cp .env.example .env          # EXPO_PUBLIC_API_URL=auto: la API se busca en el mismo computador que sirve la app
npm ci
npm start
npm test
```

### Revisión local con un solo comando

`node revision/iniciar.js` levanta una base de datos efímera, la API con datos de demostración, un simulador de pagos y la
vista web de la app. Guía: [`docs/diseno/REVISION_LOCAL.md`](docs/diseno/REVISION_LOCAL.md).

### Demostración en el teléfono con Expo Go

`./demo/iniciar-agrotech.sh` en Linux o `demo/Iniciar-AgroTech.ps1 -DatosTemporales` en Windows levantan lo mismo en la IP
privada del equipo, junto con Expo, y muestran el código QR. Guía: [`docs/demo/DEMO_EXPO_GO.md`](docs/demo/DEMO_EXPO_GO.md).

### Solución de problemas: «No hay conexión con el servidor»

En desarrollo, la pantalla de bienvenida muestra a qué dirección intenta llegar la app y qué revisar.
El detalle de cada error (síntoma, causa raíz, solución y verificación) está en [docs/pruebas/REGISTRO_DE_ERRORES.md](docs/pruebas/REGISTRO_DE_ERRORES.md).

| Mensaje en la bienvenida / consola de la API | Causa | Solución |
|---|---|---|
| `Servidor: sin conexión con http://…:3000` | La API está apagada, el teléfono está en otra red o un cortafuegos bloquea el puerto 3000 | `npm run dev` en `api`; misma red Wi-Fi; permitir el puerto en el cortafuegos local |
| `Servidor encendido … pero sin base de datos` / `[db] NO se pudo conectar a PostgreSQL` | PostgreSQL (o su contenedor) apagado o `DATABASE_URL` errada | Encender PostgreSQL; la API reintenta cada 10 s |
| `La migración 001 … cambió después de aplicarse` | Archivos SQL con saltos de línea de Windows (CRLF) | Corregido: el checksum ignora CRLF/LF |
| Pantalla en blanco al navegar sin señal en la vista web | Expo SDK 58 carga cada pantalla por separado en web | `asyncRoutes: false` en `app.json` |

Modo sin conexión (AGRO-10): la app guarda su copia local cifrada en SQLite (`expo-sqlite` con SQLCipher). En las pruebas,
`expo-sqlite` se reemplaza por el SQLite de Node 22 (`node:sqlite`, en memoria), así que el SQL de la base local se prueba tal
cual. La vista web (`npm run web`, solo para revisar pantallas) usa SQLite en WebAssembly y necesita las cabeceras COOP/COEP
que ya configura `metro.config.js`. Para probar sin señal en Android: modo avión.

## Pruebas de sistema (AGRO-14)

Suite de caja negra con Playwright Test sobre la API real (REST y WebSocket) y la app web en tamaño de teléfono, con 3G simulado y modo avión. Genera la matriz CP → veredicto para el informe de pruebas. Detalle en [e2e/README.md](e2e/README.md).

```bash
cd e2e && npm ci && npx playwright install chromium
E2E_DATABASE_URL=postgres://postgres:postgres@localhost:5432/agrotech_e2e npm run preparar && npm test
```

## Producción y versión Android

Nada está desplegado todavía. La preparación (variables, requisitos del alojamiento y comprobaciones previas) está en
[`docs/despliegue/PREPARACION_DESPLIEGUE.md`](docs/despliegue/PREPARACION_DESPLIEGUE.md), y el plan, en
[`docs/despliegue/PLAN_DESPLIEGUE.md`](docs/despliegue/PLAN_DESPLIEGUE.md). La plantilla de AWS de `infra/` y
[`docs/despliegue/RUNBOOK.md`](docs/despliegue/RUNBOOK.md) describen una opción anterior; el proveedor definitivo se decidirá
con una comparación de alojamientos gratuitos.

| Qué | Dónde |
|---|---|
| Perfiles de compilación (APK interno y AAB) | `app/eas.json` |
| Fotos en almacenamiento compatible con S3 | `FOTOS_DRIVER=s3` y variables del proveedor (ver `api/.env.example`) |
| Flujo de despliegue de la API | `.github/workflows/desplegar.yml`, solo manual (`workflow_dispatch`) |

## Piloto con la asociación (AGRO-15, AGRO-17)

Kit en [docs/piloto/](docs/piloto/README.md): validación de prototipos, protocolo, guion de tareas, SUS, consentimiento (Ley 1581) y registro. El informe de CP-12 se calcula con `cd api && npm run piloto:informe -- --sus … --tareas …`.

## Flujo de trabajo

1. Rama por cambio desde `main` (el repositorio parte con una sola rama; si se crea `develop`, se aplica la convención
   completa de [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md)).
2. Commits descriptivos.
3. Pull Request hacia `main` con la integración continua en verde y revisión.

## Integración continua

`.github/workflows/ci.yml` se ejecuta en cada push y pull request hacia `main`.

| Trabajo | Pasos | Entorno |
|---|---|---|
| `api` | `npm ci` → lint → `npm run migrate` → `npm test` | Node 22 + servicio `postgis/postgis:17-3.5` |
| `app` | `npm ci` → lint → `npm test` → `expo export --platform android` | Node 22 |
| `infra` | `cfn-lint` → `shellcheck` | Ubuntu |

Además: `e2e.yml` (pruebas de sistema en los PR hacia `main`, cada noche y a demanda) y `desplegar.yml` (solo manual).
