'use strict';

const crypto = require('node:crypto');
const { errores, HttpError } = require('../../utils/http-error');
const { transaccion } = require('../../db/transaccion');
const { esUuid } = require('../productos/productos.validacion');
const {
  firmaIntegridad, urlCheckout, verificarEvento, eventoVigente, createClienteWompi, ESTADOS,
} = require('./wompi');

const ESTADO_PEDIDO = { APROBADA: 'APROBADO', RECHAZADA: 'RECHAZADO', ERROR: 'RECHAZADO', ANULADA: 'ANULADO' };
const ID_TRANSACCION = /^[A-Za-z0-9_-]{1,64}$/;

function pagoPublico(p) {
  return {
    id: p.id_pago, referencia: p.referencia, montoCentavos: Number(p.monto_centavos), moneda: p.moneda, estado: p.estado, medio: p.medio,
  };
}

/**
 * Máquina de estados del intento de pago (AT-05-001: una sola, compartida por el evento, la consulta activa y la
 * conciliación). Nada vuelve a PENDIENTE.
 * - Misma transacción: PENDIENTE → cualquier final; APROBADA → ANULADA; ERROR (intento abandonado, vencido o anulado al
 *   cancelar) → APROBADA si el dinero llegó tarde. RECHAZADA y ANULADA son finales.
 * - Otra transacción de la misma referencia (reintento dentro del checkout): solo una aprobación cambia el estado, porque
 *   el dinero recibido nunca se ignora; un rechazo de otra transacción no deshace nada.
 */
function decidirTransicion(actual, nuevo, { otraTransaccion = false } = {}) {
  if (nuevo === 'PENDIENTE' || actual === nuevo) return false;
  if (actual === 'PENDIENTE') return true;
  if (otraTransaccion) return nuevo === 'APROBADA' && actual !== 'APROBADA';
  return (actual === 'APROBADA' && nuevo === 'ANULADA') || (actual === 'ERROR' && nuevo === 'APROBADA');
}

/**
 * Capa de negocio de CU-22 · RF-21 (ADR-001). El backend es la única fuente de verdad del pago (ADR-031 §2): las
 * transiciones solo se deciden con un evento verificado o con la consulta activa a Wompi, nunca con datos del cliente.
 * @param {{ pool, pagosRepository, wompi: object, eventos?: import('node:events').EventEmitter }} deps
 *   wompi.api: cliente de la API (inyectable en pruebas); por defecto se crea con la llave privada de la configuración.
 */
function createPagosService({ pool, pagosRepository: repo, wompi, eventos }) {
  const configurada = Boolean(wompi.llavePublica && wompi.secretoIntegridad && wompi.secretoEventos);
  const api = wompi.api || createClienteWompi({ urlApi: wompi.urlApi, llavePrivada: wompi.llavePrivada });
  const minutosVigencia = wompi.minutosVigencia || 30;
  const toleranciaEventoSeg = wompi.toleranciaEventoSeg || 26 * 3600;
  // Pausa mínima entre consultas a Wompi del mismo pedido: acota las llamadas salientes si la app (o alguien con un
  // token válido) insiste. El límite por IP general sigue aplicando a la ruta.
  const msEntreConsultas = (wompi.segundosEntreConsultas ?? 10) * 1000;
  const ultimaConsulta = new Map();
  const consultaReciente = (idPedido) => {
    if (msEntreConsultas <= 0) return false;
    const ahora = Date.now();
    if (ultimaConsulta.size > 5000) {
      for (const [k, t] of ultimaConsulta) if (ahora - t >= msEntreConsultas) ultimaConsulta.delete(k);
    }
    const previa = ultimaConsulta.get(idPedido);
    if (previa !== undefined && ahora - previa < msEntreConsultas) return true;
    ultimaConsulta.set(idPedido, ahora);
    return false;
  };
  const exigirConfiguracion = () => {
    if (!configurada) throw new HttpError(503, 'PASARELA_NO_CONFIGURADA', 'El pago en línea no está disponible en este momento. Puede pagar contra entrega.');
  };
  const expiracionDe = (pago) => new Date(new Date(pago.creado_en).getTime() + minutosVigencia * 60000).toISOString();
  const vencido = (pago) => Date.now() >= new Date(pago.creado_en).getTime() + minutosVigencia * 60000;
  const checkout = (pago) => {
    const expiracion = expiracionDe(pago);
    const montoCentavos = Number(pago.monto_centavos);
    return urlCheckout({
      urlBase: wompi.urlCheckout,
      llavePublica: wompi.llavePublica,
      referencia: pago.referencia,
      montoCentavos,
      firma: firmaIntegridad({ referencia: pago.referencia, montoCentavos, expiracion, secretoIntegridad: wompi.secretoIntegridad }),
      urlRetorno: wompi.urlRetorno,
      expiracion,
    });
  };
  const emitir = (r) => { if (r.resultado === 'ACTUALIZADO' && eventos) eventos.emit('pago_actualizado', r); };

  async function pedidoDelConsumidor(db, usuario, idPedido) {
    const p = esUuid(idPedido) ? await repo.bloquearPedido(db, idPedido) : null;
    if (!p || p.id_consumidor !== usuario.id) throw errores.noEncontrado('El pedido no existe.');
    return p;
  }

  /**
   * Aplica una transacción de Wompi (del evento o de la consulta) a su intento, dentro de `db` (transacción abierta).
   * Comprueba referencia, monto y moneda; el pedido se actualiza en la misma transacción.
   */
  async function aplicar(db, tx, { origen, evento }) {
    const estado = ESTADOS[tx.status] || 'ERROR';
    const previo = await repo.pagoPorReferencia(db, tx.reference);
    if (!previo) return { resultado: 'IGNORADO' };
    // Mismo orden de bloqueo que iniciar() y cambiarAContraEntrega(): primero el pedido y luego el pago (sin interbloqueos).
    const pedido = await repo.bloquearPedido(db, previo.id_pedido);
    const pago = await repo.bloquearPagoPorReferencia(db, tx.reference);
    if (pago.id_transaccion === tx.id && pago.estado === estado) return { resultado: 'REPETIDO' };
    const registro = { origen, ...(evento ? { evento } : { transaccion: tx }) };
    const medio = tx.payment_method_type;
    const monedaDistinta = tx.currency !== undefined && tx.currency !== null && tx.currency !== pago.moneda;
    if (Number(tx.amount_in_cents) !== Number(pago.monto_centavos) || monedaDistinta) {
      if (pago.estado !== 'APROBADA') {
        await repo.actualizarPago(db, pago.id_pago, { estado: 'ERROR', idTransaccion: tx.id, medio, evento: registro });
      }
      await repo.bitacora(db, { accion: 'PAGO_MONTO_DISTINTO', idEntidad: pago.id_pago, resultado: 'RECHAZADO' });
      return { resultado: 'MONTO_DISTINTO' };
    }
    // ux_pago_vigente admite un solo intento PENDIENTE o APROBADA por pedido. Si el dinero llega a un intento no vigente:
    // con otro ya aprobado es un cobro duplicado (reembolso manual); con otro pendiente, ese otro se anula.
    const otro = estado === 'APROBADA' ? await repo.pagoVigente(db, pedido.id_pedido) : null;
    if (otro && otro.id_pago !== pago.id_pago && otro.estado === 'APROBADA') {
      if (pago.id_transaccion === tx.id) return { resultado: 'REPETIDO' };
      await repo.actualizarPago(db, pago.id_pago, { estado: pago.estado, idTransaccion: tx.id, medio, evento: registro });
      await repo.bitacora(db, { accion: 'PAGO_DUPLICADO', idEntidad: pago.id_pago, resultado: 'REVISAR' });
      return { resultado: 'DUPLICADO' };
    }
    const otraTransaccion = Boolean(pago.id_transaccion) && pago.id_transaccion !== tx.id;
    if (!decidirTransicion(pago.estado, estado, { otraTransaccion })) {
      if (estado === 'PENDIENTE' && pago.estado === 'PENDIENTE') {
        await repo.actualizarPago(db, pago.id_pago, { estado, idTransaccion: tx.id, medio, evento: registro });
      }
      return { resultado: 'SIN_CAMBIO' };
    }
    if (otro && otro.id_pago !== pago.id_pago) {
      await repo.actualizarPago(db, otro.id_pago, { estado: 'ERROR', evento: otro.evento });
      await repo.bitacora(db, { accion: 'PAGO_INTENTO_ANULADO', idEntidad: otro.id_pago, resultado: 'EXITOSO' });
    }
    await repo.actualizarPago(db, pago.id_pago, { estado, idTransaccion: tx.id, medio, evento: registro });
    if (estado === 'APROBADA') {
      // Dinero recibido: el pedido vuelve a "en línea" aunque se hubiera pasado a contra entrega.
      await repo.actualizarPedidoPago(db, pedido.id_pedido, { metodoPago: 'EN_LINEA', estadoPago: 'APROBADO' });
      if (pedido.estado === 'CANCELADO') {
        await repo.bitacora(db, { accion: 'PAGO_SOBRE_PEDIDO_CANCELADO', idEntidad: pago.id_pago, resultado: 'REVISAR' });
      }
    } else if (pedido.metodo_pago === 'EN_LINEA' && pedido.estado_pago !== 'APROBADO') {
      await repo.actualizarPedidoPago(db, pedido.id_pedido, { estadoPago: ESTADO_PEDIDO[estado] });
    } else if (pedido.metodo_pago === 'EN_LINEA' && estado === 'ANULADA') {
      await repo.actualizarPedidoPago(db, pedido.id_pedido, { estadoPago: 'ANULADO' });
    }
    await repo.bitacora(db, { accion: `PAGO_${estado}`, idEntidad: pago.id_pago, resultado: 'EXITOSO' });
    return { resultado: 'ACTUALIZADO', idPedido: pedido.id_pedido, idProductor: pedido.id_productor, estado };
  }

  /** Marca en ERROR los intentos pendientes de un pedido (cancelación, vencimiento). */
  async function anularPendientes(db, idPedido, accion) {
    const anulados = await repo.anularPendientes(db, idPedido);
    for (const p of anulados) await repo.bitacora(db, { accion, idEntidad: p.id_pago, resultado: 'EXITOSO' });
    return anulados.length;
  }

  // Al cancelar un pedido (consumidor, productor o cancelación automática), su intento pendiente queda anulado.
  // Si el dinero llega después, aplicar() lo aprueba y deja PAGO_SOBRE_PEDIDO_CANCELADO para el reembolso manual.
  if (eventos) {
    eventos.on('estado_pedido', ({ idPedido, estado } = {}) => {
      if (estado !== 'CANCELADO' || !esUuid(idPedido)) return;
      transaccion(pool, (db) => anularPendientes(db, idPedido, 'PAGO_INTENTO_ANULADO'))
        .catch((err) => console.error(`[pagos] no se pudo anular el intento del pedido ${idPedido}: ${err.message}`));
    });
  }

  return {
    /** Paso 2 de CU-22: registra el intento (o reutiliza el vigente si no ha vencido) y devuelve la URL firmada. */
    async iniciar({ usuario, idPedido }) {
      exigirConfiguracion();
      const r = await transaccion(pool, async (db) => {
        const p = await pedidoDelConsumidor(db, usuario, idPedido);
        if (p.metodo_pago !== 'EN_LINEA') throw errores.conflicto('METODO_CONTRA_ENTREGA', 'Este pedido se paga contra entrega.');
        if (p.estado !== 'PENDIENTE') throw errores.conflicto('PEDIDO_NO_PENDIENTE', 'Solo se pagan pedidos pendientes.');
        if (p.estado_pago === 'APROBADO') throw errores.conflicto('PAGO_YA_APROBADO', 'El pedido ya está pagado.');
        let vigente = await repo.pagoVigente(db, p.id_pedido);
        if (vigente && vigente.estado === 'APROBADA') throw errores.conflicto('PAGO_YA_APROBADO', 'El pedido ya está pagado.');
        if (vigente && vencido(vigente)) {
          // El checkout ya caducó en Wompi (expiration-time): se abre un intento nuevo con otra referencia.
          await anularPendientes(db, p.id_pedido, 'PAGO_INTENTO_VENCIDO');
          vigente = null;
        }
        if (vigente) return { creado: false, pago: vigente };
        const pago = await repo.insertarPago(db, {
          idPedido: p.id_pedido,
          referencia: `AGRO-${crypto.randomUUID().replace(/-/g, '')}`,
          montoCentavos: Math.round(Number(p.total) * 100),   // el monto nunca viene del cliente
        });
        if (p.estado_pago !== 'PENDIENTE') await repo.actualizarPedidoPago(db, p.id_pedido, { estadoPago: 'PENDIENTE' });
        return { creado: true, pago };
      });
      return { creado: r.creado, pago: pagoPublico(r.pago), urlCheckout: checkout(r.pago) };
    },

    /** CU-22 A1: tras un rechazo (o un intento abandonado más allá de su vigencia) el consumidor pasa a contra entrega. */
    async cambiarAContraEntrega({ usuario, idPedido, body = {} }) {
      if (String(body.metodoPago || '').toUpperCase() !== 'CONTRA_ENTREGA') {
        throw errores.datosInvalidos('Solo se puede cambiar a pago contra entrega.', { campos: { metodoPago: 'CONTRA_ENTREGA' } });
      }
      await transaccion(pool, async (db) => {
        const p = await pedidoDelConsumidor(db, usuario, idPedido);
        if (p.metodo_pago !== 'EN_LINEA') return;
        if (p.estado !== 'PENDIENTE') throw errores.conflicto('PEDIDO_NO_PENDIENTE', 'El pedido ya no está pendiente.');
        const vigente = await repo.pagoVigente(db, p.id_pedido);
        if (vigente && vigente.estado === 'APROBADA') throw errores.conflicto('PAGO_YA_APROBADO', 'El pedido ya está pagado.');
        if (vigente) {
          if (!vencido(vigente)) {
            throw errores.conflicto('PAGO_EN_CURSO', `Hay un pago en curso. Si no lo terminó, podrá cambiar a contra entrega después de ${minutosVigencia} minutos.`);
          }
          await repo.actualizarPago(db, vigente.id_pago, { estado: 'ERROR', evento: vigente.evento });
        }
        await repo.actualizarPedidoPago(db, p.id_pedido, { metodoPago: 'CONTRA_ENTREGA', estadoPago: 'NO_APLICA' });
      });
    },

    /**
     * Paso 4 de CU-22: evento «transaction.updated». Solo se acepta con checksum válido y del ambiente configurado (A2),
     * dentro de la tolerancia de tiempo; un evento repetido no se reprocesa (A3).
     */
    async procesarEvento(evento) {
      exigirConfiguracion();
      if (!verificarEvento(evento, wompi.secretoEventos) || evento.environment !== wompi.ambiente) {
        throw new HttpError(401, 'FIRMA_INVALIDA', 'Evento sin firma válida.');
      }
      if (!eventoVigente(evento, { toleranciaSeg: toleranciaEventoSeg })) {
        // 200: un reintento de Wompi traería el mismo timestamp. Queda en la bitácora para revisión.
        await repo.bitacora(pool, { accion: 'PAGO_EVENTO_VENCIDO', idEntidad: null, resultado: 'RECHAZADO' });
        return { resultado: 'EVENTO_VENCIDO' };
      }
      if (evento.event !== 'transaction.updated') return { resultado: 'IGNORADO' };
      const tx = (evento.data && evento.data.transaction) || {};
      const r = await transaccion(pool, (db) => aplicar(db, tx, { origen: 'EVENTO', evento }));
      emitir(r);
      return { resultado: r.resultado };
    },

    /**
     * AT-05-001 · Consulta activa del estado (al volver del checkout o al reabrir la app). `idTransaccion` (del parámetro
     * `id` del retorno) solo sirve para buscar la transacción en Wompi: su referencia, monto y moneda se comprueban.
     */
    async verificar({ usuario, idPedido, body = {} }) {
      const idTx = body.idTransaccion === undefined || body.idTransaccion === null || body.idTransaccion === '' ? null : body.idTransaccion;
      if (idTx !== null && (typeof idTx !== 'string' || !ID_TRANSACCION.test(idTx))) {
        throw errores.datosInvalidos('Identificador de transacción inválido.', { campos: { idTransaccion: 'formato' } });
      }
      const leer = () => transaccion(pool, async (db) => {
        const p = await pedidoDelConsumidor(db, usuario, idPedido);
        const pago = await repo.ultimoPago(db, p.id_pedido);
        return { pedido: p, pago };
      });
      const antes = await leer();
      if (!antes.pago) throw errores.noEncontrado('El pedido no tiene intentos de pago.');
      const id = idTx || antes.pago.id_transaccion;
      const respuesta = (estado, extra) => ({
        pago: pagoPublico(estado.pago), estadoPago: estado.pedido.estado_pago, metodoPago: estado.pedido.metodo_pago, ...extra,
      });
      // Sin id no hay nada que consultar; un intento ya final solo se vuelve a consultar si el retorno trae un id.
      const estadoFinal = !['PENDIENTE', 'ERROR'].includes(antes.pago.estado);
      if (!id || (estadoFinal && !idTx)) {
        return respuesta(antes, { consultado: false, motivo: id ? 'ESTADO_FINAL' : 'SIN_TRANSACCION' });
      }
      if (consultaReciente(antes.pedido.id_pedido)) {
        return respuesta(antes, { consultado: false, motivo: 'CONSULTA_RECIENTE' });
      }
      let tx;
      try {
        tx = await api.consultarTransaccion(id);
      } catch (err) {
        return respuesta(antes, { consultado: false, motivo: err.codigo || 'WOMPI_NO_DISPONIBLE' });
      }
      const pagoTx = await transaccion(pool, (db) => repo.pagoPorReferencia(db, tx.reference));
      if (!pagoTx || pagoTx.id_pedido !== antes.pedido.id_pedido) {
        throw errores.conflicto('TRANSACCION_AJENA', 'La transacción no corresponde a este pedido.');
      }
      const r = await transaccion(pool, (db) => aplicar(db, tx, { origen: 'CONSULTA' }));
      emitir(r);
      const despues = await leer();
      return respuesta(despues, { consultado: true, resultado: r.resultado });
    },

    /**
     * AT-05-001 · Conciliación: revisa los intentos PENDIENTE con más de `minutosMinimos`. Con transacción registrada
     * consulta a Wompi; sin transacción y pasada la vigencia del checkout, los marca vencidos.
     */
    async conciliar({ minutosMinimos = 5, limite = 200 } = {}) {
      const pendientes = await repo.pendientesAntiguos(pool, { minutos: minutosMinimos, limite });
      const res = { revisados: pendientes.length, actualizados: 0, vencidos: 0, sinCambio: 0, errores: 0 };
      for (const p of pendientes) {
        try {
          if (p.id_transaccion && api.configurado) {
            const tx = await api.consultarTransaccion(p.id_transaccion);
            if (tx.reference !== p.referencia) { res.errores += 1; continue; }
            const r = await transaccion(pool, (db) => aplicar(db, tx, { origen: 'CONCILIACION' }));
            emitir(r);
            if (r.resultado === 'ACTUALIZADO') res.actualizados += 1; else res.sinCambio += 1;
          } else if (vencido(p)) {
            const n = await transaccion(pool, (db) => repo.vencerPendiente(db, p.id_pago));
            if (n) {
              await repo.bitacora(pool, { accion: 'PAGO_INTENTO_VENCIDO', idEntidad: p.id_pago, resultado: 'EXITOSO' });
              res.vencidos += 1;
            } else res.sinCambio += 1;
          } else res.sinCambio += 1;
        } catch {
          res.errores += 1;
        }
      }
      return res;
    },
  };
}

module.exports = { createPagosService, decidirTransicion };
