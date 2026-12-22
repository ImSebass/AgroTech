# Registro de errores · AgroTech

Bitácora de defectos e incidencias del proyecto (clasificación basada en IEEE 1044: síntoma, causa raíz, severidad, solución y verificación).
Insumo del análisis de errores del plan de métricas y de la gestión de riesgos.

| Campo | Valor |
|---|---|
| Versión del sistema | 1.1.1 (corrige los errores ERR-01 a ERR-05) |
| Fecha de corte | 18 de noviembre de 2026 |
| Estado global | ERR-01 (reportado por el usuario) con 6 causas, y 16 errores más: 21 corregidos y verificados · 1 mitigado (ERR-01f, depende del equipo del usuario) |
| Severidad | **Alta**: impide usar la app o una función principal · **Media**: afecta una función o la calidad sin bloquear · **Baja**: cosmético, de entorno de pruebas o de herramientas |

## 1. Resumen

| ID | Fecha | Origen | Error (síntoma) | Severidad | Estado |
|---|---|---|---|---|---|
| ERR-01 | 16-nov | Reportado por el usuario | Al abrir la app siempre sale «No hay conexión con el servidor» y no deja hacer nada | Alta | Corregido (causas ERR-01a … ERR-01f) |
| ERR-01a | 16-nov | Análisis de ERR-01 | Inicio de sesión responde «Ocurrió un error inesperado» (500) | Alta | Corregido |
| ERR-01b | 16-nov | Análisis de ERR-01 | `npm run migrate` se detiene: «La migración 001 cambió después de aplicarse» | Alta | Corregido |
| ERR-01c | 16-nov | Análisis de ERR-01 | La app apunta a una IP vieja del computador (`app/.env`) | Alta | Corregido |
| ERR-01d | 16-nov | Análisis de ERR-01 | La vista web abierta con `127.0.0.1` o la IP de la red queda sin conexión (CORS) | Media | Corregido |
| ERR-01e | 16-nov | Análisis de ERR-01 | El mensaje de error no dice a qué servidor intentó llegar ni qué revisar | Baja | Corregido |
| ERR-01f | 16-nov | Análisis de ERR-01 | El Firewall de Windows puede bloquear el puerto 3000 desde el teléfono | Media | Mitigado (script) |
| ERR-02 | 16-nov | Registro de Expo (usuario) | «Project is incompatible with this version of Expo Go» (Expo Go SDK 58, proyecto SDK 57) | Alta | Corregido (proyecto en SDK 58) |
| ERR-03 | 16-nov | Pruebas CP-04 y CP-17 tras pasar a SDK 58 | Pantalla en blanco al navegar sin señal en la vista web | Alta | Corregido |
| ERR-04 | 16-nov | Pruebas de la app tras pasar a SDK 58 | Las pruebas de navegación de las 7 suites fallan: `render.getPathname is not a function` | Media | Corregido |
| ERR-05 | 16-nov | Lint tras pasar a SDK 58 | `'AndroidImportance' not found in imported namespace 'Notifications'` | Baja | Corregido |
| ERR-06 | 15-nov | Pruebas de integración (Fase 2) | Registro falla con `42P08 inconsistent types deduced for parameter $7` | Alta | Corregido |
| ERR-07 | 15-nov | Pruebas de la app (Fase 2) | El catálogo sin señal dejó de encontrar la copia local (4 pruebas) | Media | Corregido |
| ERR-08 | 15-nov | Pruebas de interfaz (Fase 2) | Filtro muestra «Orden: Orden: …» | Baja | Corregido |
| ERR-09 | 15-nov | Pruebas de integración (Fase 2) | Errores en consola: interbloqueo (40P01) y llave foránea (23503) al guardar avisos | Media | Corregido |
| ERR-10 | 15-nov | Capturas de las pruebas de sistema | Pantalla «Mi cuenta»: los botones se estiran a toda la altura | Media | Corregido |
| ERR-11 | 16-nov | Banco de pruebas (repetición 3×) | Fallo intermitente en BP-013 (299/300): «Unexpected end of JSON input» | Baja | Corregido |
| ERR-12 | 16-nov | Banco de pruebas | La prueba de la semilla de datos excede 5 s con bcrypt de costo 12 | Baja | Corregido |
| ERR-13 | 16-nov | GitHub Actions (CI en `main` tras el PR #1) | Falla intermitente: `deadlock detected` en el `TRUNCATE` previo a una prueba de WebSocket (243/244) | Baja | Corregido |
| ERR-14 | 18-nov | Revisión de código final | CP-02 falla intermitente: `Expected <= 15, Received 15.00005` (243/244) | Baja | Corregido |
| ERR-15 | 18-nov | Revisión de código final | 8 pruebas de `sincronizacion.test.js` fallan en cascada: `Exceeded timeout of 5000 ms` (89/97) | Baja | Corregido |
| ERR-16 | 18-nov | Revisión de código final | `GET /ventas?periodo=constructor` pasa la validación (propiedad heredada de `Object.prototype`) | Baja | Corregido |
| ERR-17 | 18-nov | Revisión de código final | La API ofrece `PUT /perfil/foto` (CU-09 paso 2) pero la app no permite cambiar la foto de perfil | Media | Corregido |
| ERR-18 (DISC-01) | 09-dic | Línea base AT-04-002 | 2 pruebas de `sembrar.test.js` fallan: el servidor se consulta antes de terminar `listen` (242/244) | Baja | Corregido |
| ERR-19 (DISC-02) | 09-dic | Línea base AT-04-002 | CP-05 (API) inestable: la primera ronda medida incluye el arranque en frío | Baja | Corregido |
| ERR-20 (DISC-03) | 09-dic | Línea base AT-04-002 | `ventas.test.js` excede 5 s al sembrar en `beforeAll` | Baja | Corregido |
| ERR-21 (DISC-04) | 09-dic | E2E AT-04-003 | `ECONNRESET` del cliente de API de Playwright tras un rato sin tráfico (1 de 4 ejecuciones) | Baja | Pendiente (Bloque P, con el balanceador real) |
| ERR-22 | 09-dic | E2E AT-04-003 | CP-17 (UI) inestable con `keepAliveTimeout` de 125 s en el servidor | Baja | Corregido (ajuste retirado) |
| ERR-23 | 09-dic | Revisión de seguridad AT-04-003 | La copia local y la cola de una cuenta quedaban para la siguiente si la sesión no se cerraba con «Cerrar sesión» | Alta | Corregido |
| ERR-24 | 09-dic | Revisión de seguridad AT-04-003 | Tras un cierre 4002 sin señal para confirmarlo, el tiempo real no volvía a conectarse | Media | Corregido |
| ERR-25 | 09-dic | Revisión de seguridad AT-04-003 | El E2E escuchaba en todas las interfaces y podía reutilizar un servidor ya encendido (p. ej. la API de desarrollo) | Media | Corregido |
| ERR-26 | 10-dic | Revisión de AT-05-001 | Un pago aprobado tarde sobre un intento vencido, con otro intento abierto, violaba `ux_pago_vigente`: el evento respondía 500 y el cobro no quedaba registrado | Alta | Corregido |
| ERR-27 | 10-dic | Revisión de AT-05-001 | Una aprobación de otra transacción sobre una referencia ya rechazada se ignoraba, y un segundo cobro del mismo pedido no quedaba marcado para reembolso | Alta | Corregido |
| ERR-28 | 10-dic | Pruebas de la app AT-05-001 | El enlace de retorno de Wompi se perdía si abría la app en frío (la ruta protegida no existe mientras se lee la sesión) | Media | Corregido |
| ERR-29 | 10-dic | Pruebas de la app AT-05-001 | Jest se quedó sin memoria (heap) con una ruta `/pago` provisional fuera de los grupos protegidos | Baja | Corregido (ruta retirada) |
| ERR-30 | 10-dic | E2E AT-07-001 | Dos controles con el nombre «Volver» en la pantalla de reporte (CP-29) | Media | Corregido |
| ERR-31 | 10-dic | E2E AT-07-001 | La sesión no se restauró tras una recarga en la prueba de diseño (1 vez; pasó al reintentar) | Baja | Corregido en AT-08-001 (causa comprobada con traza) |
| ERR-32 | 10-dic | Pruebas de la app AT-07-001 | Tiempos agotados en dos suites con el equipo cargado (206/213) | Baja | Inestable por entorno |
| ERR-33 | 10-dic | E2E AT-07-001 | CP-05 inestable en API y UI con el equipo cargado | Baja | Inestable por entorno |
| ERR-34 | 10-dic | E2E AT-07-001 (intento 2) | Con el texto al 200 % se cortaban nombres, rótulos de la barra y el título de la cabecera, y la ficha, el carrito y el pago se salían por los lados | Media | Corregido |
| ERR-35 | 10-dic | Pruebas de la app AT-07-001 (intento 2) | 4 pruebas de pago fallaron: el texto /Pago aprobado/ aparecía dos veces tras añadir la tarjeta de pago aprobado | Baja | Corregido |
| ERR-36 | 10-dic | Pruebas de la app AT-08-001 | CU-06 no encontraba el comentario «Excelente»: el rediseño lo envolvía en comillas tipográficas | Baja | Corregido |
| ERR-37 | 10-dic | E2E AT-08-001 | Selectores de pruebas desactualizados por el rediseño (nombre corto en pedidos, homónimos en el buscador, precio de CP-17) | Baja | Corregido (pruebas adaptadas, sin quitar comprobaciones) |
| ERR-38 | 10-dic | E2E AT-08-001 (`roles.spec.js`) | Con el texto al 200 % se salían textos en 10 pantallas; las barras de «Mis ventas» medían 35 px de ancho (< 48 dp) | Media | Corregido |
| ERR-39 | 10-dic | E2E AT-08-001 | CP-04 inestable: la primera sincronización se detuvo en la página 5 de 6 de `/sync/pull` (pasó al reintentar) | Baja | Inestable, en observación |
| ERR-40 | 10-dic | Revisión visual de las capturas AT-08-001 | Defectos que la E2E no mide: título tapado en «Solicitudes de supresión», emojis y «P..» en los avisos, códigos en mayúsculas en la bitácora, título partido a media palabra al 200 % | Baja | Corregido en la app; el origen en la API queda pendiente |
| ERR-42 | 12-dic | D2 de AT-08-001 | La API de la revisión local no arrancaba: `NODE_OPTIONS` rompía la ruta de Windows de `aislar-red.cjs` | Alta (bloqueaba la revisión) | Corregido en AT-08-001 |
| ERR-43 | 12-dic | D3 de AT-08-001 | El simulador de pago dejaba al revisor fuera de la app (botón «Cerrar» en la misma pestaña); el resultado de un reporte mostraba «OCULTAR» | Media | Corregido en AT-08-001 |
| ERR-44 | 12-dic | D4 de AT-08-001 | Tras cerrar la revisión sin Ctrl+C quedaba su carpeta temporal; `--detener` solo retiraba el contenedor | Baja | Corregido en AT-08-001 |
| ERR-45 | 12-dic | D3 de AT-08-001 (intento 2) | «Volver a AgroTech» del simulador abría una segunda copia de la app, que no podía usar la copia local y volvía a la bienvenida sin sesión | Media | Corregido en AT-08-001 |
| ERR-46 | 12-dic | D3 de AT-08-001 (intento 2) | Tras pagar, el pedido decía «Todavía no hay respuesta del pago» encima de la tarjeta «El pago no pasó» | Media | Corregido en AT-08-001 |
| ERR-47 | 12-dic | Validación interactiva de AT-08-001 (intento 2) | Textos menores. Las etiquetas accesibles dicen «1 pedidos» (en «Mis ventas» y en la ficha de usuario del administrador). En la bitácora aparecen «Veredadireccion» y «Pago: aprobada/rechazada», porque `textoDeCodigo` no tiene esos códigos | Baja | Corregido en AT-11-001 (§5f) |
| ERR-41 | 12-dic | D2 de AT-08-001 | La comprobación de Docker sin cambios ajenos pasaba con Docker apagado (listas vacías) | Media | Corregido en AT-08-001 |
| ERR-48 | 13-dic | Inventario de AT-08-002 | Las fotos de demostración eran figuras abstractas, y varias pruebas E2E publicaban un producto con la foto de otro («Mora» con la del plátano, «Tomate» con la de la cebolla, «Cebolla cabezona» con la de la cebolla junca) | Media | Corregido en AT-08-002 (fotos reales de referencia y asignaciones corregidas) |
| ERR-49 | 13-dic | E2E de AT-08-002 | Las dos E2E nuevas de `fotos.spec.js` fallaron por cómo estaban escritas, no por la app: en la ficha el catálogo sigue montado debajo (dos `foto-producto`), y react-native-web pone el `<img src>` antes de que la foto cargue | Baja | Corregido en la prueba (la foto se busca en el marco de la ficha y la carga se mide con `naturalWidth`) |
| ERR-50 | 13-dic | Primera ejecución E2E de AT-08-002 | CP-14 y CP-30 quedaron bloqueados unos 30 minutos reales (límite de la prueba: 60 s) y solo pasaron al reintentar. En ese intervalo la API registró «Connection terminated due to connection timeout» contra PostgreSQL: lo más probable es que el equipo o el contenedor de la BD se suspendieran. No es un defecto de la app | Baja (entorno) | Sin cambios de código. La segunda ejecución completa pasó 65/65 sin reintentos; se vigilará si se repite |
| ERR-51 | 13-dic | Revisión de AT-08-002 (auditor-entregas) y E2E del intento 2 | La prueba del respaldo no medía las dimensiones, y la ficha no anunciaba la falta de foto (su capa decía «Foto de <producto>» aunque solo se viera el respaldo). En el intento 2, la primera ejecución de los 3 casos nuevos de la ficha falló porque la prueba buscaba un botón «Volver»: en la ficha se llama «Atrás» | Media (accesibilidad) / Baja (prueba) | Corregido en AT-08-002, intento 2: `FotoProducto` con `nombre` anuncia «<producto>: sin foto»; la E2E mide la caja (0 px de diferencia) y usa «Atrás» |
| ERR-52 | 14-dic | Revisión del driver de fotos (AT-11-001) | Con `FOTOS_DRIVER=s3` la foto de perfil fallaba siempre con 503 (el driver y la plantilla de AWS solo admitían `productos/`) | Media | Corregido en AT-11-001 (§5f) |
| ERR-53 | 14-dic | Configuración de producción (AT-11-001) | Remitente de correo de serie y URL de `eas.json` en `agrotech.co`, un dominio que AgroTech no controla | Media | Corregido en AT-11-001 (§5f) |
| ERR-54 | 14-dic | H-CLON-2 (AT-12-002 y AT-11-001) | En un equipo de 12 núcleos y 7,7 GB, `npm test` de la app en frío lanzaba 11 procesos de Jest: la memoria se agotaba y la primera prueba de 8 suites superaba los 30 s (39 fallos, 818 s) | Media (pruebas) | Corregido: `maxWorkers: 2` en la configuración de Jest de la app (284/284 en frío, 97 s) |
| ERR-56 | 15-dic | Prueba física en Expo Go (director, AT-15-002) | En Expo Go no se podía iniciar sesión: «Esta compilación de la app no puede cifrar los datos del teléfono» | Alta (bloqueaba la demostración) | Corregido en AT-15-002 |
| ERR-57 | 15-dic | Pruebas de la app (AT-15-002) | La regla del sistema de diseño encontró 7 emojis en los títulos de las notificaciones locales nuevas | Baja | Corregido en AT-15-002 |
| ERR-58 | 15-dic | Comprobación de Expo Go en la red (AT-15-002) | «Pago aprobado en tiempo real» fallaba: la comprobación esperaba `APROBADO` y el evento lleva `APROBADA` | Baja (error de la comprobación) | Corregido en AT-15-002 |
| ERR-59 | 15-dic | Revisión de la parada (AT-15-002) | `--detener` podía borrar la carpeta temporal de una demostración de Expo Go en marcha | Media | Corregido en AT-15-002 |
| ERR-60 | 15-dic | Arranque por el director (AT-15-002) | `pwsh -File .\demo\Iniciar-AgroTech.ps1` no encontró el script si se ejecutaba fuera de la carpeta del producto | Baja (documentación) | Corregido en AT-15-002 |
| ERR-61 | 15-dic | Parada por el director (AT-15-002) | Al cerrar la ventana quedaron el contenedor y la carpeta temporal, y el siguiente arranque fallaba con «Puertos ocupados: bd (5436)» | Media (bloqueaba el siguiente arranque) | Corregido en AT-15-002 |
| ERR-55 | 14-dic | Revisión del alojamiento (AT-11-001) | Render Free bloquea la salida a los puertos SMTP 25, 465 y 587: el driver `smtp` no podría enviar los códigos de recuperación | Alta (producción) | Corregido: driver `resend` por la API HTTPS (puerto 443), con `CORREO_API_KEY` |

## 2. Detalle del error reportado: ERR-01 «No hay conexión con el servidor»

**Síntoma (usuario):** al iniciar la app siempre sale error de conexión y no deja hacer nada.
**Por qué bloquea todo:** la app considera que «hay señal» solo si `GET /api/v1/salud` responde 200 (RF-17, `useConexion.js`). Si la API no responde, o responde 503 porque no tiene base de datos, la app entra en modo sin señal: no deja iniciar sesión, registrarse ni comprar.

**Evidencia revisada:**
- `app/.expo/dev/logs/start.log`: Expo arrancó con `EXPO_PUBLIC_API_URL=http://192.168.1.28:3000`. Después `app/.env` se cambió a `192.168.1.31`, lo que muestra que la IP del computador cambia.
- El mismo registro muestra el ERR-02 (Expo Go SDK 58).
- Se reprodujo el escenario en el entorno de pruebas con una base de datos migrada hasta la 005 y archivos SQL con saltos de línea de Windows.

### ERR-01a · Base de datos sin la migración 006
| Campo | Detalle |
|---|---|
| Causa raíz | La API 1.1.0 consulta columnas nuevas (`usuario.version_sesion`, tabla `municipio`, …) que crea la migración 006. La base del equipo seguía en la 005 (versión 1.0.0). Consola: `column "version_sesion" does not exist` |
| Efecto | `POST /auth/sesion` → 500 `ERROR_INTERNO`; todas las peticiones con sesión fallan |
| Solución | Al arrancar, la API comprueba la base de datos y aplica solo las migraciones pendientes (`api/src/server.js`, `pendientes()` en `api/src/db/migrate.js`). `AUTO_MIGRAR=false` lo desactiva (producción migra en el despliegue) |
| Verificación | Base en 005 → al arrancar: `[migrate] aplicando 006_fase2_srs.sql`; `/salud` = migración 006; registro e inicio de sesión responden 201/200 |

### ERR-01b · Checksum de migraciones sensible a CRLF
| Campo | Detalle |
|---|---|
| Causa raíz | El ejecutor de migraciones compara el SHA-256 del archivo con el guardado al aplicarlo. Con Git en Windows (`core.autocrlf`) los .sql tienen CRLF; el mismo archivo con LF da otro checksum y el migrador lo toma como «editado» |
| Efecto | `npm run migrate` se detiene en la 001 y nunca aplica la 006 (ERR-01a no se podía resolver a mano) |
| Solución | El checksum se calcula con LF y se aceptan como equivalentes las versiones CRLF/LF del mismo contenido (`listMigrations`) |
| Verificación | Migrador anterior: «La migración 001_esquema_inicial.sql cambió…»; migrador corregido: aplica la 006. Prueba unitaria `tests/unit/arranque.test.js` |

### ERR-01c · IP de la API escrita a mano
| Campo | Detalle |
|---|---|
| Causa raíz | `EXPO_PUBLIC_API_URL=http://192.168.1.x:3000` en `app/.env`. El router reasigna la IP del computador (.28 → .31) y la app sigue llamando a la anterior. Además Expo guarda el valor en el paquete: un cambio exige reiniciar con `--clear` |
| Solución | `EXPO_PUBLIC_API_URL=auto`: la app usa el mismo computador que le sirve el código (host de Metro en Expo Go, host de la página en web), puerto 3000 (`app/src/api/servidor.js`). Una URL completa se sigue respetando (los builds de EAS fijan `https://api.agrotech.co`) |
| Verificación | Pruebas `__tests__/servidor.test.js`; vista web compilada con `auto` y abierta en `127.0.0.1` → peticiones a `http://127.0.0.1:3000/api/v1/…` e inicio de sesión correcto |

### ERR-01d · CORS solo para `http://localhost:8081`
| Campo | Detalle |
|---|---|
| Causa raíz | En desarrollo la API solo aceptaba el origen `http://localhost:8081`. Abrir la vista web como `127.0.0.1` o con la IP de la red hacía que el navegador bloqueara las respuestas |
| Solución | En `NODE_ENV=development` se aceptan los orígenes de localhost y de redes privadas (10.x, 172.16–31.x, 192.168.x) en cualquier puerto. En producción sigue la lista explícita (`api/src/middleware/cors.js`) |
| Verificación | `OPTIONS` con `Origin: http://192.168.1.31:8081` → 204 con `Access-Control-Allow-Origin`; orígenes externos rechazados (prueba unitaria) |

### ERR-01e · Diagnóstico insuficiente
| Campo | Detalle |
|---|---|
| Causa raíz | La bienvenida decía solo «Servidor: sin conexión (SIN_CONEXION)», sin la dirección ni la causa probable; la API no mostraba la IP que debe usar el teléfono ni avisaba si PostgreSQL estaba apagado |
| Solución | La bienvenida (solo desarrollo) muestra la URL que intenta, distingue «API apagada/red» de «API sin base de datos (503)» y se vuelve a comprobar cada 5 s. La API imprime las IP de la red local al arrancar y, si PostgreSQL no responde, lo dice y reintenta cada 10 s |
| Verificación | Pruebas `diagnosticoServidor`; arranque con PostgreSQL apagado: `[db] NO se pudo conectar a PostgreSQL en localhost:5434/agrotech … Reintento en 10 s` y `/salud` → 503 |

### ERR-01f · Firewall de Windows
| Campo | Detalle |
|---|---|
| Causa raíz | Si la red Wi-Fi está marcada como pública o se rechazó el aviso del Firewall, Windows bloquea las conexiones entrantes al puerto 3000 desde el teléfono |
| Solución | `herramientas/windows/permitir-firewall.cmd` (como administrador, una vez) abre los puertos 3000 y 8081 solo para la red local; `iniciar-agrotech.cmd` arranca la API y la app |
| Estado | Mitigado: depende de la configuración del equipo; no se puede verificar desde el entorno de pruebas |

## 3. Errores de la actualización a Expo SDK 58

| ID | Causa raíz | Solución | Verificación |
|---|---|---|---|
| ERR-02 | Expo Go de la tienda solo abre proyectos del SDK más reciente (58); el proyecto estaba en 57 | Proyecto actualizado a SDK 58 (React Native 0.88, React 19.3) y revisado | 97/97 pruebas de la app, lint limpio, compilación web correcta |
| ERR-03 | SDK 58 activa por defecto las rutas asíncronas en web: cada pantalla se descarga al abrirla, y sin señal la descarga falla (pantalla en blanco). Rompe el modo sin conexión (RF-17) | `["expo-router", { "asyncRoutes": false }]` en `app/app.json`: un solo paquete | CP-04 y CP-17 pasan; 51/51 pruebas de sistema |
| ERR-04 | En SDK 58 `renderRouter` de `expo-router/testing-library` devuelve una promesa | `await renderRouter(...)` en las 7 suites | 97/97 |
| ERR-05 | El plugin `import/namespace` no reconoce el `export *` de `expo-notifications` 58 (en ejecución sí existe) | Excepción documentada en `push.js` | `expo lint` sin errores |

## 4. Errores de la Fase 2, del banco de pruebas y de la integración continua

| ID | Causa raíz | Solución | Verificación |
|---|---|---|---|
| ERR-06 | El parámetro `$7` se usaba como texto y en una expresión: PostgreSQL no podía deducir el tipo | Conversión explícita `$7::varchar` (registro, perfil, crear-admin) | Pruebas de integración de cuentas y perfil |
| ERR-07 | El nuevo parámetro `orden=recientes` cambiaba la URL del catálogo y la caché del MVP no la encontraba | El orden por defecto no se envía en la URL | 4 pruebas de la app vuelven a pasar |
| ERR-08 | El componente `Filtro` anteponía la etiqueta y el texto ya la traía | Propiedad `etiqueta` separada del valor | Prueba de interfaz del catálogo |
| ERR-09 | Los avisos se guardan en segundo plano y chocaban con borrados simultáneos | `encolar` reintenta ante 40P01 e ignora 23503 (usuario ya borrado) | 232 pruebas sin errores en consola |
| ERR-10 | Los mosaicos de «Mi cuenta» usaban `flex: 1` en una columna | Rejilla de 2 columnas | Capturas y pruebas de interfaz de la Fase 2 |
| ERR-11 | El driver de correo «archivo» escribía el JSON directamente en el archivo final | Escritura atómica (temporal + renombrar) y lector tolerante | Banco repetido 3 veces: 300/300 |
| ERR-12 | La prueba de la semilla hace dos siembras completas con bcrypt de costo 12 | Límite de 20 s | 244/244 |
| ERR-13 | Tareas en segundo plano de la prueba anterior (avisos, cierre de WebSocket) seguían escribiendo cuando la siguiente vaciaba las tablas; PostgreSQL abortó el `TRUNCATE` por interbloqueo. En el PR pasó y en `main` falló: intermitente | `vaciarUsuarios()` (tests/integration/limpiar.js) reintenta el `TRUNCATE` ante 40P01; usado por las 17 suites de integración | 244/244 dos veces seguidas en local; CI en verde |

## 4b. Errores de la revisión de código final (18-nov)

| ID | Causa raíz | Solución | Verificación |
|---|---|---|---|
| ERR-14 | `bloqueado_hasta` lo calcula PostgreSQL (`now()`) y la prueba lo compara con `Date.now()` de Node: un desfase de milisegundos entre el reloj del contenedor y el del equipo supera el límite exacto de 15 min | Tolerancia de 5 s en `api/tests/integration/auth.test.js` (las pruebas e2e ya usaban 15,1 min) | 244/244 |
| ERR-15 | La primera suite que corre paga la compilación en frío de Babel sobre la carpeta de OneDrive; el primer test supera 5 s y deja el router a medio montar, lo que hace fallar los 7 siguientes | `testTimeout: 30000` en la configuración de Jest de `app/package.json` | 98/98 |
| ERR-16 | `PERIODOS[codigo]` acepta claves heredadas (`constructor`, `toString`) | `Object.hasOwn` y tipo `string` en `api/src/modules/ventas/ventas.service.js` | Prueba «400 con … periodo desconocido» ampliada |
| ERR-17 | Inconsistencia backend ↔ app: el endpoint existía y estaba probado, pero no había llamada ni control en la app | `api.cambiarFotoPerfil` (`app/src/api/cliente.js`) y sección de foto en `PantallaPerfil.js` (comprime con `obtenerFoto`; requiere señal) | Nueva prueba en `app/__tests__/fase2.test.js` |

## 5. Verificación de la versión 1.1.1

| Nivel | Resultado |
|---|---|
| API (Jest: unitarias + integración) | 244/244 |
| App (Jest + Testing Library, SDK 58) | 98/98 (97 al 16/11 + la prueba de CP-32, ERR-17, del 18/11) |
| Pruebas de sistema CP-01 … CP-30 (Playwright) | 51/51 pruebas · 28 PASA · 2 manuales |
| Banco de pruebas BP-001 … BP-103 | 100/100 · 3 manuales |
| Lint API y app | Sin errores |

## 5b. Errores de la estabilización (AT-04-003, 09-dic)

- **ERR-18:** la prueba espera el evento `listening` con `listen(0, '127.0.0.1')`.
- **ERR-19:** ronda de calentamiento sin medir antes de CP-05; el umbral de 500 ms no cambia.
- **ERR-20:** `beforeAll` de `ventas.test.js` con 30 s.
- **ERR-21 y ERR-22:** subir `keepAliveTimeout` a 125 s (pensado para el ALB, `idle_timeout` 120 s) resolvió el `ECONNRESET`, pero hizo inestable CP-17 (UI) en 2 de 2 ejecuciones. Sin él, 51/51. Se retiró; el ajuste frente al balanceador se decide y se prueba contra el ALB real en el despliegue.
- **ERR-23:** la app registra el dueño de la copia local (`dueno_local`). Al entrar con otra cuenta, con datos sin dueño o con una sesión vencida, borra la cola y la copia local antes de abrir la sesión (`app/src/sesion/SesionContext.js`, 4 pruebas en `navegacion.test.js`).
- **ERR-24:** ante un 4002, si `GET /auth/yo` falla sin un 401, se reintenta la conexión con espera creciente.
- **ERR-25:** la API acepta `HOST`. El E2E la arranca en 127.0.0.1 y nunca reutiliza servidores encendidos. El servidor web de pruebas escucha en 127.0.0.1 y exige que la ruta quede dentro de `app/dist`.

Verificación al cierre de AT-04-003: API 94 + 180, app 106/106, E2E 51/51, banco 100/100 y lint de API y app sin errores.

## 5c. Errores de los pagos con Wompi (AT-05-001, 10-dic)

- **ERR-26:** `aplicar()` anula el intento PENDIENTE vigente antes de aprobar el que recibió el dinero (bitácora `PAGO_INTENTO_ANULADO`). Prueba en `api/tests/integration/pagos.test.js` («el dinero tardío de un intento vencido…»).
- **ERR-27:** la máquina de estados acepta RECHAZADA/ANULADA → APROBADA solo con otra transacción de la misma referencia. Si el pedido ya tiene otro intento aprobado, el nuevo cobro queda `PAGO_DUPLICADO` (`REVISAR`) sin violar el índice. Pruebas unitarias (`wompi.test.js`) y de integración.
- **ERR-28:** al montarse el grupo `/consumidor` se lee la URL de arranque (`Linking.getInitialURL`) y se abre el pedido en curso (`app/src/pagos/useRetornoPagoEnFrio.js`). Prueba «arranque en frío…» en `app/__tests__/pedidos.test.js`.
- **ERR-29:** la primera ejecución de Jest, con una ruta provisional `src/app/pago.js` fuera de los grupos protegidos y la pantalla antigua del pedido, agotó el heap de Node. Se retiró la ruta (el retorno pasó a `consumidor/pago.js`) y en las tres ejecuciones siguientes no volvió a ocurrir. La causa exacta dentro de esa ruta no se reprodujo: queda como **NO VERIFICADO**. No se subieron los límites de memoria.

Verificación al cierre de AT-05-001: API 121 + 194, app 123/123, E2E 51/51 (CP-30 pasó en el reintento), banco 100/100 y lint de API y app sin errores.

## 5d. Errores del rediseño visual (AT-07-001, 10-dic)

- **ERR-30:** tras el rediseño, CP-29 (UI) falló porque `getByRole('button', { name: 'Volver' })` encontró dos controles: el
  botón atrás nuevo de la cabecera (48 × 48, antes «back» de 30 × 30) y el botón «Volver» de la pantalla de reporte. También
  era un problema real para el lector de pantalla (dos controles con el mismo nombre). El botón de la cabecera pasó a
  llamarse «Atrás» (`app/src/componentes/encabezado.js`); la prueba no se cambió. Siguiente ejecución: 52/52.
- **ERR-31 · PENDIENTE DE INVESTIGACIÓN (causa no determinada):** en la primera E2E tras el rediseño, la prueba de diseño
  volvió a la bienvenida tras la tercera recarga (`reabrirPedido`); la traza no muestra petición a `auth/yo` ni errores de
  consola, es decir, la sesión no se restauró. Pasó al reintentar y no se reprodujo en las cuatro ejecuciones completas
  siguientes (52/52). Hechos comprobados: en `SesionContext.js` hay dos ramas que terminan sin `auth/yo` (sesión vencida y
  fallo al preparar la copia local), y el rediseño no modificó `SesionContext.js`, `almacen.js` ni la base local. Ninguna de
  esas ramas está confirmada como causa: no hay evidencia suficiente. El efecto observado es seguro (pide entrar de nuevo,
  sin exponer datos). Siguiente paso: instrumentar la restauración de la sesión en las pruebas y repetir el recorrido de
  recargas hasta reproducirlo.
- **ERR-32:** una ejecución de las pruebas de la app dio 206/213 por tiempos agotados (30 s) en `sincronizacion.test.js` y
  `productos.test.js`, con las suites entre 7 y 10 veces más lentas de lo normal mientras el equipo tenía carga de otras
  aplicaciones. La repetición inmediata, sin cambios, dio 213/213 con tiempos normales. Se declara como inestable por
  entorno; no se subieron los tiempos límite.
- **ERR-33:** en una de las tres ejecuciones E2E, CP-05 fue inestable en la API (p95 606 ms frente a 500) y en la UI con 3G
  simulado (p95 6,0 s frente a 3 s). Ambas pasaron al reintentar; en la UI, 4 de las 5 mediciones del reintento estaban en
  1,1 s, como la línea base histórica (0,98–1,14 s). La ejecución siguiente, sin cambios, pasó sin reintentos (API 441 ms;
  UI 1,23 s). La medición de la API no depende de la app y las fuentes se cargan antes de activar el 3G simulado, así que el
  rediseño no interviene; coincide con la misma carga del equipo de ERR-32. Umbrales sin cambios.

- **ERR-34 (intento 2):** la nueva E2E «texto al 200 %» encontró recortes que el intento 1 no medía.

  **Primera ejecución:**
  - nombres cortados en la rejilla de 2 columnas;
  - «Pedidos» y «Mensajes» cortados en la barra inferior;
  - el título de la cabecera, tapado por el indicador de conexión;
  - la fila de cantidad y el botón de compra, fuera de la pantalla.

  **Ejecuciones siguientes, con la medición precisada para nombrar el elemento:**
  - los datos de la ficha, la tablilla grande del carrito y el total del pedido se salían por la derecha;
  - la flecha «Atrás», con su margen negativo, se salía 4 px por la izquierda.

  **Causa raíz:** varios `numberOfLines` y filas sin `flexWrap` pensados para un solo tamaño de letra.

  **Solución:**
  - quitar los límites de líneas y dejar que las filas bajen de línea;
  - añadir el hook `useEstrecho`, que reorganiza el catálogo, la barra inferior, el indicador, la línea de tiempo y la tablilla;
  - usar un título de cabecera propio;
  - quitar el margen negativo de la flecha.

  **Verificación:** la E2E exige 0 problemas y el resultado es 0 en las 4 pantallas. Las pruebas de componentes exigen que
  ningún texto bloquee el escalado.
- **ERR-35 (intento 2):** al añadir la tarjeta de pago aprobado, 4 pruebas CU-22 de `pedidos.test.js` (CP-18 y tres de
  AT-05-001) fallaron, porque `/Pago aprobado/` coincidía con dos textos (234/238).

  **Solución:** el título de la tarjeta pasó a «Pago en línea aprobado». CP-18 comprueba además la tarjeta por su `testID`
  y la prueba del pago rechazado comprueba que la tarjeta no aparece. No se quitó ninguna comprobación.

  **Verificación:** 238/238, y 239/239 con la prueba de `anchoUtil`.

Verificación al cierre del intento 1 de AT-07-001:

| Comprobación | Resultado |
|---|---|
| App | 213/213 |
| API | 132 + 204 |
| E2E | 52/52; 0 problemas de accesibilidad en las 9 pantallas del recorrido |
| Banco | 100/100 |
| Lint de API, app y E2E | Sin errores |
| `npm audit` de la app | Los mismos 22 avisos moderados de herramientas de prueba que antes del rediseño |

Verificación final del intento 2, sobre el código definitivo y después de `npm ci`:

| Comprobación | Resultado |
|---|---|
| App | 239/239; incluye las pruebas individuales de los 10 componentes base |
| API | 132 + 204 |
| E2E | 53/53 sin reintentos; 0 problemas de accesibilidad y 0 recortes al 200 % |
| Banco | 100/100 |
| Lint de API y app | Sin errores |
| `npm audit` | Los mismos 22 avisos moderados |
| ERR-31 | Sin cambios: no se reprodujo y sigue pendiente de investigación |

## 5e. Errores del rediseño de las 41 pantallas (AT-08-001, 10-dic)

- **ERR-31 · CORREGIDO (causa comprobada).** Se instrumentó la restauración de la sesión (`SesionContext.js`, tres avisos
  de consola sin datos personales) y se repitió el recorrido de recargas de `diseno.spec.js`, que lo reprodujo.
  - **Traza 1:** «copia local no disponible (Error: Failed to execute 'createSyncAccessHandle'… Access Handles cannot be
    created if there is another open Access Handle…)». En la web la base local vive en OPFS, que admite un solo «access
    handle» por archivo; tras recargar, el worker de la página anterior todavía no lo había soltado. Solo ocurre en la web.
  - **Primer intento de corrección (reintentar en la misma página): no funcionó.** La traza 2 mostró «Invalid VFS state» en
    todos los reintentos. Leyendo `expo-sqlite/web/worker.ts` (`maybeInitAsync`): tras el primer fallo el worker queda con
    `_sqlite3` creado y `_vfs` nulo, y ya no vuelve a intentarlo. Solo un worker nuevo, es decir, una recarga, lo recupera.
  - **Corrección (`app/src/local/baseLocal.js`, `abrirWeb`):** ante el bloqueo o el worker inutilizable, la app cierra la
    conexión a medias, espera (500 ms × n) y recarga la página, como mucho 3 veces seguidas (contador en `sessionStorage`).
    Si sigue ocupado (por ejemplo, otra pestaña con la app abierta) el error sube como antes y se pide entrar de nuevo, que
    es seguro. Cualquier otro error sube sin recargar.
  - **Verificación:**
    - 8 pruebas en `baseLocalWeb.test.js`;
    - 1 prueba de salida segura en `navegacion.test.js`;
    - `diseno.spec.js` pasó a la primera en la E2E completa.
  - **Aceptación:** el director la aceptó con el AUTORIZO de ORDER-C1 (12-dic), con estas cinco condiciones, cada una con
    su comprobación:

    | Condición del director | Comprobación |
    |---|---|
    | No genera ciclos infinitos de recarga | `baseLocalWeb.test.js`: «el ciclo termina» (3 recargas como máximo y la cuarta se rinde) y «sin sessionStorage no recarga nunca» |
    | No provoca pérdida de información pendiente de sincronización | «el ciclo termina»: `deleteDatabaseAsync` nunca se llama. `navegacion.test.js`, «sin copia local disponible…»: tras el fallo, la cola pendiente sigue (2 filas) |
    | No compromete la seguridad de las sesiones | `navegacion.test.js`, «sin copia local disponible…»: la sesión no se restaura, se borra del almacén seguro, no se llama a la API con ella y se pide entrar de nuevo. El aislamiento entre cuentas (SEG-05, `dueno_local`) sigue igual. El contador de `sessionStorage` solo guarda un número |
    | No modifica el comportamiento nativo de Android | `baseLocalWeb.test.js`, «en Android la recuperación no existe»: el mismo error en Android sigue el camino nativo cifrado, sin recargar ni usar `sessionStorage`. `abrirWeb` solo se llama con `Platform.OS === 'web'` |
    | Respeta el límite de reintentos y tiene una salida segura | «tras 3 recargas seguidas se rinde y el error sube» y «el ciclo termina» (esperas de 500, 1000 y 1500 ms). La salida segura es la anterior: pedir entrar de nuevo sin borrar datos (prueba de `navegacion.test.js`) |
  - **Garantías de la corrección:**
    - **Sin ciclos infinitos.** Las recargas automáticas se cuentan en `sessionStorage`, que sobrevive a la recarga de la
      misma pestaña, y no pasan de 3: esperas de 0,5 s, 1 s y 1,5 s. A la cuarta apertura fallida el contador se borra y
      el error sube sin recargar más. Sin `sessionStorage` no se recarga nunca, porque no se podrían contar las recargas.
      Lo comprueba la prueba «el ciclo termina».
    - **Sin pérdida de datos pendientes.** La recarga ocurre al abrir la base, antes de cualquier escritura de esa página.
      No borra la base ni la cola de operaciones sin señal (`deleteDatabaseAsync` no se llama, y está comprobado) ni las
      fotos encoladas. Esas operaciones siguen en OPFS y se envían al volver a abrir la base.
    - **Sin cierres de sesión innecesarios.** Antes de AT-08-001, este bloqueo pasajero cerraba la sesión siempre. Ahora la
      sesión se conserva si una de las recargas lo resuelve, que es el caso observado. Solo si las 3 fallan se aplica el
      comportamiento anterior: no se restaura la sesión y se pide entrar de nuevo. No se borran los datos locales, de
      modo que la misma cuenta los recupera al entrar.
  - **Limitaciones:**
    - **Solo en la web.** El APK usa SQLite nativo cifrado, sin OPFS ni este mecanismo.
    - **Varias pestañas.** Con dos pestañas abiertas a la vez, la segunda no puede abrir la base. Recarga 3 veces
      (unos 3 s) y pide entrar de nuevo. Es una restricción de OPFS, no un error de la app.
    - **Depende del interior de expo-sqlite.** Se basa en el comportamiento interno de su worker web (`maybeInitAsync`).
      Al actualizar `expo-sqlite` hay que revisar si se recupera solo y la recarga sobra.
    - **Sin medición de frecuencia.** Se ha observado en E2E, no en uso real. Su estabilidad queda en seguimiento: cada
      ejecución E2E deja el aviso `[base local] … se recarga (n/3)` en la consola si ocurre.
- **ERR-36:** CU-06 (`comunicacion.test.js`) no encontraba «Excelente» porque el rediseño mostraba el comentario entre
  comillas «“…”». Ahora el comentario se muestra literal, marcado con una franja de color a la izquierda.
- **ERR-37:** pruebas que dependían de textos que el rediseño cambió. Se adaptaron sin quitar comprobaciones:
  - `roles.spec.js` (nuevo): el pedido muestra el nombre corto «Rosa P.», y el buscador de usuarios devuelve varias «Rosa
    Prueba» de ejecuciones anteriores, así que se filtra por el correo de la ejecución;
  - CP-17 (`pedidos_comunicacion.spec.js:140`): «$ 95.000 /» pasó a ser el componente `Precio` («por bulto»), y la prueba
    busca ahora su etiqueta accesible `/^\$ 95\.000 por /`;
  - CA-11 (`comunicacion.test.js`): la barra ya no es un botón; se recorre con «Día anterior» y «Día siguiente» (ERR-38).
- **ERR-38:** la nueva E2E de las 41 pantallas (`roles.spec.js`, 412 px y texto al 200 %) encontró 64 problemas.
  - **412 px:** las 10 barras de «Mis ventas» eran botones de 35 px de ancho, por debajo de los 48 dp. El gráfico es ahora
    una sola zona táctil (el toque elige la barra más cercana) con dos botones de 48 dp, «Día/Mes anterior» y «siguiente»,
    y una lectura anunciada al lector de pantalla.
  - **Texto al 200 % (206 px de ancho útil):** se salían textos en la bienvenida, «Mis pedidos» (pastillas de `Opciones`),
    «Mis productos», «Publicar», «Reportes», «Revisar reporte», «Usuarios» y la ficha del usuario.
  - **Causa raíz común:** filas con una columna de texto `flex: 1` junto a un elemento fijo, sin `flexWrap` ni
    `minWidth: 0`, y pastillas, etiquetas y botones sin `maxWidth`.
  - **Solución:** patrón de tarjeta que se parte en dos líneas (`flexWrap` y texto con `flexBasis: medida.columnaTexto`),
    `maxWidth: '100%'` en `Opciones`, `EtiquetaEstado` y `BotonGrande`, y el ayudante `partible` para correos largos.
  - **Verificación:** 0 problemas en las 6 combinaciones (3 roles × 2 vistas).
- **ERR-39 · INESTABLE:** en una E2E completa, el primer intento de CP-04 agotó los 30 s esperando la última página de
  `/sync/pull`. La API respondió 200 a 5 páginas y la sexta no llegó a pedirse. No hubo recargas ni avisos de la base local
  (ERR-31 no interviene). Pasó al reintentar. Se relaciona con el volumen acumulado de la base E2E (6 páginas). Sin cambios
  en los tiempos límite; queda en observación.
- **ERR-33 (recurrencia):** en la misma ejecución, CP-05 (API) dio un p95 de 564 ms frente a 500 y pasó al reintentar.
  Umbral sin cambios.
- **ERR-41:** la comprobación automática de la revisión local (D2) daba «Docker sin cambios ajenos» como PASA aunque Docker
  no respondiera, porque comparaba dos listas vacías. Ahora exige que Docker responda antes y después. Se detectó al lanzar
  D2 con Docker Desktop apagado. Además, el recorrido automático prueba ahora también el pago pendiente.
- **ERR-42:** en D2 la API de la revisión local terminaba al arrancar con «Cannot find module
  'C:Users…aislar-red.cjs'». `NODE_OPTIONS` interpreta «\» como escape dentro de comillas. Las rutas de
  precarga van ahora con «/». Si el arranque falla, se muestra también el final del registro de la API (antes se borraba con
  la carpeta temporal y no se veía la causa).
- **ERR-43:** en el recorrido interactivo (D3) se vieron dos problemas:
  - **Simulador de pago:** se abría en la misma pestaña, y su botón «Cerrar y volver» no podía cerrarla. Ahora enlaza a la
    app local.
  - **Revisar reporte:** el resultado mostraba el código de la API («OCULTAR: …»). Ahora dice «Contenido ocultado. …».
- **ERR-44:** al cerrar la revisión sin Ctrl+C (proceso terminado), el contenedor quedaba vivo, lo previsto para D4, y
  también la carpeta temporal, que `--detener` no retiraba. Ahora la retira, solo si no hay ninguna revisión en marcha y solo
  las carpetas `agrotech-revision-*`. La API no quedó viva: `proteccion.cjs` la cerró al desaparecer el proceso principal.
- **ERR-45:** en el recorrido de pago rechazado del intento 2, «Volver a AgroTech» llevó a la bienvenida.
  - **Corrección del diagnóstico de ERR-43:** el simulador no se abre en la misma pestaña. `openAuthSessionAsync` de
    `expo-web-browser` lo abre en una ventana aparte y la pestaña de AgroTech sigue abierta.
  - **Causa:** el enlace abría la app en la ventana del pago. Esa segunda copia no podía abrir la base local del navegador
    (OPFS), que solo admite una pestaña a la vez. Agotó sus 3 recargas (ERR-31), no restauró la sesión y fue a la
    bienvenida. La consola lo registra: «se recarga (1/3)», «(2/3)», «(3/3)» y «no se restauró: copia local no
    disponible».
  - **Efecto lateral:** la salida segura borra la sesión guardada, que es común a las pestañas. La primera pestaña sigue
    funcionando, pero al recargarla pide entrar de nuevo. Es el comportamiento más prudente y no pierde la cola pendiente.
  - **Corrección:** el simulador ofrece «Cerrar y volver a AgroTech», que cierra la ventana del pago. Si el navegador no lo
    permite, explica que la cierre a mano. El enlace «Abrir AgroTech de nuevo» queda solo para quien ya cerró la app. D2
    comprueba el botón y el enlace (`revision/iniciar.js`), y `REVISION_LOCAL.md` lo explica en «Pago simulado» y en
    «Problemas frecuentes».
  - **Alcance:** solo la vista web de revisión. En Android el pago se abre en una pestaña del sistema y vuelve a la misma
    app por `agrotech://`.
- **ERR-46:** en el mismo recorrido, el pedido mostraba a la vez «Todavía no hay respuesta del pago» y la tarjeta «El pago
  no pasó».
  - **Causa:** la revisión sirve la app con `Cross-Origin-Opener-Policy: same-origin`, que la base local web necesita. Con
    esa cabecera, al abrir una ventana de otro origen el navegador corta la referencia: `popupWindow.closed` es verdadero
    desde el primer segundo. `openAuthSessionAsync` lo toma como «cerrada» y la app verifica antes de que el usuario
    decida. La API respondió `PENDIENTE` con `SIN_TRANSACCION` (petición capturada en el navegador). Después llegó el
    evento firmado, el tiempo real recargó el pedido y la tarjeta pasó a «rechazado», pero el aviso se quedó.
  - **Riesgo también en Android:** el evento de Wompi puede llegar justo después de la consulta.
  - **Corrección (`PedidoConsumidor.js`):**
    - si la verificación dice «pendiente» pero el pedido que devuelve el servidor ya tiene el resultado, se muestra ese
      resultado;
    - si el resultado llega más tarde (tiempo real, deslizar o volver a la pantalla), el aviso «pendiente» se sustituye;
    - solo con datos recién traídos de la API, nunca con la copia local, y sin pisar los avisos de otras acciones.
    La app sigue sin decidir el pago: muestra lo que dice el servidor.
  - **Pruebas:** dos nuevas en `pedidos.test.js` (resultado tardío por tiempo real y resultado ya disponible al recargar).
    La segunda falló antes de la corrección por el motivo esperado (seguía «pendiente»). La primera falló entonces por
    otro motivo: usaba una función que esta versión de la biblioteca de pruebas no tiene. Se reescribió con el aviso de
    tiempo real y pasa con la corrección, pero no se llegó a ver fallar por el aviso: queda declarado.
- **ERR-40:** revisando una a una las capturas definitivas aparecieron defectos que la E2E no mide, porque no son recortes
  ni controles sin nombre:
  - **«Solicitudes de supresión»:** el título quedaba tapado por el indicador de conexión, incluso con letra normal. La
    pantalla pasó a llamarse «Supresión de datos», como su mosaico en el panel.
  - **Avisos:** la API envía los títulos con emojis («📦 Pedido entregado») y un punto doble cuando la frase termina en un
    nombre abreviado («Rosa P..»). La app los muestra sin emojis y con un solo punto (`textoDeAviso`).
  - **Bitácora:** mostraba los códigos de la API en mayúsculas (`INICIO_SESION`, `EXITOSO`). Ahora los muestra en palabras,
    con tildes: «Inicio de sesión», «Moderación: ocultar» (`textoDeCodigo`). CP-30 (UI) se adaptó a ese texto; la
    comprobación del código sigue en la API.
  - **Texto al 200 %:** el título de «Mis productos» se partía a media palabra («producto/s»), y la tarjeta en fila dejaba la
    foto con un hueco a la derecha. Con poco ancho, el título baja al tamaño de cuerpo y la tarjeta se apila (`useEstrecho`).
  - **Pantallas de inicio:** el título tocaba el borde izquierdo; la cabecera deja ahora el margen del contenido.
  - **Pendiente fuera del alcance (la API no está autorizada en este paquete):** quitar los emojis y el punto doble en el
    origen (`notificaciones.service.js`), porque las notificaciones del sistema del teléfono los siguen mostrando. Además,
    la «Fecha límite» de «Supresión de datos» se muestra en formato ISO («2026-12-25»), distinto de las demás fechas; queda
    como observación para la revisión del director.

Verificación de AT-08-001 sobre el código final:

| Comprobación | Resultado |
|---|---|
| App | 270/270 (incluidas las 9 pruebas de ERR-31, las 2 de ERR-46 y las 7 de `textosApi.test.js`); 0 infracciones de estilo |
| API | 132 + 204 (sin cambios en `api/` durante el paquete) |
| E2E | Ejecución final, 12-dic: 59/59 sin reintentos; 0 problemas en las 41 pantallas, en las 2 vistas. En una anterior, CP-05 (ERR-33) y CP-04 (ERR-39) pasaron al reintentar |
| Banco | 100/100 |
| Lint de app, API y E2E | Sin errores |
| `npm audit` de la app | Los mismos 22 avisos moderados |
| Revisión local (`--comprobar`) | 14/14: pagos simulados aprobado, rechazado y pendiente con el botón «Cerrar y volver a AgroTech», sin exposición en la red y Docker sin cambios ajenos |
| Validación interactiva (intento 2) | 19 recorridos de los tres roles, 19 PASA, con 28 capturas: compra, venta, pagos aprobado, rechazado y pendiente con vuelta a AgroTech, chat, avisos, perfil, privacidad, moderación, verificación y bitácora |

### Pendientes para el siguiente paquete autorizado (decisión del director, 12-dic)

Fuera del alcance de AT-08-001; no se han tocado:

1. **Notificaciones desde la API:** eliminar los emojis y el punto doble («Rosa P..») en el origen
   (`api/src/modules/notificaciones/notificaciones.service.js`), para que las notificaciones del sistema del teléfono salgan
   limpias. Después, `textoDeAviso` en la app queda como defensa para los avisos antiguos.
2. **Fechas con formato uniforme en la app:** por ejemplo, la «Fecha límite» de «Supresión de datos» sale en ISO
   («2026-12-25»), distinta de «04/12 22:35». Hay que revisar todas las fechas que llegan de la API sin pasar por `formato.js`.
3. **Seguimiento de ERR-31:** contar los avisos `[base local] … se recarga` en las próximas E2E y en la revisión del director,
   y revisar el mecanismo al actualizar `expo-sqlite`.
4. **Verificaciones nativas en Android (actividad 14, APK en un dispositivo):** escalado del texto del sistema, SQLite cifrado,
   enlaces profundos del retorno de pago, notificaciones push y objetivos táctiles en un teléfono real.

Observación añadida tras la validación interactiva del intento 2, pendiente de que el director decida si entra en el
siguiente paquete:

5. **ERR-47, textos menores:**
   - concordancia de número en las etiquetas accesibles: `app/src/app/productor/ventas.js` y la ficha de usuario del
     administrador;
   - códigos de la bitácora que `textoDeCodigo` no traduce: el campo «vereda o dirección» y el género de «Pago: aprobado o
     rechazado».
   No se corrigió en AT-08-001 porque apareció después de la regresión final, y corregirlo obligaba a repetirla.

## 5f. Preparación para producción (AT-11-001, 14-dic)

| ID | Fecha | Origen | Descripción | Severidad | Estado |
|---|---|---|---|---|---|
| ERR-52 | 14-dic | Revisión del driver de fotos para un almacenamiento compatible con S3 (AT-11-001) | Con `FOTOS_DRIVER=s3`, **la foto de perfil fallaba siempre con 503**: el driver solo aceptaba claves `productos/…`, y la plantilla de AWS solo daba lectura pública y permiso de escritura a `productos/*`. En local (driver de disco) no se notaba | Media | Corregido: el driver acepta `productos/` y `perfiles/` (`fotos-s3.js`), y la política del bucket y el rol IAM incluyen `perfiles/*` (`infra/agrotech.yaml`). Prueba `ERR-52` en `fotos-s3.test.js` |
| ERR-53 | 14-dic | Revisión de la configuración de producción (AT-11-001) | El remitente de serie del correo, `no-responder@agrotech.co`, es de un dominio que AgroTech no controla. En producción los avisos fallarían SPF o DKIM, o suplantarían a un tercero, y los perfiles de `eas.json` apuntaban a `api.agrotech.co` y `api-piloto.agrotech.co` | Media | Corregido: en producción `CORREO_REMITENTE` es obligatoria (`validarRemitente`, con pruebas en `produccion.test.js` y `arranque-produccion.test.js`); `eas.json` usa marcadores `*.reemplazar.invalid` (RFC 2606) |

- **ERR-47 · CORREGIDO.**
  - **Pedidos:** las etiquetas accesibles usan `cantidadDePedidos` («1 pedido», «2 pedidos») en `ventas.js` y en la ficha de usuario del administrador.
  - **Bitácora:**
    - `textoDeCodigo` traduce `PAGO_APROBADA`, `PAGO_RECHAZADA`, `PAGO_ANULADA`, `PAGO_ERROR` y `PAGO_PENDIENTE` con el género correcto («Pago aprobado»);
    - la lista de campos de `PERFIL_ACTUALIZADO` se traduce («vereda o dirección», «teléfono»);
    - la API ya no corta un nombre de campo a mitad (`resumenCampos`).
  - **Pruebas:** `textosApi.test.js` en la app y `produccion.test.js` en la API.
- **Respaldo de las fotos de perfil y de reporte · CORREGIDO.** Con una URL rota, la foto de perfil y la del reporte que revisa el administrador quedaban en blanco. Ahora usan `FotoConRespaldo`, con el mismo patrón que `FotoProducto`: muestran las iniciales o un aviso y lo anuncian a los lectores de pantalla. Hay 3 pruebas en `fotoProducto.test.js`.
- **ERR-31 · en vigilancia.**
  - En la ejecución E2E de AT-11-001 (67/67 sin reintentos) hubo 0 avisos `[base local] … se recarga`.
  - Se sigue contando en el teléfono físico (APK).

## 5g. Demostración con Expo Go (AT-15-002, 15-dic)

| ID | Causa raíz | Solución | Verificación |
|---|---|---|---|
| ERR-56 | La app decidía si corría en Expo Go con `Constants.executionEnvironment === 'storeClient'`. En el teléfono (SDK 58) ese valor no identificó Expo Go: la app siguió como el APK, intentó abrir la base cifrada con SQLCipher (que Expo Go no trae) y la bloqueó con fallo cerrado. Las pruebas no lo detectaron porque simulaban ese mismo valor | `app/src/entorno/modo.js` usa `isRunningInExpoGo()` del paquete `expo`, que comprueba el módulo nativo propio de Expo Go. Como `jest-expo` simula ese módulo, `jest.setup.js` lo fija a falso y las pruebas activan Expo Go con `global.__expoGo` | `expoGo.test.js`: el valor de `executionEnvironment` ya no basta. App 293/293. En el teléfono: «Ya entra» (director) |
| ERR-57 | Los títulos de las notificaciones locales copiaban los del servidor, que llevan emojis | Títulos sin emojis | `estilo.test.js` en verde |
| ERR-58 | El evento `pago_actualizado` lleva el estado del intento de pago (`APROBADA`), no el del pedido (`APROBADO`). La app no usa ese campo: solo recarga el pedido | La comprobación espera el valor del contrato real | `comprobar.json`: 21/21 |
| ERR-59 | `--detener` solo miraba los puertos en 127.0.0.1, pero con Expo Go la API escucha en la IP privada | También comprueba la API, el simulador y Metro en las IP privadas | Parada ejecutada sin cambios ajenos |
| ERR-60 | La guía mostraba una ruta relativa | La guía usa la ruta completa | Arranque del director |
| ERR-61 | En Windows, cerrar la ventana llega a Node como SIGHUP, que `iniciar.js` no atendía: el proceso terminó sin limpiar | `iniciar.js` atiende SIGHUP con una limpieza rápida y síncrona. Además, el arranque retira los restos de una ejecución anterior (contenedor etiquetado y carpetas temporales), solo si no hay ninguna revisión viva en 127.0.0.1 ni en las IP privadas | Restos retirados con `--detener`; `comprobar.json` 21/21 con el código nuevo. El cierre de la ventana no se repitió de forma automática |

## 5h. Estabilización con Expo Go (AT-15-005)

| Código | Causa | Corrección |
|---|---|---|
| ERR-62 | El ajuste de teclado solo se activaba en iOS y faltaba en pantallas con formularios | Ajuste común y zona reutilizable en Android e iOS |
| ERR-63 | La parte multipart con URI de React Native no era serializable por expo/fetch | File en móvil, Blob en web y diagnóstico de archivo ausente antes de la petición |
| ERR-64 | La demo ponía PostgreSQL y fotos en almacenamiento efímero | Volumen etiquetado y fotos locales en el modo persistente. El reinicio de datos es explícito |

## 6. Lecciones (para el RSGR)

- Una versión nueva de la API debe poder arrancar sobre la base de la versión anterior: las migraciones pendientes se aplican solas o el arranque lo dice claramente.
- Las configuraciones que dependen de la red del equipo (IP) deben detectarse solas en desarrollo.
- Expo Go obliga a seguir el SDK más reciente: cada actualización se valida con la suite completa (unitarias, sistema y banco), porque cambia comportamientos por defecto (ERR-03).
- Los errores de conexión deben decir a qué dirección se intentó llegar y qué revisar.
- Una detección del entorno simulada en las pruebas no demuestra nada sobre el dispositivo: se usa la API oficial del
  fabricante y se comprueba en el teléfono real (ERR-56).
