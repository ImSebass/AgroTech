# Validación contra el Sandbox real de Wompi (guion para el Bloque P)

Estado actual (AT-05-001 y AT-05-002): los pagos en línea están implementados y probados en local con un Wompi simulado.
**No se han probado contra el Sandbox real, no están desplegados y no están habilitados para producción.** Este guion se
ejecuta en el Bloque P, con autorización del director, sobre el backend de piloto desplegado con https.

Reglas: solo llaves de **Sandbox** (`pub_test_`, `prv_test_`, `test_integrity_`, `test_events_`); nunca dinero real ni
llaves de producción. Los secretos se cargan en el gestor del alojamiento y nunca se copian en evidencias ni registros.

## 1. Configuración previa

| Dónde | Qué | Comprobación |
|---|---|---|
| Panel de comercios de Wompi (modo Sandbox) → Desarrolladores | Copiar la llave pública, la privada, el secreto de integridad y el de eventos al gestor de secretos del backend | La API arranca con `NODE_ENV=production` (si falta o no coincide alguna, el arranque falla nombrando la variable) |
| Panel → URL de eventos | `https://<api-piloto>/api/v1/pagos/wompi/eventos` | Un pago de prueba genera un evento `transaction.updated` que la API responde con 200 |
| Backend | `WOMPI_AMBIENTE=test`, `WOMPI_URL_RETORNO=https://<api-piloto>/api/v1/pagos/retorno`, `WOMPI_RETORNO_APP=agrotech://consumidor/pago` | `GET /api/v1/pagos/retorno?id=x` responde 302 al enlace de la app |
| App | APK del perfil `piloto` apuntando a `<api-piloto>` | El consumidor ve «Pagar en línea» en un pedido pendiente |

## 2. Casos

Medios de prueba: los que publica Wompi para el Sandbox (tarjetas y números Nequi que fuerzan APROBADA o RECHAZADA). Se
confirman en la documentación vigente de Wompi al ejecutar el guion; no se copian aquí para no fijar datos que cambian.

| # | Caso | Resultado esperado |
|---|---|---|
| S-1 | Pago aprobado con tarjeta | Evento con firma válida → `ACTUALIZADO`; pedido `estadoPago = APROBADO`; el productor recibe «💳 Pedido pagado» sin datos personales; la app lo muestra tras `verificar` |
| S-2 | Pago rechazado | `estadoPago = RECHAZADO`; el pedido sigue pendiente; la app ofrece reintentar o pasar a contra entrega |
| S-3 | Pago pendiente (PSE o Nequi sin confirmar) y cierre de la app | Al reabrir, la app consulta `verificar` con el pedido de `pago_en_curso`; la conciliación lo actualiza al confirmarse |
| S-4 | Abandonar el checkout sin pagar | Pasada la vigencia (30 min), la conciliación marca el intento vencido; el pedido admite contra entrega |
| S-5 | Repetir el mismo evento desde el panel (reenvío) | `REPETIDO`; nada cambia dos veces (idempotencia) |
| S-6 | Evento con la firma alterada (cuerpo modificado en un cliente HTTP) | `401 FIRMA_INVALIDA`; nada cambia |
| S-7 | Retorno con el `id` de otra transacción | `409 TRANSACCION_AJENA`; nada cambia |
| S-8 | Doble toque en «Pagar» | Un solo intento vigente (200 al reutilizarlo) |
| S-9 | Cancelar un pedido pagado | `reembolsoPendiente` en la respuesta; el reembolso se gestiona fuera de la app (no automatizado) |
| S-10 | Inventario | El stock solo se descuenta una vez por pedido, se pague o no en línea |
| S-11 | `signature.properties` reales (ADR-033 punto 4) | Registrar qué propiedades envía Wompi y comprobar que la verificación las usa todas |

## 3. Evidencias y criterios de aceptación

- Por caso: hora, referencia del pedido (sin datos personales), resultado de la API y captura de la app.
- Registros del backend del periodo, revisados para que no contengan llaves, secretos ni datos de tarjetas.
- Criterio: S-1 a S-11 conformes, sin ningún pago aprobado solo por la redirección y sin secretos en las evidencias.

## 4. Fuera del alcance (decisión del director)

- **Reparto de fondos entre productores:** Wompi recauda en la cuenta del comercio. No se supone ninguna dispersión
  automática a los productores; el modelo comercial (comercio único, liquidaciones periódicas o subcuentas, si Wompi las
  ofrece) queda pendiente de la decisión del director.
- Activación de producción con dinero real: solo tras S-1 a S-11 y con la autorización expresa del director.
