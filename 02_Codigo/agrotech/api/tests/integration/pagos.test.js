'use strict';

const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const request = require('supertest');
const { pool } = require('../../src/db/pool');
const { migrate } = require('../../src/db/migrate');
const { createApp } = require('../../src/app');
const config = require('../../src/config/env');
const { crearAyudas, eventoWompi } = require('./ayudas');
const { vaciarUsuarios } = require('./limpiar');

const app = createApp({ pool });
const { cuenta, producto, confirmar, get, patch, post } = crearAyudas(app);
const SECRETO = config.wompi.secretoEventos;
const enviarEvento = (evento) => request(app).post('/api/v1/pagos/wompi/eventos').send(evento);

let rosa; let andres; let papa; let pedido;

beforeAll(async () => { await migrate({ log: () => {} }); });

beforeEach(async () => {
  await vaciarUsuarios(pool);
  await fs.rm(config.fotos.dir, { recursive: true, force: true });
  rosa = await cuenta('Rosa', 'PRODUCTOR', '3105551234');
  andres = await cuenta('Andres', 'CONSUMIDOR', '3205550000', 'Cúcuta');
  papa = await producto(rosa.token, { nombre: 'Papa pastusa', categoria: 'TUBERCULOS', unidad: 'bulto', precio: 85000, stock: 20 });
  const r = await confirmar(andres.token, crypto.randomUUID(), { items: [{ idProducto: papa.id, cantidad: 2 }], metodoPago: 'EN_LINEA' });
  pedido = r.body.pedidos[0];
});

afterAll(async () => {
  await fs.rm(config.fotos.dir, { recursive: true, force: true });
  await pool.end();
});

async function iniciarPago() {
  const r = await post(andres.token, `/pedidos/${pedido.id}/pago`);
  return { ...r.body, status: r.status, url: r.body.urlCheckout && new URL(r.body.urlCheckout) };
}

describe('POST /api/v1/pedidos/{id}/pago (CU-22)', () => {
  test('el pedido en línea nace con pago pendiente y el productor no puede aceptarlo', async () => {
    expect(pedido).toMatchObject({ metodoPago: 'EN_LINEA', estadoPago: 'PENDIENTE' });
    const r = await patch(rosa.token, `/pedidos/${pedido.id}/estado`, { estado: 'ACEPTADO' });
    expect(r.status).toBe(409);
    expect(r.body.error.codigo).toBe('PAGO_NO_APROBADO');
  });

  test('devuelve la URL del checkout con monto calculado en el servidor y firma de integridad', async () => {
    const r = await iniciarPago();
    expect(r.status).toBe(201);
    const q = r.url.searchParams;
    expect(`${r.url.origin}${r.url.pathname}`).toBe('https://checkout.wompi.co/p/');
    expect(q.get('public-key')).toBe(config.wompi.llavePublica);
    expect(q.get('currency')).toBe('COP');
    expect(q.get('amount-in-cents')).toBe('17000000');          // 2 × 85.000 × 100
    // AT-05-001: el checkout caduca (expiration-time) y la fecha entra en la firma entre la moneda y el secreto.
    const expiracion = q.get('expiration-time');
    expect(new Date(expiracion).toISOString()).toBe(expiracion);
    const minutos = (new Date(expiracion).getTime() - Date.now()) / 60000;
    expect(minutos).toBeGreaterThan(config.wompi.minutosVigencia - 1);
    expect(minutos).toBeLessThanOrEqual(config.wompi.minutosVigencia);
    const esperada = crypto.createHash('sha256').update(`${q.get('reference')}17000000COP${expiracion}${config.wompi.secretoIntegridad}`).digest('hex');
    expect(q.get('signature:integrity')).toBe(esperada);
    // reintentar reutiliza el mismo intento vigente
    const otra = await iniciarPago();
    expect(otra.status).toBe(200);
    expect(otra.pago.referencia).toBe(r.pago.referencia);
  });

  test('IDOR (AT-05-002): otro consumidor no puede iniciar el pago ni cambiar el método de un pedido ajeno', async () => {
    const otro = await cuenta('Otro', 'CONSUMIDOR', '3205559999');
    expect((await post(otro.token, `/pedidos/${pedido.id}/pago`)).status).toBe(404);
    expect((await patch(otro.token, `/pedidos/${pedido.id}/pago`, { metodoPago: 'CONTRA_ENTREGA' })).status).toBe(404);
    expect((await post(rosa.token, `/pedidos/${pedido.id}/pago`)).status).toBe(403);
    const vigente = (await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido;
    expect(vigente).toMatchObject({ metodoPago: 'EN_LINEA', estadoPago: 'PENDIENTE' });
    expect(vigente.pago).toBeNull(); // no se creó ningún intento de pago
  });

  test('un pedido contra entrega no se paga en línea', async () => {
    const r = await confirmar(andres.token, crypto.randomUUID(), { items: [{ idProducto: papa.id, cantidad: 1 }] });
    const p = await post(andres.token, `/pedidos/${r.body.pedidos[0].id}/pago`);
    expect(p.status).toBe(409);
    expect(p.body.error.codigo).toBe('METODO_CONTRA_ENTREGA');
  });
});

describe('POST /api/v1/pagos/wompi/eventos', () => {
  test('CP-18 (aprobada): el evento firmado aprueba el pago y el productor ya puede aceptar; un repetido no se reprocesa', async () => {
    const { pago } = await iniciarPago();
    const evento = eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO, metodo: 'NEQUI' });
    const r = await enviarEvento(evento);
    expect(r.status).toBe(200);
    expect(r.body.resultado).toBe('ACTUALIZADO');
    const d = await get(andres.token, `/pedidos/${pedido.id}`);
    expect(d.body.pedido).toMatchObject({ estadoPago: 'APROBADO', pago: { estado: 'APROBADA', medio: 'NEQUI' } });
    expect((await patch(rosa.token, `/pedidos/${pedido.id}/estado`, { estado: 'ACEPTADO' })).status).toBe(200);

    expect((await enviarEvento(evento)).body.resultado).toBe('REPETIDO');
    const bit = await pool.query("SELECT count(*)::int AS n FROM bitacora WHERE accion = 'PAGO_APROBADA'");
    expect(bit.rows[0].n).toBe(1);
  });

  test('CP-18 (rechazada): queda rechazado; se puede reintentar con otra referencia o cambiar a contra entrega', async () => {
    const { pago } = await iniciarPago();
    await enviarEvento(eventoWompi({ status: 'DECLINED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO }));
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido.estadoPago).toBe('RECHAZADO');

    const otro = await iniciarPago();
    expect(otro.status).toBe(201);
    expect(otro.pago.referencia).not.toBe(pago.referencia);
    await enviarEvento(eventoWompi({ status: 'DECLINED', reference: otro.pago.referencia, amount: otro.pago.montoCentavos, secreto: SECRETO }));

    const c = await patch(andres.token, `/pedidos/${pedido.id}/pago`, { metodoPago: 'CONTRA_ENTREGA' });
    expect(c.status).toBe(200);
    expect(c.body.pedido).toMatchObject({ metodoPago: 'CONTRA_ENTREGA', estadoPago: 'NO_APLICA' });
    expect((await patch(rosa.token, `/pedidos/${pedido.id}/estado`, { estado: 'ACEPTADO' })).status).toBe(200);
  });

  test('CP-19: firma alterada o ambiente distinto → 401 sin cambios', async () => {
    const { pago } = await iniciarPago();
    const alterado = eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: 'otro-secreto' });
    expect((await enviarEvento(alterado)).status).toBe(401);
    const prod = eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO, environment: 'prod' });
    expect((await enviarEvento(prod)).status).toBe(401);
    const cambiado = eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO });
    cambiado.data.transaction.status = 'APPROVED';
    cambiado.data.transaction.amount_in_cents = 100;   // monto alterado después de firmar
    expect((await enviarEvento(cambiado)).status).toBe(401);
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido.estadoPago).toBe('PENDIENTE');
  });

  test('un monto distinto al del pedido (aunque esté firmado) no aprueba el pago', async () => {
    const { pago } = await iniciarPago();
    const r = await enviarEvento(eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: 100, secreto: SECRETO }));
    expect(r.body.resultado).toBe('MONTO_DISTINTO');
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido.estadoPago).toBe('PENDIENTE');
  });

  test('con un pago en curso de menos de 30 min no se puede cambiar a contra entrega', async () => {
    await iniciarPago();
    const r = await patch(andres.token, `/pedidos/${pedido.id}/pago`, { metodoPago: 'CONTRA_ENTREGA' });
    expect(r.status).toBe(409);
    expect(r.body.error.codigo).toBe('PAGO_EN_CURSO');
  });

  test('un pago aprobado tarde sobre un intento abandonado se registra y el pedido vuelve a "en línea"', async () => {
    const { pago } = await iniciarPago();
    await pool.query("UPDATE pago SET creado_en = now() - interval '31 minutes' WHERE referencia = $1", [pago.referencia]);
    expect((await patch(andres.token, `/pedidos/${pedido.id}/pago`, { metodoPago: 'CONTRA_ENTREGA' })).status).toBe(200);
    await enviarEvento(eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO }));
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido).toMatchObject({ metodoPago: 'EN_LINEA', estadoPago: 'APROBADO' });
  });

  test('GET /pagos/retorno devuelve al usuario a la app', async () => {
    const r = await request(app).get('/api/v1/pagos/retorno?id=12345-abc');
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe('agrotech://consumidor/pago?id=12345-abc');
  });

  test('AT-05-001: el retorno no es una redirección abierta ni cambia nada, con cualquier parámetro', async () => {
    const casos = ['?id=https://malo.example/x', '?id=%22%3E%3Cscript%3E', '?id[]=a&id[]=b', '?redirect=https://malo.example', `?id=${'a'.repeat(200)}`];
    for (const q of casos) {
      const r = await request(app).get(`/api/v1/pagos/retorno${q}`);
      expect(r.status).toBe(302);
      expect(r.headers.location).toMatch(/^agrotech:\/\/consumidor\/pago(\?id=[\w-]{1,64})?$/);
    }
    const { pago } = await iniciarPago();
    await request(app).get(`/api/v1/pagos/retorno?id=tx-1&status=APPROVED&reference=${pago.referencia}`);
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido.estadoPago).toBe('PENDIENTE');
  });

  test('AT-05-001: un evento con timestamp fuera de la tolerancia (aunque esté bien firmado) no cambia nada', async () => {
    const { pago } = await iniciarPago();
    const viejo = Math.floor(Date.now() / 1000) - config.wompi.toleranciaEventoSeg - 60;
    const r = await enviarEvento(eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO, timestamp: viejo }));
    expect(r.status).toBe(200);                          // 200: un reintento de Wompi tampoco serviría
    expect(r.body.resultado).toBe('EVENTO_VENCIDO');
    const futuro = Math.floor(Date.now() / 1000) + 3600;
    expect((await enviarEvento(eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO, timestamp: futuro }))).body.resultado).toBe('EVENTO_VENCIDO');
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido.estadoPago).toBe('PENDIENTE');
    const bit = await pool.query("SELECT count(*)::int AS n FROM bitacora WHERE accion = 'PAGO_EVENTO_VENCIDO'");
    expect(bit.rows[0].n).toBe(2);
  });

  test('AT-05-001: el dinero tardío de un intento vencido, con otro intento abierto, se registra (200) y anula el abierto', async () => {
    const { pago } = await iniciarPago();
    await pool.query("UPDATE pago SET creado_en = now() - make_interval(mins => $2) WHERE referencia = $1", [pago.referencia, config.wompi.minutosVigencia + 1]);
    const otro = await iniciarPago();                     // el primero pasa a ERROR y se abre otro (ux_pago_vigente)
    const r = await enviarEvento(eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO }));
    expect(r.status).toBe(200);
    expect(r.body.resultado).toBe('ACTUALIZADO');
    const estados = await pool.query('SELECT referencia, estado FROM pago WHERE id_pedido = $1', [pedido.id]);
    const de = Object.fromEntries(estados.rows.map((f) => [f.referencia, f.estado]));
    expect(de).toEqual({ [pago.referencia]: 'APROBADA', [otro.pago.referencia]: 'ERROR' });
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido.estadoPago).toBe('APROBADO');
    // El intento anulado ya no puede cobrarse otra vez desde la app.
    expect((await iniciarPago()).status).toBe(409);
  });

  test('AT-05-001: una aprobación sobre una referencia rechazada (reintento en el checkout) no se pierde', async () => {
    const { pago } = await iniciarPago();
    await enviarEvento(eventoWompi({ status: 'DECLINED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO }));
    const r = await enviarEvento(eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO }));
    expect(r.body.resultado).toBe('ACTUALIZADO');
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido).toMatchObject({ estadoPago: 'APROBADO', pago: { estado: 'APROBADA' } });
  });

  test('AT-05-001: un segundo cobro aprobado del mismo pedido queda como duplicado para reembolso, sin romper el evento', async () => {
    const { pago } = await iniciarPago();
    await enviarEvento(eventoWompi({ status: 'DECLINED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO }));
    const otro = await iniciarPago();
    await enviarEvento(eventoWompi({ status: 'APPROVED', reference: otro.pago.referencia, amount: otro.pago.montoCentavos, secreto: SECRETO }));
    // Más tarde se aprueba también la primera referencia: ya hay un cobro aprobado.
    const tardio = eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO });
    const r = await enviarEvento(tardio);
    expect(r.status).toBe(200);
    expect(r.body.resultado).toBe('DUPLICADO');
    expect((await enviarEvento(tardio)).body.resultado).toBe('REPETIDO');
    const dup = await pool.query("SELECT count(*)::int AS n FROM bitacora WHERE accion = 'PAGO_DUPLICADO' AND resultado = 'REVISAR'");
    expect(dup.rows[0].n).toBe(1);
    const vigentes = await pool.query("SELECT referencia FROM pago WHERE id_pedido = $1 AND estado = 'APROBADA'", [pedido.id]);
    expect(vigentes.rows.map((f) => f.referencia)).toEqual([otro.pago.referencia]);
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido.estadoPago).toBe('APROBADO');
  });

  test('AT-05-001: un intento vencido no se reutiliza; se crea otro con nueva referencia', async () => {
    const { pago } = await iniciarPago();
    await pool.query("UPDATE pago SET creado_en = now() - make_interval(mins => $2) WHERE referencia = $1", [pago.referencia, config.wompi.minutosVigencia + 1]);
    const otro = await iniciarPago();
    expect(otro.status).toBe(201);
    expect(otro.pago.referencia).not.toBe(pago.referencia);
    const viejo = await pool.query('SELECT estado FROM pago WHERE referencia = $1', [pago.referencia]);
    expect(viejo.rows[0].estado).toBe('ERROR');
  });
});

/**
 * AT-05-001 · Consulta activa del estado. La API de Wompi se sustituye por un doble: ninguna prueba sale a la red.
 */
describe('POST /api/v1/pagos/pedidos/{id}/verificar (consulta activa)', () => {
  const transacciones = new Map();
  const consultas = [];
  const dobleApi = {
    configurado: true,
    async consultarTransaccion(id) {
      consultas.push(id);
      if (!transacciones.has(id)) { const e = new Error('no existe'); e.codigo = 'TRANSACCION_NO_ENCONTRADA'; throw e; }
      return transacciones.get(id);
    },
  };
  // Sin pausa entre consultas, salvo en la prueba que la comprueba.
  const appDoble = createApp({ pool, wompi: { ...config.wompi, api: dobleApi, segundosEntreConsultas: 0 } });
  const verificar = (token, idPedido, body = {}) => request(appDoble).post(`/api/v1/pagos/pedidos/${idPedido}/verificar`)
    .set('Authorization', `Bearer ${token}`).send(body);
  const iniciarEn = async () => (await request(appDoble).post(`/api/v1/pedidos/${pedido.id}/pago`).set('Authorization', `Bearer ${andres.token}`)).body;
  const tx = (pago, status, extra = {}) => ({ id: `tx-${crypto.randomUUID()}`, reference: pago.referencia, status, amount_in_cents: pago.montoCentavos, currency: 'COP', payment_method_type: 'PSE', ...extra });

  beforeEach(() => { transacciones.clear(); consultas.length = 0; });

  test('con el id del retorno, la consulta aprueba el pago (sin esperar el evento) y es idempotente', async () => {
    const { pago } = await iniciarEn();
    const t = tx(pago, 'APPROVED');
    transacciones.set(t.id, t);
    const r = await verificar(andres.token, pedido.id, { idTransaccion: t.id });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ consultado: true, pago: { estado: 'APROBADA', medio: 'PSE' }, estadoPago: 'APROBADO' });
    expect((await patch(rosa.token, `/pedidos/${pedido.id}/estado`, { estado: 'ACEPTADO' })).status).toBe(200);
    // el evento que llega después ya no cambia nada
    const ev = await enviarEvento(eventoWompi({ id: t.id, status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO }));
    expect(ev.body.resultado).toBe('REPETIDO');
    const bit = await pool.query("SELECT count(*)::int AS n FROM bitacora WHERE accion = 'PAGO_APROBADA'");
    expect(bit.rows[0].n).toBe(1);
  });

  test('consultas seguidas del mismo pedido: solo la primera sale a Wompi dentro de la pausa mínima', async () => {
    const appPausa = createApp({ pool, wompi: { ...config.wompi, api: dobleApi, segundosEntreConsultas: 60 } });
    const { pago } = await iniciarEn();
    const t = tx(pago, 'PENDING');
    transacciones.set(t.id, t);
    const pedir = () => request(appPausa).post(`/api/v1/pagos/pedidos/${pedido.id}/verificar`)
      .set('Authorization', `Bearer ${andres.token}`).send({ idTransaccion: t.id });
    expect((await pedir()).body.consultado).toBe(true);
    const segunda = await pedir();
    expect(segunda.status).toBe(200);
    expect(segunda.body).toMatchObject({ consultado: false, motivo: 'CONSULTA_RECIENTE', estadoPago: 'PENDIENTE' });
    expect(consultas).toEqual([t.id]);
  });

  test('una transacción de otra referencia, otro monto u otra moneda no cambia el pago (CA-2)', async () => {
    const { pago } = await iniciarEn();
    const ajena = tx(pago, 'APPROVED', { reference: 'AGRO-otra' });
    const barata = tx(pago, 'APPROVED', { amount_in_cents: 100 });
    const dolares = tx(pago, 'APPROVED', { currency: 'USD' });
    [ajena, barata, dolares].forEach((t) => transacciones.set(t.id, t));
    expect((await verificar(andres.token, pedido.id, { idTransaccion: ajena.id })).status).toBe(409);
    const r2 = await verificar(andres.token, pedido.id, { idTransaccion: barata.id });
    expect(r2.body.pago.estado).toBe('ERROR');           // monto distinto: queda en error y en la bitácora
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido.estadoPago).not.toBe('APROBADO');
    const { pago: p2 } = await iniciarEn();
    transacciones.set(dolares.id, { ...dolares, reference: p2.referencia });
    expect((await verificar(andres.token, pedido.id, { idTransaccion: dolares.id })).body.estadoPago).not.toBe('APROBADO');
  });

  test('sin id usa el ya registrado; sin ninguno devuelve el estado actual sin consultar', async () => {
    await iniciarEn();
    const r = await verificar(andres.token, pedido.id);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ consultado: false, pago: { estado: 'PENDIENTE' }, estadoPago: 'PENDIENTE' });
    expect(consultas).toHaveLength(0);
  });

  test('si Wompi no responde, devuelve el estado guardado con consultado=false', async () => {
    const { pago } = await iniciarEn();
    const r = await verificar(andres.token, pedido.id, { idTransaccion: 'tx-inexistente' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ consultado: false, motivo: 'TRANSACCION_NO_ENCONTRADA', pago: { referencia: pago.referencia, estado: 'PENDIENTE' } });
  });

  test('solo el consumidor dueño del pedido puede verificarlo; un id con caracteres raros es 400', async () => {
    await iniciarEn();
    const otro = await cuenta('Otro', 'CONSUMIDOR', '3205559999');
    expect((await verificar(otro.token, pedido.id)).status).toBe(404);
    expect((await verificar(rosa.token, pedido.id)).status).toBe(403);
    expect((await request(appDoble).post(`/api/v1/pagos/pedidos/${pedido.id}/verificar`).send({})).status).toBe(401);
    expect((await verificar(andres.token, pedido.id, { idTransaccion: '../x' })).status).toBe(400);
  });

  test('conciliar(): consulta los pendientes con transacción y vence los que pasaron su vigencia sin transacción', async () => {
    const { pagosService } = appDoble.locals.servicios;
    const { pago } = await iniciarEn();
    const t = tx(pago, 'DECLINED');
    transacciones.set(t.id, t);
    await pool.query("UPDATE pago SET id_transaccion = $2, creado_en = now() - interval '10 minutes' WHERE referencia = $1", [pago.referencia, t.id]);
    // segundo pedido con un intento abandonado y vencido
    const r2 = await confirmar(andres.token, crypto.randomUUID(), { items: [{ idProducto: papa.id, cantidad: 1 }], metodoPago: 'EN_LINEA' });
    const pago2 = (await post(andres.token, `/pedidos/${r2.body.pedidos[0].id}/pago`)).body.pago;
    await pool.query("UPDATE pago SET creado_en = now() - make_interval(mins => $2) WHERE referencia = $1", [pago2.referencia, config.wompi.minutosVigencia + 60]);

    const res = await pagosService.conciliar({ minutosMinimos: 5 });
    expect(res).toMatchObject({ revisados: 2, actualizados: 1, vencidos: 1, errores: 0 });
    expect((await get(andres.token, `/pedidos/${pedido.id}`)).body.pedido.estadoPago).toBe('RECHAZADO');
    const p2 = await pool.query('SELECT estado FROM pago WHERE referencia = $1', [pago2.referencia]);
    expect(p2.rows[0].estado).toBe('ERROR');
  });

  test('al cancelar el pedido, el intento pendiente queda anulado en AgroTech', async () => {
    const { pago } = await iniciarEn();
    const c = await request(appDoble).post(`/api/v1/pedidos/${pedido.id}/cancelar`).set('Authorization', `Bearer ${andres.token}`).send({ motivo: 'Ya no lo necesito' });
    expect(c.status).toBe(200);
    let estado;
    for (let i = 0; i < 50; i++) {
      estado = (await pool.query('SELECT estado FROM pago WHERE referencia = $1', [pago.referencia])).rows[0].estado;
      if (estado !== 'PENDIENTE') break;
      await new Promise((ok) => setTimeout(ok, 20));
    }
    expect(estado).toBe('ERROR');
    const bit = await pool.query("SELECT resultado FROM bitacora WHERE accion = 'PAGO_INTENTO_ANULADO'");
    expect(bit.rows).toHaveLength(1);
    // si el dinero llega después, queda aprobado y marcado para revisión (reembolso manual)
    await enviarEvento(eventoWompi({ status: 'APPROVED', reference: pago.referencia, amount: pago.montoCentavos, secreto: SECRETO }));
    const rev = await pool.query("SELECT count(*)::int AS n FROM bitacora WHERE accion = 'PAGO_SOBRE_PEDIDO_CANCELADO'");
    expect(rev.rows[0].n).toBe(1);
  });
});
