'use strict';

const crypto = require('node:crypto');

/**
 * Integración con la pasarela Wompi (ADR-001). Sin SDK: SHA-256 del módulo crypto y fetch nativo de Node.
 * Referencias (consultadas el 2026-12-10): docs.wompi.co → Widget & Checkout Web (firma de integridad,
 * expiration-time, redirect-url), Eventos (checksum, reintentos) y Transacciones (consulta con llave privada).
 */

const sha256 = (texto) => crypto.createHash('sha256').update(texto, 'utf8').digest('hex');

/**
 * Firma de integridad: SHA-256(referencia + monto en centavos + moneda [+ fecha de expiración] + secreto de integridad).
 * Con expiration-time la fecha va entre la moneda y el secreto.
 */
function firmaIntegridad({ referencia, montoCentavos, moneda = 'COP', expiracion, secretoIntegridad }) {
  return sha256(`${referencia}${montoCentavos}${moneda}${expiracion || ''}${secretoIntegridad}`);
}

/** URL del Web Checkout (redirección). La app la abre en el navegador del sistema. */
function urlCheckout({ urlBase, llavePublica, referencia, montoCentavos, moneda = 'COP', firma, urlRetorno, expiracion }) {
  const params = new URLSearchParams({
    'public-key': llavePublica,
    currency: moneda,
    'amount-in-cents': String(montoCentavos),
    reference: referencia,
    'signature:integrity': firma,
  });
  if (urlRetorno) params.set('redirect-url', urlRetorno);
  if (expiracion) params.set('expiration-time', expiracion);
  return `${urlBase}?${params.toString()}`;
}

/** Lee "transaction.id" dentro de data. */
function valorEn(obj, ruta) {
  return ruta.split('.').reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj);
}

/**
 * Verifica el checksum de un evento:
 * SHA-256(valores de signature.properties en orden + timestamp + secreto de eventos) = signature.checksum.
 * Comparación en tiempo constante. Devuelve false ante cualquier dato faltante.
 */
function verificarEvento(evento, secretoEventos) {
  const props = evento && evento.signature && evento.signature.properties;
  const recibido = evento && evento.signature && evento.signature.checksum;
  if (!Array.isArray(props) || !props.length || typeof recibido !== 'string' || evento.timestamp === undefined) return false;
  const valores = props.map((p) => valorEn(evento.data, p));
  if (valores.some((v) => v === undefined || v === null)) return false;
  const calculado = sha256(`${valores.join('')}${evento.timestamp}${secretoEventos}`);
  const a = Buffer.from(calculado, 'hex');
  const b = Buffer.from(recibido.toLowerCase(), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Antigüedad del evento (el timestamp UNIX va firmado). Wompi reintenta hasta 24 h después de un fallo, así que la
 * tolerancia debe superar ese plazo. Un evento con más de `adelantoSeg` en el futuro también se rechaza.
 */
function eventoVigente(evento, { ahoraSeg = Math.floor(Date.now() / 1000), toleranciaSeg, adelantoSeg = 300 }) {
  const ts = evento && evento.timestamp;
  if (!Number.isInteger(ts)) return false;
  return ts >= ahoraSeg - toleranciaSeg && ts <= ahoraSeg + adelantoSeg;
}

/** Estado de la transacción en Wompi → estado_transaccion de AgroTech. */
const ESTADOS = Object.freeze({ APPROVED: 'APROBADA', DECLINED: 'RECHAZADA', VOIDED: 'ANULADA', ERROR: 'ERROR', PENDING: 'PENDIENTE' });

const URL_API = Object.freeze({ test: 'https://sandbox.wompi.co/v1', prod: 'https://production.wompi.co/v1' });
function urlApiPorAmbiente(ambiente) {
  return URL_API[ambiente] || URL_API.test;
}

class ErrorWompi extends Error {
  constructor(codigo, mensaje) {
    super(mensaje);
    this.codigo = codigo;
  }
}

const ID_TRANSACCION = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Cliente de la API de Wompi para la consulta activa del estado (GET /transactions/{id}, llave privada desde el backend).
 * `fetch` es inyectable: las pruebas usan un doble y nunca salen a la red.
 */
function createClienteWompi({ urlApi, llavePrivada, fetch = globalThis.fetch, timeoutMs = 8000 }) {
  const configurado = Boolean(llavePrivada && urlApi && fetch);
  return {
    configurado,
    async consultarTransaccion(idTransaccion) {
      if (!configurado) throw new ErrorWompi('WOMPI_SIN_LLAVE_PRIVADA', 'La consulta activa a Wompi no está configurada.');
      if (typeof idTransaccion !== 'string' || !ID_TRANSACCION.test(idTransaccion)) {
        throw new ErrorWompi('TRANSACCION_INVALIDA', 'Identificador de transacción inválido.');
      }
      let res;
      try {
        res = await fetch(`${urlApi}/transactions/${encodeURIComponent(idTransaccion)}`, {
          method: 'GET',
          headers: { Accept: 'application/json', Authorization: `Bearer ${llavePrivada}` },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new ErrorWompi('WOMPI_NO_DISPONIBLE', 'No fue posible consultar la pasarela de pagos.');
      }
      if (res.status === 404) throw new ErrorWompi('TRANSACCION_NO_ENCONTRADA', 'La pasarela no reconoce la transacción.');
      if (!res.ok) throw new ErrorWompi('WOMPI_NO_DISPONIBLE', `La pasarela respondió ${res.status}.`);
      let cuerpo;
      try { cuerpo = await res.json(); } catch { cuerpo = null; }
      const d = cuerpo && cuerpo.data;
      if (!d || typeof d.id !== 'string' || typeof d.reference !== 'string' || typeof d.status !== 'string'
        || !Number.isInteger(d.amount_in_cents)) {
        throw new ErrorWompi('WOMPI_RESPUESTA_INVALIDA', 'Respuesta de la pasarela incompleta.');
      }
      return {
        id: d.id, reference: d.reference, status: d.status, amount_in_cents: d.amount_in_cents,
        currency: d.currency, payment_method_type: d.payment_method_type,
      };
    },
  };
}

module.exports = {
  firmaIntegridad, urlCheckout, verificarEvento, eventoVigente, sha256, ESTADOS,
  createClienteWompi, urlApiPorAmbiente, ErrorWompi,
};
