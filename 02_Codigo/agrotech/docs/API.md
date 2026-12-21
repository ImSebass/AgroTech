# Contrato de la API REST · v1

Base: `/api/v1` · JSON UTF-8 · Errores: `{ "error": { "codigo", "mensaje", "detalles?" } }` (ver [CONTRIBUTING](CONTRIBUTING.md#errores-de-la-api)).
Autenticación: cabecera `Authorization: Bearer <token>` en las rutas marcadas con JWT.

## Índice

| Método y ruta | Acceso | CU · RF | Fase | Estado |
|---|---|---|---|---|
| `GET /salud` | Pública | RNF-07 | 1 | Implementada |
| `POST /auth/registro` | Pública | CU-01 · RF-01 | 2 | Implementada |
| `POST /auth/sesion` | Pública | CU-21 · RF-01 | 2 | Implementada |
| `GET /auth/yo` | JWT | CU-21 | 2 | Implementada |
| `GET /productos` | JWT | CU-03 · RF-03 | 3 | Implementada |
| `GET /productos/mios` | JWT · productor | CU-02, CU-10 | 3 | Implementada |
| `GET /productos/{id}` | JWT | CU-03 | 3 | Implementada |
| `POST /productos` | JWT · productor | CU-02 · RF-02 | 3 | Implementada |
| `PATCH /productos/{id}` | JWT · productor dueño | CU-10 · RF-10a | 3 | Implementada |
| `POST /pedidos` | JWT · consumidor | CU-04 · RF-04 | 4 | Implementada |
| `GET /pedidos` | JWT | CU-13, CU-15 · RF-13, RF-15a | 4 | Implementada |
| `GET /pedidos/{id}` | JWT · partes del pedido | CU-13, CU-15 | 4 | Implementada |
| `PATCH /pedidos/{id}/estado` | JWT · productor del pedido | CU-13 · RF-13 | 4 | Implementada |
| `POST /pedidos/{id}/pago` | JWT · consumidor del pedido | CU-22 · RF-21 | 4 | Implementada |
| `PATCH /pedidos/{id}/pago` | JWT · consumidor del pedido | CU-22 A1 | 4 | Implementada |
| `POST /pagos/wompi/eventos` | Firma Wompi (checksum) | CU-22 · RF-21 | 4 | Implementada ([ADR-001](decisiones/ADR-001-pasarela-de-pago.md)) |
| `GET /pagos/retorno` | Pública | CU-22 | 4 | Implementada |
| `POST /sync/push` | JWT | CU-17 · RF-17 | 5 | Implementada |
| `GET /pedidos/{id}/mensajes`, `POST /pedidos/{id}/mensajes` | JWT · partes | CU-05 · RF-05 | 6 | Implementada |
| `POST /pedidos/{id}/mensajes/leidos`, `GET /mensajes` | JWT | CU-05 | 6 | Implementada |
| `POST /pedidos/{id}/calificacion` | JWT · consumidor del pedido | CU-06 · RF-06 | 6 | Implementada |
| `GET /productores/{id}/calificaciones` | JWT | CU-06 paso 4 | 6 | Implementada |
| `GET /ventas` | JWT · productor | CU-07 · RF-07 | 6 | Implementada |
| `POST /dispositivos`, `DELETE /dispositivos/{token}` | JWT | CU-16 · RF-16a | 6 | Implementada |
| `POST /dispositivos/baja` | Pública (token del teléfono) | CU-16 · O-1 | 6 | Implementada (AT-05-002) |
| `POST /pagos/pedidos/{id}/verificar` | JWT · consumidor del pedido | CU-22 | 4 | Implementada (AT-05-001) |
| `WS /ws` | JWT (primer mensaje) | CU-04, 05, 13 (tiempo real) | 6 | Implementada |
| `GET /sync/pull` | JWT | CU-17 · RF-17 | 5 | Implementada |

---

## POST /auth/registro · CU-01

**Cuerpo**

| Campo | Tipo | Regla |
|---|---|---|
| `nombres`, `apellidos` | string | 2–80 caracteres, solo letras, espacios, `'`, `.`, `-` |
| `correo` | string | Formato de correo, ≤ 120; se guarda en minúsculas; único |
| `telefono` | string | Celular colombiano `3XXXXXXXXX`; acepta espacios, guiones y `+57`; único |
| `contrasena` | string | 8–72 bytes, al menos una letra y un número |
| `rol` | string | `PRODUCTOR` o `CONSUMIDOR` |
| `municipio` | string | Uno de los 40 municipios de Norte de Santander (tolera tildes/mayúsculas) |
| `veredaDireccion` | string? | ≤ 150 |
| `aceptaTratamientoDatos` | boolean | Debe ser `true` (Ley 1581 de 2012) |

**Efectos (una transacción):** `usuario` (hash Bcrypt costo 12) + `autorizacion_datos` (versión del aviso, canal `APP`) + `bitacora` (`REGISTRO/EXITOSO`).

**Respuestas**

| HTTP | Código | Caso |
|---|---|---|
| 201 | — | `{ token, tipo: "Bearer", expiraEn, usuario }` (la sesión queda abierta) |
| 400 | `DATOS_INVALIDOS` | `detalles.campos = { campo: mensaje }` (A2, A3) |
| 409 | `CUENTA_EXISTENTE` | `detalles.campo = "correo" \| "telefono"` (A1) |

## POST /auth/sesion · CU-21

**Cuerpo:** `{ "identificador": "<correo o celular>", "contrasena": "..." }`

| HTTP | Código | Caso |
|---|---|---|
| 200 | — | `{ token, tipo, expiraEn, usuario }`; reinicia intentos fallidos |
| 401 | `CREDENCIALES_INVALIDAS` | Mismo mensaje si el usuario no existe o la contraseña es errada (A1) |
| 423 | `CUENTA_BLOQUEADA` | Quinto intento fallido o bloqueo vigente; `detalles.bloqueadoHasta` (ISO 8601) |
| 403 | `CUENTA_SUSPENDIDA` | Solo se informa si la contraseña es correcta (A2) |

**Política de bloqueo:** 5 intentos fallidos consecutivos → `bloqueado_hasta = now() + 15 min` (actualización atómica en SQL). Durante el bloqueo no se evalúa la contraseña. Bitácora: `INICIO_SESION/{EXITOSO|FALLIDO|BLOQUEADO|RECHAZADO}`, `BLOQUEO_CUENTA/EXITOSO`.

## GET /auth/yo · JWT

| HTTP | Código | Caso |
|---|---|---|
| 200 | — | `{ usuario }` |
| 401 | `NO_AUTENTICADO` | Sin token, token alterado o firmado con otro secreto |
| 401 | `SESION_EXPIRADA` | Token vencido o cuenta ya no activa |

## Token JWT

| Atributo | Valor |
|---|---|
| Algoritmo | HS256 con `JWT_SECRETO` (≥ 32 caracteres) |
| Contenido | `sub` = id del usuario, `rol`, `iss = agrotech-api`, `aud = agrotech-app`, `exp` |
| Vigencia | `JWT_EXPIRA_EN` (7 días): el usuario rural no depende de la red cada vez que abre la app |
| Almacenamiento en el teléfono | `expo-secure-store` (Android Keystore), nunca en SQLite |

---

## Producto (representación pública)

```json
{
  "id": "uuid", "nombre": "Papa pastusa", "descripcion": "…", "categoria": "TUBERCULOS",
  "precio": 85000, "unidad": "bulto", "stock": 20, "estado": "ACTIVA", "municipio": "Pamplonita", "version": 1,
  "fotoUrl": "https://…/productos/<idProductor>/<id>.jpg", "miniaturaUrl": "https://…/<id>_min.jpg",
  "fechaPublicacion": "ISO 8601", "actualizadoEn": "ISO 8601",
  "productor": { "id": "uuid", "nombre": "Rosa P.", "verificado": false, "calificacion": { "promedio": null, "total": 0 } }
}
```

- `precio`: pesos enteros (50 – 50.000.000). `stock`: hasta 2 decimales.
- `categoria`: `TUBERCULOS`, `HORTALIZAS`, `FRUTAS`, `GRANOS`, `CAFE_CACAO`, `PLATANO`, `LACTEOS_HUEVOS`, `OTROS`.
- `unidad`: `kg`, `libra`, `arroba`, `bulto`, `canastilla`, `unidad`, `docena`, `litro` (CHECK en la migración 002).
- Del productor solo se expone nombre e inicial del apellido (RNF-05).

## POST /productos · CU-02

`multipart/form-data` con tres partes:

| Parte | Regla |
|---|---|
| `foto` | JPEG ≤ 300 KB (RNF-09); la app la envía a 1024 px |
| `miniatura` | JPEG ≤ 40 KB; la app la envía a 320 px. 20 miniaturas ≈ 400 KB → primera página ≤ 500 KB |
| `datos` | JSON: `id` (UUID generado en el teléfono, opcional), `nombre`, `descripcion?`, `categoria`, `unidad`, `precio`, `stock` (> 0), `municipio` |

| HTTP | Código | Caso |
|---|---|---|
| 201 | — | `{ producto }` publicado en estado `ACTIVA` |
| 200 | — | Reintento con el mismo `id` del mismo productor: devuelve el existente sin duplicar (cola sin conexión, CU-17) |
| 400 | `DATOS_INVALIDOS` | `detalles.campos` (A2: sin foto, precio o cantidad inválidos) |
| 409 | `ID_EN_USO` | El `id` pertenece a otro productor |
| 413 | `FOTO_MUY_GRANDE` | Foto > 300 KB |
| 503 | `NO_DISPONIBLE` | El almacenamiento de fotos (S3) no respondió; no queda nada guardado y la cola de la app reintenta (5xx) |

Las fotos se guardan como `productos/<idProductor>/<id>.jpg` y `<id>_min.jpg`; si la subida o la inserción fallan se borran.

| Driver (`FOTOS_DRIVER`) | Dónde quedan | `fotoUrl` / `miniaturaUrl` |
|---|---|---|
| `local` (desarrollo) | Disco de la API, servido en `/fotos` | `FOTOS_URL_BASE` o `http(s)://<host de la petición>/fotos/…` |
| `s3` (AWS, AGRO-16) | Bucket `agrotech-imagenes-…`, cifrado, caché inmutable de 30 días | `FOTOS_URL_BASE` o `https://<bucket>.s3.<región>.amazonaws.com/…`; el teléfono descarga directo del bucket |

## PATCH /productos/{id} · CU-10 / RF-10a

Cuerpo: `{ "precio"?: entero, "stock"?: ≥ 0, "version": entero }` (al menos uno de precio o stock).

| HTTP | Código | Caso |
|---|---|---|
| 200 | — | `{ producto }` con `version + 1`. `stock = 0` → `AGOTADA` (A3); `stock > 0` sobre `AGOTADA` → `ACTIVA` |
| 409 | `CONFLICTO_VERSION` | La versión no coincide; `detalles.producto` trae la vigente (CP-17) |
| 404 | `NO_ENCONTRADO` | No existe o no es del productor (no se revela cuál) |

Los pedidos ya creados conservan el precio pactado en `detalle_pedido` (CA-13).

## GET /productos · CU-03

Parámetros: `municipio`, `categoria`, `precioMin`, `precioMax`, `pagina` (≥ 1), `tamano` (1–50, por defecto 20).
Solo publicaciones `ACTIVA` con `stock > 0` de cuentas activas, de la más reciente a la más antigua.

Respuesta: `{ productos: [...], pagina, tamano, total, hayMas }`.

## GET /productos/{id} y GET /productos/mios

- `/{id}`: cualquier usuario ve `ACTIVA` y `AGOTADA`; `PAUSADA` e `INACTIVA` solo su dueño.
- `/mios`: todas las publicaciones del productor salvo las retiradas, de la más recién modificada a la más antigua.

---

## Pedido (representación pública)

```json
{
  "id": "uuid", "clave": "uuid", "estado": "PENDIENTE",
  "metodoPago": "EN_LINEA", "estadoPago": "PENDIENTE",
  "total": 170000, "puntoEntrega": "Parque principal", "franjaEntrega": "Mañana",
  "motivoCancelacion": null, "fecha": "ISO-8601", "actualizadoEn": "ISO-8601", "version": 1,
  "consumidor": { "id": "uuid", "nombre": "Andrés C." },
  "productor": { "id": "uuid", "nombre": "Rosa P.", "municipio": "Pamplonita" },
  "items": [{ "idProducto": "uuid", "nombre": "Papa pastusa", "unidad": "bulto", "cantidad": 2, "precioUnitario": 85000, "subtotal": 170000 }]
}
```

- `estado`: `PENDIENTE → ACEPTADO → EN_CAMINO → ENTREGADO`, o `CANCELADO` (transiciones validadas también por trigger en la BD).
- `estadoPago`: `NO_APLICA` (contra entrega), `PENDIENTE`, `APROBADO`, `RECHAZADO`, `ANULADO`.
- `GET /pedidos/{id}` agrega `historial` (`[{ estadoAnterior, estadoNuevo, fecha }]`) y `pago` (último intento o `null`).

## POST /pedidos · CU-04

Cabecera obligatoria `Idempotency-Key: <uuid>` (la genera el carrito y se conserva hasta que el pedido se confirma, RNF-10).

Cuerpo: `{ "items": [{ "idProducto", "cantidad" }], "puntoEntrega", "franjaEntrega": "MANANA"|"TARDE", "metodoPago"?: "CONTRA_ENTREGA"|"EN_LINEA" }`.

- Se crea **un pedido por productor** (CU-04 A3) en una sola transacción.
- Productos bloqueados con `SELECT … ORDER BY id FOR UPDATE`; el stock se descuenta en la misma transacción (CP-07).
- Precio pactado = precio vigente al confirmar (`detalle_pedido.precio_unitario`, CA-13).

| HTTP | Código | Caso |
|---|---|---|
| 201 | — | `{ clave, pedidos: [...] }` creados |
| 200 | — | Reintento con la misma clave del mismo consumidor: devuelve los mismos pedidos (CP-16) |
| 400 | `DATOS_INVALIDOS` | Falta la clave o no es UUID; ítems, punto o franja inválidos |
| 409 | `STOCK_INSUFICIENTE` | `detalles.productos: [{ idProducto, nombre, disponible, solicitado }]` |
| 409 | `CLAVE_EN_USO` | La clave pertenece a otro usuario |

## GET /pedidos

Parámetro `estado`: `activos` (por defecto: `PENDIENTE`, `ACEPTADO`, `EN_CAMINO`) o `todos`. Devuelve `{ pedidos }` del consumidor o del productor según el rol, del más reciente al más antiguo.

## PATCH /pedidos/{id}/estado · CU-13

Cuerpo: `{ "estado": "ACEPTADO"|"EN_CAMINO"|"ENTREGADO"|"CANCELADO", "version", "motivo"? }`.

| HTTP | Código | Caso |
|---|---|---|
| 200 | — | `{ pedido }` con `version + 1`; se registra en `historial_estado` y se emite `pedido.estado` |
| 400 | `DATOS_INVALIDOS` | `CANCELADO` sin `motivo` |
| 409 | `CONFLICTO_VERSION` | Otro cambio se adelantó |
| 409 | `PAGO_NO_APROBADO` | Aceptar un pedido `EN_LINEA` sin pago `APROBADO` (RF-21) |
| 409 | `TRANSICION_NO_PERMITIDA` | Salto de estado inválido; el productor solo rechaza pedidos `PENDIENTE` |
| 404 | `NO_ENCONTRADO` | No existe o no es del productor |

Rechazar (`CANCELADO`) devuelve el stock a las publicaciones. Un proceso horario cancela los `PENDIENTE` con más de `HORAS_CANCELACION` (48 h) y también devuelve el stock.

## POST /pedidos/{id}/pago · CU-22

Sin cuerpo: el monto **siempre** se calcula en el servidor (`total × 100` centavos).

| HTTP | Código | Caso |
|---|---|---|
| 201 | — | `{ pago: { referencia, estado }, urlCheckout }` firmado con `SHA256(referencia + centavos + "COP" + secretoIntegridad)` |
| 200 | — | Ya existía un intento vigente: se reutiliza |
| 409 | `METODO_CONTRA_ENTREGA` · `PEDIDO_NO_PENDIENTE` · `PAGO_YA_APROBADO` | No corresponde pagar |
| 503 | `PASARELA_NO_CONFIGURADA` | Faltan las llaves `WOMPI_*` |

La app abre `urlCheckout` en el navegador del sistema y, al volver, consulta `GET /pedidos/{id}`. La redirección no decide nada.

## PATCH /pedidos/{id}/pago · CU-22 A1

Cuerpo: `{ "metodoPago": "CONTRA_ENTREGA" }`. Devuelve el detalle del pedido con `estadoPago = NO_APLICA`. `409 PAGO_EN_CURSO` si hay un intento de menos de 30 min.

## POST /pagos/wompi/eventos · webhook

Evento `transaction.updated` de Wompi. Se verifica `checksum = SHA256(valores de signature.properties + timestamp + secretoEventos)` con comparación en tiempo constante y el `environment` configurado.

| Resultado (`200 { resultado }`) | Significado |
|---|---|
| `ACTUALIZADO` | Estado del pago y del pedido actualizados |
| `REPETIDO` / `SIN_CAMBIO` | Evento ya procesado (idempotente) |
| `MONTO_DISTINTO` | El monto no coincide: se registra en bitácora y no se aprueba |
| `IGNORADO` | Referencia ajena a AgroTech u otro tipo de evento |

`401 FIRMA_INVALIDA`: checksum o ambiente incorrecto.

## GET /pagos/retorno

Pública (es la `redirect-url` del checkout de Wompi). `302` hacia `WOMPI_RETORNO_APP` (por defecto `agrotech://consumidor/pago`) con `?id=<transacción>` si Wompi lo envía: devuelve al usuario a la app. **Informativo:** la redirección no aprueba nada; la app consulta después `POST /pagos/pedidos/{id}/verificar`.

### Enlace de la app `agrotech://consumidor/pago`

La app abre la pantalla de resultado del pago del consumidor con el pedido guardado al iniciar el checkout (meta local `pago_en_curso`, que se borra al cerrar sesión) y llama a `verificar` con el `id` recibido. Un `id` que no pertenece a ese pedido no cambia nada (`409 TRANSACCION_AJENA`).

## POST /pagos/pedidos/{id}/verificar · consulta activa (AT-05-001)

JWT · consumidor dueño del pedido. Cuerpo opcional `{ idTransaccion }` (el `id` del retorno; solo sirve para buscar la transacción en Wompi: su referencia, monto y moneda se comprueban en el servidor).

| HTTP | Respuesta / código | Caso |
|---|---|---|
| 200 | `{ pago, estadoPago, metodoPago, consultado: true, resultado }` | Se consultó Wompi y se aplicó el estado con las mismas reglas del webhook (idempotente) |
| 200 | `{ …, consultado: false, motivo }` | `SIN_TRANSACCION`, `ESTADO_FINAL`, `CONSULTA_RECIENTE` (pausa por pedido) o `WOMPI_NO_DISPONIBLE` |
| 400 | `DATOS_INVALIDOS` | `idTransaccion` con formato inválido |
| 404 | `NO_ENCONTRADO` | El pedido no es del usuario o no tiene intentos de pago |
| 409 | `TRANSACCION_AJENA` | La transacción no corresponde a este pedido |
| 429 | `DEMASIADAS_PETICIONES` | Límite propio `LIMITE_PAGOS_VERIFICAR` por IP (AT-05-002), además de la pausa por pedido |

La app nunca decide por sí sola que un pago fue aprobado: solo muestra lo que devuelve el servidor.

---

## Sincronización sin conexión (CU-17 · RF-17)

La app guarda una copia local (SQLite) y una cola de operaciones. Al volver la señal: 1) envía la cola en orden cronológico,
2) descarga lo cambiado desde su última marca. Las publicaciones con foto (CU-02) **no** pasan por `/sync/push`:
van a `POST /productos`, que ya es idempotente por el `id` generado en el teléfono.

## POST /sync/push

Cuerpo: `{ "operaciones": [{ "idOperacion": uuid, "tipo": "PRODUCTO.EDITAR", "idEntidad": uuid, "datos": {…}, "creadoEn": ISO }] }` (1–50).

| `tipo` | Rol | `datos` | Equivale a |
|---|---|---|---|
| `PRODUCTO.EDITAR` | Productor | `{ precio?, stock?, version }` | `PATCH /productos/{id}` |
| `MENSAJE.CREAR` | Partes del pedido | `{ idPedido, contenido }` · `idEntidad` = id del mensaje | `POST /pedidos/{id}/mensajes` |
| `CALIFICACION.CREAR` | Consumidor | `{ puntuacion, comentario? }` · `idEntidad` = id del pedido | `POST /pedidos/{id}/calificacion` |

Respuesta `200 { resultados: [{ idOperacion, resultado, producto?, error? }] }`, en el mismo orden:

| `resultado` | Significado | La app |
|---|---|---|
| `PUBLICADO` | Aplicada; trae la entidad vigente | Sale de la cola y actualiza la copia |
| `YA_APLICADA` | Reenvío de una operación ya aplicada (se perdió la respuesta) | Igual que `PUBLICADO` |
| `CON_ERROR` | Rechazo de negocio (`DATOS_INVALIDOS`, `NO_ENCONTRADO`, `SIN_PERMISO`, `CONFLICTO_VERSION` con `detalles.producto`) | Queda "Con error"; en conflicto prevalece el servidor (A2) |
| `REINTENTAR` | Error temporal del servidor | Vuelve a "Pendiente" |

- Cada operación corre en su propia transacción con bloqueo por `idOperacion`; el resultado se registra en `operacion_sync` (depuración a los 30 días).
- `400 DATOS_INVALIDOS` solo si el lote está mal formado (vacío, > 50, `idOperacion` inválido o repetido).

## GET /sync/pull

Parámetros: `desde` (ISO; marca anterior) y `despuesDe` (cursor). Respuesta:

```json
{ "servidorEn": "ISO", "completa": false, "productos": [...], "hayMas": false,
  "siguiente": null, "retirados": ["uuid"], "pedidos": [...] }
```

- Sin `desde`: copia completa (`completa: true`) del catálogo visible + publicaciones propias + últimos 100 pedidos.
- Con `desde`: lo cambiado después de `desde − 2 min` (solapamiento para transacciones que confirmaron tarde); `retirados` = ids que ya no deben estar en la copia.
- Productos paginados de a 500 por cursor exacto `(actualizado_en, id)` con microsegundos (`siguiente: { desde, despuesDe }`); pedidos y retirados solo en la primera página.
- La app guarda `servidorEn` de la primera página como nueva marca.

---

## Chat por pedido (CU-05 · RF-05)

Mensaje: `{ id, idPedido, idEmisor, contenido, fecha, leido, leidoEn }`. Solo las partes del pedido (404 para los demás).

| Ruta | Detalle |
|---|---|
| `GET /pedidos/{id}/mensajes?despuesDe=ISO` | `{ abierto, estadoPedido, mensajes }` en orden cronológico (últimos 200) |
| `POST /pedidos/{id}/mensajes` | `{ id: uuid del teléfono, contenido 1–500 }` → 201; reenvío con el mismo id → 200 (A1). `409 CHAT_CERRADO` con el pedido entregado o cancelado (A2); `400` vacío o > 500 (A3); `409 ID_EN_USO` |
| `POST /pedidos/{id}/mensajes/leidos` | Marca leídos los mensajes de la contraparte → `{ leidos }` y avisa al emisor por WebSocket (paso 4) |
| `GET /mensajes` | `{ conversaciones: [{ idPedido, estadoPedido, abierto, contraparte, ultimoMensaje, sinLeer }] }` |

`GET /pedidos` y `GET /pedidos/{id}` incluyen `mensajesSinLeer` y `calificacion`.
Un disparador en la BD rechaza mensajes de pedidos cerrados o de quien no es parte (segunda barrera).

## Calificación (CU-06 · RF-06)

`POST /pedidos/{id}/calificacion` `{ puntuacion: 1–5 entero, comentario?: ≤ 300 }` → `201 { calificacion, reputacion: { promedio, total } }`.

| HTTP | Código | Caso |
|---|---|---|
| 409 | `PEDIDO_NO_ENTREGADO` | A1 |
| 409 | `YA_CALIFICADO` | A2; `detalles.calificacion` trae la existente |
| 403 / 404 | `SIN_PERMISO` / `NO_ENCONTRADO` | Productor / otro consumidor |

`GET /productores/{id}/calificaciones?pagina=` → `{ productor, reputacion, calificaciones: [{ puntuacion, comentario, fecha, consumidor: 'Andrés C.' }], hayMas }` (20 por página).

## Panel de ventas (CU-07 · RF-07)

`GET /ventas?periodo=semana|mes|mes_anterior|anio` (por defecto `mes`) o `?desde=AAAA-MM-DD&hasta=AAAA-MM-DD`.

- Una venta cuenta el **día en que el pedido pasó a ENTREGADO**, en hora de Colombia (UTC−5), por el total pactado (CA-11).
- Respuesta: `{ periodo { desde, hasta, agrupacion: dia|mes }, correccion, resumen { pedidosEntregados, ingresos, ticketPromedio }, serie [{ fecha, pedidos, ingresos }], topProductos (5), enCurso { pedidos, valor }, generadoEn }`.
- A3: fechas invertidas se intercambian, el futuro se recorta a hoy y más de 366 días se limita; `correccion` explica el ajuste. Fecha mal escrita → 400.
- Serie diaria hasta 62 días; mensual en rangos más largos.

## Dispositivos y avisos push (CU-16 · RF-16a)

- `POST /dispositivos { token (FCM), plataforma: 'ANDROID' }` → 201 nuevo / 200 existente; un token pertenece a una sola cuenta (se reasigna).
- `DELETE /dispositivos/{token}` → 204 (al cerrar sesión).
- `POST /dispositivos/baja { token }` → 204, **sin JWT** (O-1, AT-05-002): baja diferida del teléfono que cerró sesión sin señal. Responde 204 exista o no el token (no revela tokens); `400` con formato inválido; límite propio `LIMITE_DISPOSITIVOS_BAJA` por IP. El token solo lo conoce el teléfono (la API nunca lo devuelve).
- Avisos: **pedido nuevo** (al productor) y **pedido pagado** (RF-21). Se registran en `notificacion` y se envían por FCM HTTP v1 con la cuenta de servicio de `FCM_CREDENCIALES`.
  - **Privacidad (O-1):** el título y el cuerpo que muestra el sistema operativo son genéricos por tipo (sin nombres, productos, montos, mensajes ni motivos); el detalle queda en `GET /notificaciones`. Los `datos` incluyen `idDestinatario`: la app no muestra ni abre avisos de otra cuenta o sin sesión.
  - Falla temporal → reintento a 1, 2, 4 y 8 min; al 5.º intento `FALLIDA` (CU-04 A4). Token vencido → dispositivo `INVALIDO`. Sin teléfonos → `SIN_DISPOSITIVO` (A1: el aviso llega dentro de la app).
  - Sin `FCM_CREDENCIALES` el push está desactivado y no se registra nada.

## WebSocket `/ws` (tiempo real)

1. Conectar a `wss://<api>/ws` y en los primeros 5 s enviar `{ "tipo": "autenticar", "token": "<JWT>" }` → `{ "tipo": "listo" }`. Sin autenticar: cierre `4001`; token inválido: `4002`.
2. El servidor solo envía eventos (los cambios entran por la API REST):

| Evento | Para | Cuándo |
|---|---|---|
| `{ tipo: 'pedido_nuevo', idPedido }` | Productor | CU-04 paso 4 (CA-06) |
| `{ tipo: 'pedido_actualizado', idPedido, estado? , estadoPago? }` | Ambas partes | Cambio de estado (CA-08) o de pago |
| `{ tipo: 'mensaje', mensaje }` | Ambas partes | Mensaje nuevo (CA-09) |
| `{ tipo: 'mensajes_leidos', idPedido, idLector, ids }` | Ambas partes | CU-05 paso 4 |
| `{ tipo: 'calificacion', idPedido, reputacion }` | Productor | CA-10 |

Latido cada 30 s (ping/pong); la app reconecta con espera creciente hasta 30 s.


---

# Fase 2 del SRS · v1.1.0 (AGRO-22 … AGRO-29)

Todas las rutas usan el formato de error `{ error: { codigo, mensaje, detalles? } }`. Desde la v1.1.0 el JWT lleva `sv` (versión de sesión): restablecer la contraseña, suspender la cuenta o suprimir los datos incrementa la versión y los tokens anteriores reciben **401 SESION_EXPIRADA**.

## Cuenta · CU-08 y CU-20 A3

| Método y ruta | Auth | Cuerpo | Respuestas |
|---|---|---|---|
| `POST /auth/recuperar` | pública | `{ correo }` | 202 mensaje neutro (exista o no la cuenta). Código de 6 dígitos por correo, 15 min, máx. 1 envío por minuto |
| `POST /auth/restablecer` | pública | `{ correo, codigo, contrasena }` | 200 sesión nueva · 400 `CODIGO_INCORRECTO` (`detalles.intentosRestantes`), `CODIGO_AGOTADO` (3 intentos), `CODIGO_VENCIDO`, `CODIGO_INVALIDO`, `DATOS_INVALIDOS` (política de contraseña) |
| `POST /auth/autorizacion` | JWT | `{ version }` | 200 perfil; acepta el aviso de privacidad vigente. `POST /auth/sesion` y `GET /auth/yo` devuelven `requiereAutorizacion` y `versionAviso` |

## Perfil y privacidad · CU-09 y CU-20

| Método y ruta | Auth | Cuerpo | Respuestas |
|---|---|---|---|
| `GET /perfil` | JWT | — | `{ perfil }` con `ubicacion: { lat, lon, origen: MUNICIPIO \| TELEFONO }` |
| `PATCH /perfil` | JWT | parcial: `nombres, apellidos, correo, telefono, municipio, veredaDireccion, ubicacion{lat,lon}` | 200 · 409 `ROL_NO_EDITABLE` (si llega `rol`) · 409 `DATO_EN_USO` (`detalles.campo`) · 400 |
| `PUT /perfil/foto` | JWT | multipart `foto` (JPEG ≤ 300 KB) | 200 `{ perfil }` |
| `GET /privacidad` | JWT | — | datos, finalidades, autorizaciones, `supresion { solicitud, consecuencias, plazoDiasHabiles }`, `pedidosEnCurso` |
| `POST /privacidad/supresion` | JWT | `{ confirmar: true, motivo? }` | 200 `COMPLETADA` (cuenta anonimizada, `sesionCerrada: true`) · 202 `APLAZADA` (pedidos en curso) · 409 `SOLICITUD_EN_TRAMITE` |
| `DELETE /privacidad/supresion` | JWT | — | 200 `DESISTIDA` · 404 |

## Publicaciones, búsqueda y cercanía · CU-10, CU-11, CU-12

| Método y ruta | Auth | Cuerpo / consulta | Respuestas |
|---|---|---|---|
| `PATCH /productos/{id}` | productor | además de precio y stock: `nombre`, `descripcion` (con `version`) | igual que RF-10a |
| `PATCH /productos/{id}/estado` | productor | `{ accion: PAUSAR \| REACTIVAR \| RETIRAR, version }` | 200 · 409 `PEDIDOS_EN_CURSO` (no se retira), `ESTADO_NO_PERMITIDO`, `CONFLICTO_VERSION` |
| `GET /productos` | JWT | `q` (≥ 3, sin tildes), `orden = recientes \| precio_asc \| precio_desc \| calificacion \| cercania`, `lat`, `lon`, `radioKm` (1–300) | agrega `orden`, `ubicacion { origen: TELEFONO \| PERFIL }`, `distanciaKm` por producto, `sugerencias` (sin resultados) y `ampliarRadio` |

## Pedidos · CU-14 y CU-15

| Método y ruta | Auth | Cuerpo / consulta | Respuestas |
|---|---|---|---|
| `POST /pedidos/{id}/cancelar` | partes | `{ motivo, version? }` | 200 (inventario restituido, aviso a la contraparte, chat cerrado; `reembolsoPendiente` si estaba pagado) · 409 `PEDIDO_ENTREGADO`, `YA_CANCELADO` |
| `GET /pedidos` | JWT | `estado = activos \| finalizados \| todos \| ESTADO[,ESTADO]`, `desde`, `hasta` (AAAA-MM-DD), `pagina` | `{ pedidos, pagina, total, hayMas }` |
| `GET /pedidos/{id}` | partes | — | agrega `acciones` (CHAT, CANCELAR, ACEPTAR, RECHAZAR, DESPACHAR, ENTREGAR, CALIFICAR, REPORTAR) |

## Avisos · CU-16

| Método y ruta | Auth | Respuestas |
|---|---|---|
| `GET /notificaciones?pagina` | JWT | `{ notificaciones: [{ id, tipo, titulo, cuerpo, datos, fecha, leida }], sinLeer }` |
| `POST /notificaciones/leidas` | JWT | `{ ids? }` → `{ marcadas }` |

Tipos: `PEDIDO_NUEVO`, `PEDIDO_PAGADO`, `PEDIDO_ACEPTADO`, `PEDIDO_EN_CAMINO`, `PEDIDO_ENTREGADO`, `PEDIDO_CANCELADO`, `MENSAJE` (`datos.abrir = CHAT`), `REPORTE_RESUELTO`, `ADVERTENCIA`, `CONTENIDO_OCULTO`, `VERIFICADO`, `CUENTA_REACTIVADA`. El WebSocket envía `{ tipo: 'notificacion', notificacion }`.

## Reportes · CU-19

| Método y ruta | Auth | Cuerpo | Respuestas |
|---|---|---|---|
| `POST /reportes` | JWT | `{ tipoContenido: PRODUCTO \| CALIFICACION \| PEDIDO, idContenido, motivo, descripcion?, id? }` | 201 · 409 `REPORTE_EN_TRAMITE`, `REPORTE_PROPIO` · 400 («Otro» sin descripción) |
| `GET /reportes/mios` | JWT | — | `{ reportes, motivos }` |

Motivos: `PUBLICACION_ENGANOSA`, `PRECIO_ABUSIVO`, `CONTENIDO_OFENSIVO`, `INCUMPLIMIENTO_ENTREGA`, `FRAUDE`, `OTRO`.

## Panel de administración · CU-18 (rol ADMINISTRADOR)

Un usuario sin el rol recibe **403** y el intento queda en la bitácora (`ACCESO_DENEGADO`). La cuenta se crea con `npm run crear-admin`.

| Método y ruta | Descripción |
|---|---|
| `GET /admin/resumen` | Reportes abiertos, productores por verificar, suspendidas, supresiones, totales |
| `GET /admin/reportes?estado=abiertos\|PENDIENTE\|EN_REVISION\|RESUELTO\|DESESTIMADO\|todos&pagina` | Lista del más antiguo al más reciente, de a 30: `{ reportes, motivos, pagina, total, hayMas }` (R-29, AT-05-002) · 400 con `pagina` inválida |
| `GET /admin/reportes/{id}` | Contenido + historial del reportado y del reportante; pasa a `EN_REVISION` |
| `POST /admin/reportes/{id}/resolver` | `{ decision: DESESTIMAR \| OCULTAR \| SUSPENDER, resolucion, malintencionado?, confirmar? }` · 409 `REQUIERE_CONFIRMACION` si hay pedidos en curso |
| `GET /admin/usuarios?q&rol&estado&verificado`, `GET /admin/usuarios/{id}` | Búsqueda y detalle con historial |
| `POST /admin/usuarios/{id}/verificar` · `POST /admin/usuarios/{id}/suspender` · `POST /admin/usuarios/{id}/reactivar` | Verificación (CU-18 paso 4), suspensión `{ motivo, confirmar? }` y reactivación |
| `GET /admin/supresiones` · `GET /admin/bitacora?limite&pagina&dia` | Solicitudes CU-20 y auditoría. Orden por fecha e id descendentes, `limite` de 1 a 200 (50 por defecto). Con `dia=AAAA-MM-DD` limita al día en `America/Bogota` e incluye `total` y `diaAnteriorConActividad`. Sin día conserva `{ registros, pagina, hayMas }`. 400 con fecha o página inválida. |

### Asistencia de publicación

Todas las rutas requieren una sesión de productor.

| Ruta | Contrato |
|---|---|
| `GET /asistencia` | Estado de generación de esta API, `{ activa }`. |
| `GET /asistencia/borrador` | Última portada aceptada del productor en un borrador aún sin publicar. |
| `GET /asistencia/biblioteca` | Lista privada de originales guardados para reutilizar. Acepta `pagina` desde 0. Responde `{ imagenes: [{ id, nombre, origen }], siguiente }`; `siguiente` es el número de página o `null`. |
| `POST /asistencia/biblioteca` | `{ borrador, solicitud, imagen }` vincula una imagen guardada del productor a una vista previa idempotente para ese borrador. Usa los mismos campos de respuesta que `POST /asistencia/imagen`. La selección requiere aprobación aparte. |
| `POST /asistencia/imagen` | `{ borrador, solicitud, nombre, categoria?, variante? }`. Dos UUID, nombre y categoría opcional. Responde con una vista previa JPEG privada, origen y el id de selección. |
| `POST /asistencia/texto` | Los mismos campos sin `variante`. Devuelve `estado` y `fuente` (`ia`, `simulada` o `local`). En `reconocido` entrega `categoria`, `unidad` y `descripcion`. Los demás estados son `ambiguo`, `no_agricola` y `sin_sugerencia`. Cuando se recurre a reglas locales por un fallo técnico, puede incluir `aviso` y `codigoAviso`. |
| `PUT /asistencia/borrador` | `{ borrador, portada, reutilizar? }` acepta una vista previa. `{ borrador, portada: null, anterior }` retira la selección indicada. |

En `POST /productos`, el multipart admite `portadaIA` dentro de `datos` como alternativa a los dos archivos. El servidor verifica la selección, el productor y el nombre. Los productos asistidos incluyen `origenFoto` (`IA` o `IA_SIMULADA`) en catálogo, ficha y sincronización.

## Operaciones nuevas de `/sync/push`

`PRODUCTO.ESTADO` (CU-10 A4), `PERFIL.EDITAR` (CU-09 A3) y `REPORTE.CREAR` (CU-19 A3, `idEntidad` = id del reporte generado en el teléfono).
