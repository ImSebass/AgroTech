# AgroTech

Aplicación móvil de comercio agrícola directo: los productores de Norte de Santander (Colombia) publican sus cosechas y los
consumidores las compran sin intermediarios, con pago en línea o contra entrega, chat por pedido y funcionamiento sin conexión.

> **Estado:** en desarrollo. La aplicación funciona y está probada en entornos locales y de integración continua.
> **No está desplegada** en ningún servidor público ni publicada en tiendas, y los pagos solo usan el entorno de pruebas
> (Sandbox) de Wompi.

## Contenido
- [Problema](#problema)
- [Objetivos](#objetivos)
- [Características](#características)
- [Roles](#roles)
- [Tecnologías](#tecnologías)
- [Arquitectura](#arquitectura)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Requisitos](#requisitos)
- [Instalación y ejecución local](#instalación-y-ejecución-local)
- [Variables de entorno](#variables-de-entorno)
- [Base de datos](#base-de-datos)
- [Pruebas](#pruebas)
- [Pagos](#pagos)
- [Seguridad](#seguridad)
- [Estado del proyecto](#estado-del-proyecto)
- [Hoja de ruta](#hoja-de-ruta)
- [Capturas](#capturas)
- [Créditos y atribuciones](#créditos-y-atribuciones)

## Problema
Los pequeños productores rurales venden casi siempre a través de intermediarios que fijan el precio y se quedan con buena
parte del margen. A su vez, los consumidores de la región no tienen un canal sencillo para comprar directamente al productor,
saber de dónde viene el producto ni coordinar la entrega. La conectividad en el campo es irregular, así que una solución
útil tiene que seguir funcionando sin señal.

## Objetivos
- Conectar directamente a productores y consumidores de la región.
- Permitir publicar, buscar y comprar productos por cercanía.
- Ofrecer pago en línea seguro (Wompi) y pago contra entrega.
- Mantener la operación básica sin conexión y sincronizar al recuperar la señal.
- Dar a una asociación de productores herramientas de moderación y administración.
- Ser accesible: texto legible, contraste suficiente y uso con el texto ampliado al 200 %.

## Características
- **Catálogo:** búsqueda, filtros y ordenación por cercanía (PostGIS), ficha de producto con fotos y opiniones.
- **Publicaciones del productor:** alta guiada en tres pasos (Producto, Datos de venta y Vista previa), borradores, edición,
  fotos comprimidas en el teléfono y control de existencias.
- **Asistencia de IA opcional:** propone datos del producto y una portada representativa que el productor debe aprobar.
- **Pedidos:** carrito, confirmación, estados del pedido y avisos al productor y al consumidor.
- **Pagos:** checkout de Wompi, eventos firmados, consulta activa del estado y conciliación; contra entrega como alternativa.
- **Comunicación:** chat por pedido y avisos en tiempo real por WebSocket, con notificaciones push (FCM) cuando se configuran.
- **Sin conexión:** copia local cifrada (SQLite con SQLCipher) y sincronización por lotes al recuperar la señal.
- **Calificaciones y reportes:** opiniones sobre el productor y reportes de contenido para moderación.
- **Ventas:** panel con el resumen de ventas del productor.
- **Cuenta y privacidad:** perfil, privacidad del teléfono, exportación y supresión de datos.
- **Administración:** panel para revisar reportes, gestionar usuarios, atender supresiones y consultar la bitácora.

## Roles
| Rol | Qué puede hacer |
|---|---|
| Consumidor | Explorar el catálogo, comprar, pagar, chatear con el productor, calificar y reportar |
| Productor | Publicar y editar productos, atender pedidos, chatear con el consumidor y consultar sus ventas |
| Administrador | Moderar reportes, gestionar usuarios y supresiones, y consultar la bitácora |

## Tecnologías
| Capa | Tecnología |
|---|---|
| App móvil | Expo SDK 58, React Native 0.88, React 19, Expo Router, expo-sqlite (SQLCipher), expo-secure-store, expo-notifications |
| API | Node.js 22, Express 5, `pg`, `ws`, JSON Web Tokens, bcryptjs, multer, nodemailer |
| IA (opcional) | Cloudflare Workers AI, o un simulador local sin Internet |
| Datos | PostgreSQL 17 con PostGIS 3.5; fotos en disco local o en almacenamiento compatible con S3 |
| Pagos | Wompi (Sandbox) |
| Pruebas | Jest, Supertest, Testing Library y Playwright |
| Calidad | ESLint, GitHub Actions y Dependabot |

## Arquitectura
Arquitectura en tres niveles:

```
App móvil (Expo / React Native)
   │  HTTPS (REST)  +  WebSocket (/ws)
   ▼
API Node.js (Express 5)
   rutas → servicios → repositorios
   │                     │
   ▼                     ▼
PostgreSQL 17 + PostGIS   Almacenamiento de fotos (disco o S3)
   ▲
   └── Wompi (checkout y eventos firmados)
```

La app guarda una copia local cifrada y sincroniza con la API (`/sync/push` y `/sync/pull`). Contrato completo de la API:
[`docs/API.md`](02_Codigo/agrotech/docs/API.md). Decisiones técnicas: [`docs/decisiones/`](02_Codigo/agrotech/docs/decisiones/).

## Estructura del repositorio
```
.github/                 Integración continua, pruebas de sistema, Dependabot y plantillas
01_Documentacion/        Entregas académicas, diagramas, gestión, evidencias y sustentación
02_Codigo/agrotech/      El producto
├── api/                 API REST y servidor WebSocket (Node.js)
├── app/                 App móvil (Expo / React Native)
├── db/migrations/       Migraciones SQL de PostgreSQL + PostGIS (001 a 007)
├── e2e/                 Pruebas de sistema y banco de pruebas (Playwright)
├── demo/                Arranque y parada de la demostración en Linux (.sh) y Windows (.ps1)
├── revision/            Lanzador común de la demostración, datos ficticios y simulador de pagos
├── infra/               Plantilla de infraestructura y scripts de servidor (referencia)
└── docs/                Manuales, API, diseño, pagos, pruebas, despliegue y decisiones
03_Pruebas_del_Sistema/  Informes, resultados y evidencias de las pruebas
```

Guías principales: [entorno local en Linux y Windows](02_Codigo/agrotech/docs/desarrollo/ENTORNO_LOCAL.md),
[demostración en el teléfono](02_Codigo/agrotech/docs/demo/DEMO_EXPO_GO.md),
[manual técnico](02_Codigo/agrotech/docs/MANUAL_TECNICO.md) y
[manual de usuario](02_Codigo/agrotech/docs/MANUAL_USUARIO.md).

## Requisitos
- Linux o Windows, con Git, Node.js 22.13 o superior con npm, y Docker. En Windows, además, PowerShell 7.
- Para verla en el teléfono: Expo Go compatible con SDK 58, en la misma red Wi-Fi que el computador.

## Instalación y ejecución local
```bash
git clone https://github.com/ImSebass/AgroTech.git
cd AgroTech/02_Codigo/agrotech
npm --prefix api ci
npm --prefix app ci
npm --prefix e2e ci
docker pull postgis/postgis:17-3.5
```

El lanzador crea una base temporal, carga datos ficticios, arranca la API y Expo, y muestra el código QR. No hay que
configurar nada antes. Se cierra con **Ctrl+C**, y los datos temporales se borran.

En Linux:

```bash
./demo/iniciar-agrotech.sh                  # con el teléfono
./demo/iniciar-agrotech.sh --ia-simulada    # con sugerencias de IA simuladas
./demo/iniciar-agrotech.sh --web            # solo en el navegador
```

En Windows:

```powershell
pwsh -NoProfile -File .\demo\Iniciar-AgroTech.ps1 -DatosTemporales
pwsh -NoProfile -File .\demo\Iniciar-AgroTech.ps1 -DatosTemporales -IASimulada
node revision/iniciar.js
```

Para preparar un equipo nuevo, ver las demás modalidades o ejecutar la API por separado:
[guía del entorno local](02_Codigo/agrotech/docs/desarrollo/ENTORNO_LOCAL.md). Guía técnica y solución de problemas:
[`02_Codigo/agrotech/README.md`](02_Codigo/agrotech/README.md).

## Variables de entorno
Las plantillas con valores ficticios están en [`api/.env.example`](02_Codigo/agrotech/api/.env.example) y
[`app/.env.example`](02_Codigo/agrotech/app/.env.example). Las principales de la API:

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL |
| `JWT_SECRETO` | Firma de los tokens de sesión (obligatoria y robusta en producción) |
| `WOMPI_*` | Llaves y secretos de Wompi; sin ellas el pago en línea queda desactivado |
| `FOTOS_DRIVER`, `FOTOS_URL_BASE` | Almacenamiento y URL pública de las fotos (disco local o S3) |
| `CORS_ORIGINS` | Orígenes web admitidos |
| `FCM_CREDENCIALES` | Notificaciones push; sin ella los avisos llegan solo por WebSocket |
| `CORREO_DRIVER`, `CORREO_REMITENTE` | Envío de correos (recuperación de contraseña) |
| `LIMITE_*` | Límites de peticiones por tipo de operación |

Nunca se suben archivos `.env`, credenciales de Firebase ni llaves al repositorio (`.gitignore`).

## Base de datos
- Migraciones versionadas en [`db/migrations/`](02_Codigo/agrotech/db/migrations/) (001 a 007). `npm run migrate` aplica las
  pendientes y la API también las aplica al arrancar.
- `npm run sembrar` crea productores, consumidores y productos de demostración con fotos de referencia.
- `npm run crear-admin` crea la cuenta del administrador.

## Pruebas
| Suite | Comando | Alcance |
|---|---|---|
| API unitarias | `npm run test:unit` (en `api`) | Servicios, políticas, pagos y utilidades |
| API integración | `npm run test:integration` (en `api`) | Endpoints contra PostgreSQL + PostGIS |
| App | `npm test` (en `app`) | Componentes, pantallas, sincronización y sesión |
| Sistema | `npm run preparar && npm test` (en `e2e`) | API, WebSocket y app web con Playwright |
| Banco de pruebas | `npm run banco` (en `e2e`) | Casos BP del banco de pruebas |
| Lint | `npm run lint` (en `api`, `app` y `e2e`) | ESLint |

La integración continua (`.github/workflows/ci.yml`) ejecuta lint y pruebas de la API (con PostGIS) y de la app en cada push y
pull request hacia `main`. Las pruebas de sistema (`e2e.yml`) se ejecutan en los pull requests hacia `main`, a demanda y una
vez al día. Detalle en [`docs/pruebas/`](02_Codigo/agrotech/docs/pruebas/) y [`e2e/README.md`](02_Codigo/agrotech/e2e/README.md).

## Pagos
- Integración con Wompi: checkout web, retorno a la app por enlace profundo, eventos con firma verificada, consulta activa y
  conciliación de pagos pendientes.
- La app nunca da un pago por aprobado por sí misma: el estado lo confirma la API a partir de Wompi.
- En desarrollo y en las pruebas se usa un simulador local; el entorno de pruebas real de Wompi (Sandbox) está pendiente de
  verificación de punta a punta. No se procesan pagos reales.
- Documentación: [`docs/pagos/PAGOS_WOMPI.md`](02_Codigo/agrotech/docs/pagos/PAGOS_WOMPI.md) y
  [`docs/pagos/SANDBOX_WOMPI.md`](02_Codigo/agrotech/docs/pagos/SANDBOX_WOMPI.md).

## Seguridad
- Contraseñas con bcrypt, sesiones con JWT y autorización por rol y por propietario del recurso.
- Límites de peticiones en autenticación y operaciones sensibles, y políticas de arranque que impiden iniciar en producción
  con secretos débiles o de prueba.
- Webhooks de pago con firma verificada; datos locales del teléfono cifrados con la clave en el almacén seguro.
- Privacidad: el teléfono del usuario solo se muestra a la contraparte de un pedido; exportación y supresión de datos.
- Dependabot y las alertas de seguridad de GitHub vigilan las dependencias.
- Para informar de una vulnerabilidad, contacta al titular del repositorio por un canal privado; no publiques detalles
  explotables en issues.

## Estado del proyecto
- App móvil y API completas para los tres roles, con pruebas automatizadas en verde en el entorno de desarrollo.
- Sin despliegue: el alojamiento en la nube, el APK de distribución interna, las verificaciones en un teléfono físico y el
  Sandbox de Wompi de punta a punta son los siguientes pasos.
- Versión de los paquetes: 1.1.1. Historial de cambios: [`CHANGELOG.md`](02_Codigo/agrotech/CHANGELOG.md).

## Hoja de ruta
1. Clasificar y resolver los hallazgos pendientes para producción.
2. Desplegar la API, PostgreSQL/PostGIS y el almacenamiento de fotos en un proveedor en la nube, con HTTPS.
3. Generar un APK de distribución interna y verificarlo en un teléfono físico (cifrado, notificaciones y enlaces profundos).
4. Verificar los pagos con el Sandbox de Wompi de punta a punta.
5. Auditoría independiente final.
6. Más adelante: versión web.

## Capturas
| Catálogo | Producto | Carrito | Pago |
|---|---|---|---|
| ![Catálogo](02_Codigo/agrotech/docs/diseno/capturas/despues/01_catalogo.png) | ![Ficha de producto](02_Codigo/agrotech/docs/diseno/capturas/despues/02_ficha.png) | ![Carrito](02_Codigo/agrotech/docs/diseno/capturas/despues/04_carrito.png) | ![Pago aprobado](02_Codigo/agrotech/docs/diseno/capturas/despues/09_pago_aprobado.png) |

| Inicio del productor | Pedidos del productor | Panel del administrador |
|---|---|---|
| ![Inicio del productor](02_Codigo/agrotech/docs/diseno/capturas/pantallas/normal/productor_01_inicio.png) | ![Pedidos](02_Codigo/agrotech/docs/diseno/capturas/pantallas/normal/productor_05_pedidos.png) | ![Panel](02_Codigo/agrotech/docs/diseno/capturas/pantallas/normal/administrador_01_panel.png) |

Capturas tomadas de la vista web de la app en tamaño de teléfono. Sistema de diseño:
[`docs/diseno/SISTEMA_DE_DISENO.md`](02_Codigo/agrotech/docs/diseno/SISTEMA_DE_DISENO.md).

## Créditos y atribuciones
- Fotografías de los productos de demostración, tipografías e iconos de terceros: ver [`ATRIBUCIONES.md`](ATRIBUCIONES.md).
- Las dependencias de npm conservan sus propias licencias, incluidas en cada paquete.
- Este repositorio no concede una licencia general de uso del código: todos los derechos reservados salvo autorización
  expresa de su titular.
