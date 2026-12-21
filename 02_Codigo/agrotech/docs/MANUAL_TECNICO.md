# AgroTech: manual técnico

Estado a 15 de diciembre de 2026. Este manual resume cómo está construido AgroTech y dónde está el detalle de cada tema.
Describe el producto tal como existe en el repositorio. **AgroTech no está desplegada en producción:** funciona de forma
completa en un entorno local (API y base de datos en el computador, app en el teléfono con Expo Go). El despliegue en la nube
y el APK quedaron aplazados. El piloto con usuarios externos no se ha realizado. Las pruebas que se citan las
ejecutó el equipo.

## 1. Arquitectura

Tres niveles (cliente-servidor):

| Nivel | Componente | Tecnología |
|---|---|---|
| Presentación | `app/`: app móvil para Android | React Native con Expo SDK 58 y Expo Router |
| Lógica | `api/`: API REST y servidor WebSocket (`/ws`, mismo puerto) | Node.js 22 y Express 5 |
| Datos | `db/migrations/`: esquema versionado | PostgreSQL 17 con PostGIS 3.5 |

Servicios externos previstos, **ninguno activo en producción**:
- Wompi (pago en línea, solo en modo sandbox o con el simulador local);
- Firebase Cloud Messaging (push);
- correo transaccional;
- almacenamiento de fotos compatible con S3.

Sin sus variables, la API los desactiva y lo indica: por ejemplo, el pago responde `503 PASARELA_NO_CONFIGURADA`.

### Arquitectura actual frente a la aplazada

| Aspecto | Actual (sustentación) | Prevista en la nube (aplazada) |
|---|---|---|
| API y base de datos | Docker en el computador del equipo, base efímera | Alojamiento gestionado |
| App | Expo Go por la red local | APK firmado |
| Pagos | Simulador local que firma los eventos como Wompi | Wompi sandbox y después producción |
| Push | Notificaciones locales con la app abierta | FCM |

## 2. Backend (`api/`)

- **Capas:** rutas, servicios y repositorios en cada módulo, de `api/src/modules/<módulo>/`.
- **16 módulos:** `admin`, `auth`, `calificaciones`, `correo`, `dispositivos`, `mensajes`, `notificaciones`, `pagos`,
  `pedidos`, `perfil`, `privacidad`, `productos`, `reportes`, `salud`, `sync` y `ventas`.
- **Tiempo real:** `src/tiempo-real/servidorWs.js` publica pedidos, mensajes y avisos por WebSocket.
- **Contrato:** [`API.md`](API.md). Las rutas cuelgan de `/api/v1`, y la salud está en `/api/v1/salud`.
- **Pagos:** [`pagos/PAGOS_WOMPI.md`](pagos/PAGOS_WOMPI.md). Incluyen la verificación del pago contra el backend, los eventos
  firmados, la caducidad, la conciliación y una sola máquina de estados.
- **Errores de negocio:** con código explícito. Por ejemplo, `409 STOCK_INSUFICIENTE` al confirmar un pedido sin
  existencias.

## 3. App móvil (`app/`)

- **Navegación:** con Expo Router (`app/src/app/`), en cuatro grupos:
  - `(auth)`: bienvenida, inicio de sesión, registro y recuperación;
  - `consumidor/`;
  - `productor/`;
  - `administrador/`.
- **Diseño:** sistema de diseño propio ([`diseno/SISTEMA_DE_DISENO.md`](diseno/SISTEMA_DE_DISENO.md)), con escalado de
  texto hasta el 200 %.
- **Modo sin conexión:**
  - base local SQLite cifrada con SQLCipher en el APK, y en memoria dentro de Expo Go;
  - cola de operaciones idempotentes y motor de sincronización (`src/sync/`).
- **Sesión:** se guarda en el almacén seguro del teléfono.

## 4. Base de datos (`db/migrations/`)

| Migración | Contenido |
|---|---|
| `001_esquema_inicial.sql` | Usuarios, roles y esquema base con PostGIS |
| `002_catalogo.sql` | Productos y catálogo |
| `003_pedidos_pagos.sql` | Pedidos y pagos |
| `004_sincronizacion.sql` | Soporte de la sincronización sin conexión |
| `005_comunicacion_ventas.sql` | Mensajes, calificaciones y ventas |
| `006_fase2_srs.sql` | Requisitos de la fase 2 del SRS |
| `007_estado_cuenta_sync.sql` | Estado de la cuenta en la sincronización |

- **Al arrancar:** la API aplica las migraciones pendientes. Se desactiva con `AUTO_MIGRAR=false`.
- **Integridad:** cada migración tiene un checksum independiente de los saltos de línea CRLF/LF.
- **Datos de demostración:** `npm run sembrar`, con cuentas ficticias `@agrotech-demo.test`.

## 5. Seguridad

- **Contraseñas:** con hash bcrypt (`bcryptjs`).
- **Sesiones:** JWT con caducidad (`expiresIn`), más una versión de sesión que permite invalidarlas. El WebSocket comprueba
  la vigencia de la sesión.
- **Autorización:** por rol y por dueño del recurso, con pruebas contra el acceso indebido a recursos ajenos (IDOR).
- **Límites:** por IP y por cuenta, y topes de conexiones WebSocket.
- **Privacidad (Ley 1581 de 2012):**
  - el teléfono se muestra solo a quien corresponde;
  - el usuario puede gestionar y suprimir sus datos personales;
  - los datos locales se aíslan por cuenta.
- **Pagos:** se verifican las firmas de integridad y de eventos, y se comprueban el importe y la moneda.
- **Secretos:** solo en variables de entorno (`.env` está fuera del repositorio).

## 6. Pruebas

Ejecutadas por el equipo en local. No son validaciones con usuarios externos.

| Suite | Resultado | Herramienta |
|---|---|---|
| App | 293/293 | Jest y Testing Library |
| API, pruebas unitarias | 204/204 | Jest |
| API, pruebas de integración | 206/206 | Jest y Supertest con PostgreSQL aislado |
| Sistema CP-01 a CP-30 | 67/67 | Playwright (API, WebSocket y app web en tamaño de teléfono, con 3G simulado y modo avión) |
| Banco BP-001 a BP-103 | 100/100 | Playwright |

En total son 870 pruebas, más las 21 comprobaciones de Expo Go en la red: 891.

- **Sin ejecutar:** los casos CP-12 (piloto con usuarios) y CP-15 (APK), que dependen del piloto y del APK aplazados.
- **Detalle:**
  - plan de pruebas: [`pruebas/PLAN_Y_DISENO_PRUEBAS.md`](pruebas/PLAN_Y_DISENO_PRUEBAS.md);
  - informe de las pruebas de sistema: [`pruebas/INFORME_PRUEBAS_SISTEMA.md`](pruebas/INFORME_PRUEBAS_SISTEMA.md);
  - registro de errores: [`pruebas/REGISTRO_DE_ERRORES.md`](pruebas/REGISTRO_DE_ERRORES.md).

## 7. Arranque

| Objetivo | Comando o guía |
|---|---|
| Desarrollo (API y app por separado) | [`../README.md`](../README.md), sección «Puesta en marcha» |
| Revisión de toda la app en el navegador | `node revision/iniciar.js` ([`diseno/REVISION_LOCAL.md`](diseno/REVISION_LOCAL.md)) |
| Demostración en el teléfono con Expo Go | `./demo/iniciar-agrotech.sh` en Linux o `demo/Iniciar-AgroTech.ps1` en Windows ([`demo/DEMO_EXPO_GO.md`](demo/DEMO_EXPO_GO.md)) |
| Preparar un equipo nuevo, con Linux o Windows | [`desarrollo/ENTORNO_LOCAL.md`](desarrollo/ENTORNO_LOCAL.md) |

## 8. Limitaciones de Expo Go

Detalle en [`demo/DEMO_EXPO_GO.md`](demo/DEMO_EXPO_GO.md), sección «Limitaciones». En resumen:
- la base local vive en memoria;
- no hay push con la app cerrada: los avisos llegan como notificaciones locales y en la bandeja «Avisos»;
- el pago vuelve a la app por `exp://`;
- no hay enlaces `agrotech://` desde fuera;
- se necesita el computador encendido en la misma red Wi-Fi.

El diseño, las fotos, la navegación, el chat y el tiempo real son idénticos a los del APK.

## 9. Estado del despliegue

| Elemento | Estado |
|---|---|
| API y base de datos en la nube | **No desplegadas.** Aplazadas. Preparación en [`despliegue/PREPARACION_DESPLIEGUE.md`](despliegue/PREPARACION_DESPLIEGUE.md) |
| APK de Android | **No generado.** Perfiles en `app/eas.json` |
| Pagos reales con Wompi | **No activados.** Solo el sandbox o el simulador local |
| Piloto con la asociación | **No realizado.** Material listo en [`piloto/`](piloto/README.md) |
| Flujo `desplegar.yml` | Solo manual (`workflow_dispatch`); no se ha usado para producción |
| Gasto efectivo | $0. El presupuesto académico es una estimación |
