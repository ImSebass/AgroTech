'use strict';

const crypto = require('node:crypto');
const {
  firmaIntegridad, urlCheckout, eventoVigente, createClienteWompi, urlApiPorAmbiente,
} = require('../../src/modules/pagos/wompi');
const { decidirTransicion } = require('../../src/modules/pagos/pagos.service');

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

describe('Firma de integridad y URL del checkout (AT-05-001)', () => {
  test('sin expiración: referencia + monto + moneda + secreto', () => {
    expect(firmaIntegridad({ referencia: 'R1', montoCentavos: 500, secretoIntegridad: 's' })).toBe(sha('R1500COPs'));
  });

  test('con expiración: la fecha va entre la moneda y el secreto (docs.wompi.co, Widget & Checkout Web)', () => {
    const expiracion = '2026-12-10T05:00:00.000Z';
    expect(firmaIntegridad({ referencia: 'R1', montoCentavos: 500, expiracion, secretoIntegridad: 's' }))
      .toBe(sha(`R1500COP${expiracion}s`));
  });

  test('la URL lleva expiration-time cuando hay expiración', () => {
    const u = new URL(urlCheckout({
      urlBase: 'https://checkout.wompi.co/p/', llavePublica: 'pub', referencia: 'R1', montoCentavos: 500, firma: 'f',
      expiracion: '2026-12-10T05:00:00.000Z',
    }));
    expect(u.searchParams.get('expiration-time')).toBe('2026-12-10T05:00:00.000Z');
  });
});

describe('Antigüedad del evento', () => {
  const ahoraSeg = 1_800_000_000;
  const toleranciaSeg = 26 * 3600;
  test('acepta un evento reciente y uno reintentado dentro de la tolerancia', () => {
    expect(eventoVigente({ timestamp: ahoraSeg - 10 }, { ahoraSeg, toleranciaSeg })).toBe(true);
    expect(eventoVigente({ timestamp: ahoraSeg - 24 * 3600 }, { ahoraSeg, toleranciaSeg })).toBe(true);
  });
  test('rechaza un evento viejo, uno del futuro y un timestamp que no es entero', () => {
    expect(eventoVigente({ timestamp: ahoraSeg - toleranciaSeg - 1 }, { ahoraSeg, toleranciaSeg })).toBe(false);
    expect(eventoVigente({ timestamp: ahoraSeg + 301 }, { ahoraSeg, toleranciaSeg })).toBe(false);
    expect(eventoVigente({ timestamp: '1800000000' }, { ahoraSeg, toleranciaSeg })).toBe(false);
    expect(eventoVigente({}, { ahoraSeg, toleranciaSeg })).toBe(false);
  });
});

describe('Cliente de la API de Wompi (consulta activa)', () => {
  const respuesta = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

  test('URL de la API según el ambiente', () => {
    expect(urlApiPorAmbiente('test')).toBe('https://sandbox.wompi.co/v1');
    expect(urlApiPorAmbiente('prod')).toBe('https://production.wompi.co/v1');
  });

  test('consulta la transacción con la llave privada y normaliza la respuesta', async () => {
    const llamadas = [];
    const fetch = async (url, opciones) => {
      llamadas.push({ url, opciones });
      return respuesta(200, { data: { id: 'tx-1', reference: 'R1', status: 'APPROVED', amount_in_cents: 500, currency: 'COP', payment_method_type: 'NEQUI', extra: 'x' } });
    };
    const c = createClienteWompi({ urlApi: 'https://sandbox.wompi.co/v1', llavePrivada: 'prv_test_x', fetch });
    expect(c.configurado).toBe(true);
    const tx = await c.consultarTransaccion('tx-1');
    expect(tx).toEqual({ id: 'tx-1', reference: 'R1', status: 'APPROVED', amount_in_cents: 500, currency: 'COP', payment_method_type: 'NEQUI' });
    expect(llamadas[0].url).toBe('https://sandbox.wompi.co/v1/transactions/tx-1');
    expect(llamadas[0].opciones.headers.Authorization).toBe('Bearer prv_test_x');
    expect(llamadas[0].opciones.signal).toBeDefined();
  });

  test('sin llave privada no está configurado y no llama a la red', async () => {
    let llamado = false;
    const c = createClienteWompi({ urlApi: 'https://sandbox.wompi.co/v1', llavePrivada: '', fetch: async () => { llamado = true; } });
    expect(c.configurado).toBe(false);
    await expect(c.consultarTransaccion('tx-1')).rejects.toMatchObject({ codigo: 'WOMPI_SIN_LLAVE_PRIVADA' });
    expect(llamado).toBe(false);
  });

  test('rechaza un id con caracteres fuera de [A-Za-z0-9_-] sin llamar a la red', async () => {
    let llamado = false;
    const c = createClienteWompi({ urlApi: 'u', llavePrivada: 'prv', fetch: async () => { llamado = true; } });
    await expect(c.consultarTransaccion('../admin')).rejects.toMatchObject({ codigo: 'TRANSACCION_INVALIDA' });
    expect(llamado).toBe(false);
  });

  test('404 → TRANSACCION_NO_ENCONTRADA; 5xx o red caída → WOMPI_NO_DISPONIBLE, sin la llave en el mensaje', async () => {
    const c404 = createClienteWompi({ urlApi: 'u', llavePrivada: 'prv_secreta', fetch: async () => respuesta(404, {}) });
    await expect(c404.consultarTransaccion('tx-1')).rejects.toMatchObject({ codigo: 'TRANSACCION_NO_ENCONTRADA' });
    const c500 = createClienteWompi({ urlApi: 'u', llavePrivada: 'prv_secreta', fetch: async () => respuesta(502, {}) });
    await expect(c500.consultarTransaccion('tx-1')).rejects.toMatchObject({ codigo: 'WOMPI_NO_DISPONIBLE' });
    const caida = createClienteWompi({ urlApi: 'u', llavePrivada: 'prv_secreta', fetch: async () => { throw new Error('ECONNREFUSED'); } });
    const err = await caida.consultarTransaccion('tx-1').catch((e) => e);
    expect(err.codigo).toBe('WOMPI_NO_DISPONIBLE');
    expect(String(err.message)).not.toContain('prv_secreta');
  });

  test('una respuesta sin los campos obligatorios no se acepta', async () => {
    const c = createClienteWompi({ urlApi: 'u', llavePrivada: 'prv', fetch: async () => respuesta(200, { data: { id: 'tx-1' } }) });
    await expect(c.consultarTransaccion('tx-1')).rejects.toMatchObject({ codigo: 'WOMPI_RESPUESTA_INVALIDA' });
  });
});

describe('Máquina de estados del pago (una sola, para el evento y la consulta)', () => {
  test.each([
    ['PENDIENTE', 'APROBADA', true],
    ['PENDIENTE', 'RECHAZADA', true],
    ['PENDIENTE', 'ERROR', true],
    ['APROBADA', 'ANULADA', true],
    ['ERROR', 'APROBADA', true],
    ['APROBADA', 'RECHAZADA', false],
    ['RECHAZADA', 'APROBADA', false],
    ['ANULADA', 'APROBADA', false],
    ['PENDIENTE', 'PENDIENTE', false],
    ['RECHAZADA', 'ERROR', false],
  ])('misma transacción · %s → %s: cambia=%s', (actual, nuevo, cambia) => {
    expect(decidirTransicion(actual, nuevo)).toBe(cambia);
  });

  // Otra transacción sobre la misma referencia (reintento dentro del checkout): el dinero recibido nunca se ignora,
  // pero un rechazo de otra transacción no deshace nada.
  test.each([
    ['RECHAZADA', 'APROBADA', true],
    ['ANULADA', 'APROBADA', true],
    ['ERROR', 'APROBADA', true],
    ['APROBADA', 'RECHAZADA', false],
    ['APROBADA', 'ANULADA', false],
    ['RECHAZADA', 'ERROR', false],
  ])('otra transacción · %s → %s: cambia=%s', (actual, nuevo, cambia) => {
    expect(decidirTransicion(actual, nuevo, { otraTransaccion: true })).toBe(cambia);
  });
});
