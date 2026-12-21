# 02 · Código

| Carpeta | Contenido |
|---|---|
| [`agrotech`](agrotech) | Monorepo del sistema (versión 1.1.1) |

## Monorepo `agrotech`

| Carpeta | Capa (Tier-3) | Tecnología |
|---|---|---|
| [`agrotech/app`](agrotech/app) | Presentación | React Native · Expo SDK 58 · expo-router · SQLite local (modo sin conexión) |
| [`agrotech/api`](agrotech/api) | Lógica de negocio | Node.js 22 · Express 5 · JWT · WebSocket · rutas → controlador → servicio → repositorio |
| [`agrotech/db`](agrotech/db) | Datos | PostgreSQL 17 + PostGIS · migraciones versionadas 001 a 007 |
| [`agrotech/e2e`](agrotech/e2e) | Pruebas de sistema | Playwright: casos CP-01 a CP-30 y banco BP-001 a BP-103 |
| [`agrotech/infra`](agrotech/infra) | Despliegue | AWS CloudFormation (ALB, EC2, RDS, S3) y scripts del servidor |
| [`agrotech/docs`](agrotech/docs) | Documentación técnica | Manuales, API, decisiones, despliegue, piloto y pruebas (incluye el registro de errores) |
| [`agrotech/demo`](agrotech/demo) | Demostración | Arranque y parada en Linux (`.sh`) y Windows (`.ps1`) |
| [`agrotech/revision`](agrotech/revision) | Demostración | Lanzador común, datos ficticios y simulador de pagos |

Flujo de trabajo: una rama por cambio y Pull Request hacia `main`.
Integración continua: [`.github/workflows`](../.github/workflows) en la raíz del repositorio.
Puesta en marcha: [entorno local en Linux y Windows](agrotech/docs/desarrollo/ENTORNO_LOCAL.md). Guía técnica: [agrotech/README.md](agrotech/README.md).
