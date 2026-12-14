# Pagos en línea con Wompi (CU-22 · RF-21 · ADR-001)

Versión de AT-05-001 (2026-12-10). Documentación de Wompi consultada el 2026-12-10 en docs.wompi.co (Widget & Checkout Web,
Eventos y Transacciones).

## 1. Estado (ADR-031 §6)
| Elemento | Implementado | Probado | Desplegado | Habilitado para producción |
|---|---|---|---|---|
| Inicio del pago con Web Checkout firmado y caducidad (`expiration-time`) | Sí | Sí, con pruebas automáticas | No | No |
| Evento `transaction.updated` (checksum, ambiente, antigüedad, idempotencia) | Sí | Sí, con eventos firmados simulados | No | No |
| Consulta activa del estado (`GET /transactions/{id}` con llave privada) | Sí | Sí, con un doble de la API (sin red) | No | No |
| Conciliación (`npm run pagos:conciliar`) | Sí | Sí, con un doble de la API | No (sin tarea programada) | No |
| Anulación del intento al cancelar el pedido | Sí | Sí | No | No |
| App: checkout, retorno por enlace, verificación, recuperación y sin conexión | Sí | Sí (Jest) | No | No |
| Pruebas contra el Sandbox real de Wompi | No | No | No | No |

**No verificado contra Wompi real** (Bloque P, Sandbox de punta a punta, con el backend desplegado en HTTPS):
- el formato exacto que Wompi acepta en `expiration-time` (se envía ISO 8601 en UTC con milisegundos);
- que los reintentos de un evento conservan el `timestamp` original;
- la URL `https://sandbox.wompi.co/v1` de la API de Sandbox;
- el comportamiento real de `openAuthSessionAsync` con el retorno en Android.

No se usa dinero real ni credenciales de producción.

`docs/API.md` no está en el alcance de AT-05-001. Hasta que se actualice (AT-05-002), este documento es la referencia de
`POST /pagos/pedidos/{id}/verificar` y del enlace `agrotech://consumidor/pago`, que sustituye a `agrotech://pago`.

## 2. Flujo
1. **Pedido en línea.** El consumidor confirma el pedido con `metodoPago: EN_LINEA`. El pedido nace con `estado_pago =
   PENDIENTE` y el productor no puede aceptarlo hasta que el pago esté aprobado (trigger de la migración 003).
2. **Inicio** (`POST /pedidos/{id}/pago`, consumidor dueño):
   - el monto lo calcula el servidor (`pedido.total`), nunca el cliente;
   - se crea un intento `pago` con una referencia única `AGRO-<uuid>`, o se reutiliza el vigente si no ha caducado;
   - un intento vencido pasa a `ERROR` (`PAGO_INTENTO_VENCIDO`) y se crea otro con referencia nueva;
   - la URL del checkout lleva la firma de integridad `SHA-256(referencia + monto + moneda + expiración + secreto)` y
     `expiration-time` = creación + `WOMPI_MINUTOS_VIGENCIA` (30 min por defecto).
3. **Pago en Wompi.** La app abre el checkout en el navegador del sistema (`expo-web-browser`, `openAuthSessionAsync`) con
   el retorno `agrotech://consumidor/pago`.
4. **Retorno.** Wompi redirige a `WOMPI_URL_RETORNO` (`/api/v1/pagos/retorno?id=<transacción>`), que responde 302 hacia
   `agrotech://consumidor/pago?id=<transacción>`. El enlace es informativo: **la app nunca decide con él**.
5. **Verificación** (`POST /pagos/pedidos/{id}/verificar`, consumidor dueño, cuerpo `{ idTransaccion? }`):
   - el backend consulta la transacción en Wompi con la llave privada;
   - comprueba que la referencia pertenece a un intento de ese pedido (si no, 409 `TRANSACCION_AJENA`);
   - comprueba monto y moneda (si no coinciden, el intento pasa a `ERROR` con `PAGO_MONTO_DISTINTO`);
   - aplica la misma máquina de estados que el evento;
   - sin id usa el ya registrado; sin ninguno, o si Wompi no responde, devuelve el estado guardado con `consultado: false`
     y un `motivo`;
   - como mucho una consulta a Wompi por pedido cada `WOMPI_SEGUNDOS_ENTRE_CONSULTAS` (10 s); dentro de esa pausa
     responde el estado guardado con `motivo: CONSULTA_RECIENTE`.
6. **Evento** (`POST /pagos/wompi/eventos`, público, con límite por IP de SEG-03):
   - checksum válido y ambiente igual a `WOMPI_AMBIENTE`; si no, 401;
   - `timestamp` dentro de `WOMPI_TOLERANCIA_EVENTO_SEG` (26 h por defecto: Wompi reintenta hasta 24 h) y como mucho 5 min
     en el futuro; si no, 200 con `EVENTO_VENCIDO` y una entrada en la bitácora (un reintento no lo arreglaría);
   - un evento repetido no se reprocesa (`REPETIDO`).
7. **Resultado en la app.** Aprobado, rechazado, anulado, pendiente o sin conexión, según la respuesta del backend. Si queda
   pendiente o sin conexión, el pedido muestra «Verificar pago».

### Recuperación
| Situación | Qué pasa |
|---|---|
| La app vuelve del navegador con `?id=` | Verificación inmediata con ese id |
| El enlace llega con la app abierta (fuera de la sesión del navegador) | `consumidor/pago.js` abre el pedido en curso (guardado en el teléfono al iniciar el pago) y lo verifica con el id |
| El enlace abre la app **en frío** | Mientras se lee la sesión el grupo `/consumidor` no existe y la ruta se pierde: al montarse el grupo se lee la URL de arranque (`Linking.getInitialURL`) y se abre el pedido en curso con el id |
| Se cerró el navegador sin volver, o el id no llegó | La app verifica sin id: el backend usa el id que ya registró un evento; si no hay ninguno, responde `SIN_TRANSACCION` y el pedido sigue pendiente con «Verificar pago» |
| Nunca llega el id ni el evento | Wompi no permite buscar una transacción por referencia (NO VERIFICADO de otra forma); el estado se resuelve con los reintentos del evento (hasta 24 h) o, sin transacción, la conciliación vence el intento tras su vigencia |

## 3. Máquina de estados del intento (`pago.estado`)
Una sola función (`decidirTransicion`) para el evento, la consulta activa y la conciliación:

| Desde | Hacia | Cuándo |
|---|---|---|
| PENDIENTE | APROBADA, RECHAZADA, ANULADA, ERROR | Resultado de Wompi |
| APROBADA | ANULADA | Wompi anula la transacción |
| ERROR | APROBADA | El dinero llegó tarde a un intento abandonado, vencido o anulado al cancelar |
| RECHAZADA, ANULADA | APROBADA | Solo con **otra** transacción de la misma referencia (reintento dentro del checkout): el dinero recibido nunca se ignora |

Nada vuelve a PENDIENTE. Un rechazo de otra transacción no deshace una aprobación.

**Un solo cobro por pedido.** El índice `ux_pago_vigente` (migración 003) admite un único intento PENDIENTE o APROBADA por
pedido. Por eso, cuando se aprueba un intento que no es el vigente:
- si el vigente está PENDIENTE, se anula (`ERROR`, `PAGO_INTENTO_ANULADO`) y se aprueba el que recibió el dinero;
- si el vigente ya está APROBADA, el nuevo cobro es un **duplicado**: el intento conserva su estado, guarda el id de la
  transacción y queda `PAGO_DUPLICADO` con resultado `REVISAR` para el reembolso manual (§5). El evento responde 200
  (`DUPLICADO`), y su repetición, `REPETIDO`.

`iniciar` rechaza con `PAGO_YA_APROBADO` un pedido ya pagado. Los bloqueos siguen siempre el orden pedido → pago (evento,
consulta, inicio y cambio de método), así que no hay interbloqueos entre ellos.

**Inventario.** El stock se reserva al confirmar el pedido y se devuelve al cancelarlo (módulo de pedidos). El pago no
toca el stock: un pago aprobado sobre un pedido cancelado no lo reactiva; queda `PAGO_SOBRE_PEDIDO_CANCELADO` para el
reembolso. El productor no puede aceptar un pedido en línea hasta que el pago esté APROBADO (trigger de la migración 003).

**Efecto en el pedido:**
- APROBADA: `metodo_pago = EN_LINEA` y `estado_pago = APROBADO`, aunque se hubiera pasado a contra entrega. Si el pedido
  estaba cancelado, se registra `PAGO_SOBRE_PEDIDO_CANCELADO` (resultado `REVISAR`) para el reembolso.
- RECHAZADA o ERROR: `estado_pago = RECHAZADO`, salvo que ya estuviera aprobado.
- ANULADA: `estado_pago = ANULADO`.

## 4. Ciclo de vida y conciliación
- **Cancelación del pedido** (por el consumidor, el productor o la cancelación automática): el intento pendiente pasa a
  `ERROR` con `PAGO_INTENTO_ANULADO`.
- **Contra entrega:** solo cuando el intento vigente ha superado su vigencia (`PAGO_EN_CURSO` antes).
- **Conciliación** (`npm run pagos:conciliar -- --minutos 5`) sobre los intentos PENDIENTE con más de N minutos:
  - con transacción registrada y llave privada, consulta a Wompi y aplica el resultado;
  - sin transacción y pasada la vigencia, los marca vencidos.

  Imprime solo recuentos. **Pendiente (Bloque P):** programarla cada 10–15 min en el entorno desplegado.

## 5. Reembolsos (procedimiento manual)
La integración no hace reembolsos automáticos.
1. **Origen.** Un pedido cancelado con el pago aprobado (bitácora `PEDIDO_CANCELADO` con `REEMBOLSO_PEND`, o
   `PAGO_SOBRE_PEDIDO_CANCELADO` con `REVISAR`).
2. **Responsable.** La asociación (administrador) revisa el caso en la bitácora y el pedido.
3. **Anulación o reembolso.** Se hace desde el panel de comercios de Wompi, según el medio de pago. La disponibilidad de la
   anulación o el reembolso por API depende del medio y de la cuenta: **se valida en el Bloque P**.
4. **Cierre.** Si Wompi notifica la anulación (`VOIDED`), el evento lleva el intento a `ANULADA` y el pedido a `ANULADO`.

## 6. Reparto de fondos: decisión de negocio del director (ADR-031 §2)
El Web Checkout de Wompi cobra a la cuenta del comercio y no reparte entre productores.

| Opción | Cómo funciona | Requisitos | Riesgo |
|---|---|---|---|
| A. Recaudo central con liquidación manual (vigente, ADR-001) | La asociación recibe todo y paga a cada productor por fuera de la app (transferencia), con un reporte de ventas | Cuenta de Wompi de la asociación; proceso contable de liquidación | Carga operativa y tiempos de pago al productor |
| B. Recaudo central con dispersión por «Pagos a terceros» de Wompi | La asociación recibe y dispersa a las cuentas de los productores mediante la API de pagos a terceros | Activación comercial del producto, cuentas bancarias verificadas de los productores y desarrollo adicional | Coste del producto y datos bancarios de terceros (protección de datos) |

Recomendación técnica: **A para el piloto** (ya implementada) y B evaluada con Wompi si el volumen lo justifica. Decide el
director.

## 7. Configuración (api/.env)
| Variable | Uso |
|---|---|
| `WOMPI_LLAVE_PUBLICA` | Checkout |
| `WOMPI_SECRETO_INTEGRIDAD` | Firma de integridad |
| `WOMPI_SECRETO_EVENTOS` | Checksum de los eventos |
| `WOMPI_LLAVE_PRIVADA` | Consulta activa. **Solo en el backend**, nunca en la app ni en el repositorio |
| `WOMPI_AMBIENTE` | `test` (Sandbox) o `prod`. El evento debe coincidir |
| `WOMPI_URL_API` | Por defecto, según el ambiente |
| `WOMPI_URL_CHECKOUT` | `https://checkout.wompi.co/p/` |
| `WOMPI_URL_RETORNO` | `https://<backend>/api/v1/pagos/retorno` (exige HTTPS público: Bloque P) |
| `WOMPI_RETORNO_APP` | `agrotech://consumidor/pago` |
| `WOMPI_MINUTOS_VIGENCIA` | 30 |
| `WOMPI_TOLERANCIA_EVENTO_SEG` | 93600 |
| `WOMPI_SEGUNDOS_ENTRE_CONSULTAS` | 10 |

**Atención:** un `api/.env` creado antes de AT-05-001 puede tener `WOMPI_RETORNO_APP=agrotech://pago`, que ya no existe en la
app. Hay que cambiarlo a `agrotech://consumidor/pago` o borrar la línea.

La URL de eventos se configura en el panel de Wompi y debe ser pública con HTTPS (`https://<backend>/api/v1/pagos/wompi/eventos`).

## 8. Pruebas
- **API, unitarias** (`tests/unit/wompi.test.js`): firma con y sin expiración, URL, antigüedad del evento, cliente de la API
  (llave, id, 404, 5xx, red caída sin filtrar la llave, respuesta incompleta) y máquina de estados.
- **API, integración** (`tests/integration/pagos.test.js`): caducidad y firma, evento vencido, intento vencido, dinero
  tardío con otro intento abierto, aprobación tras un rechazo de la misma referencia, cobro duplicado, retorno sin
  redirección abierta, consulta activa (aprobación sin evento, idempotencia, transacción ajena, monto y moneda distintos,
  sin id, Wompi caído, autorización y pausa entre consultas), conciliación y anulación al cancelar.
- **App** (`__tests__/pagosWompi.test.js` y `__tests__/pedidos.test.js`): enlace de retorno y URL de arranque, resultado
  decidido por el backend (aunque el enlace diga otra cosa), cierre del navegador sin pagar, recuperación con
  «Verificar pago», sin conexión, retorno con la app abierta, arranque en frío y enlace sin pago en curso.
