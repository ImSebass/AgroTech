'use strict';

const fs = require('node:fs/promises');
const http = require('node:http');
const crypto = require('node:crypto');
const WebSocket = require('ws');
const { pool } = require('../../src/db/pool');
const { migrate } = require('../../src/db/migrate');
const { createApp } = require('../../src/app');
const config = require('../../src/config/env');
const { createServidorTiempoReal, CIERRE } = require('../../src/tiempo-real/servidorWs');
const { crearAyudas } = require('./ayudas');
const { vaciarUsuarios } = require('./limpiar');

const app = createApp({ pool });
const { cuenta, producto, confirmar, patch, post, hasta } = crearAyudas(app);
const uuid = () => crypto.randomUUID();

let server; let tiempoReal; let url;
let rosa; let andres; let maria; let papa;
const abiertos = [];

/** Cliente de prueba: guarda todo lo que recibe. */
function conectar(token, { autenticar = true } = {}) {
  const ws = new WebSocket(url);
  abiertos.push(ws);
  ws.recibidos = [];
  ws.cierre = new Promise((resolve) => ws.on('close', (codigo) => resolve(codigo)));
  ws.on('message', (d) => ws.recibidos.push(JSON.parse(d.toString())));
  return new Promise((resolve, reject) => {
    ws.on('open', () => {
      if (!autenticar) return resolve(ws);
      ws.send(JSON.stringify({ tipo: 'autenticar', token }));
      return hasta(async () => ws.recibidos.some((m) => m.tipo === 'listo')).then(() => resolve(ws), reject);
    });
    ws.on('error', reject);
  });
}
const de = (ws, tipo) => ws.recibidos.filter((m) => m.tipo === tipo);

beforeAll(async () => {
  await migrate({ log: () => {} });
  server = http.createServer(app);
  const { eventos, tokens } = app.locals.servicios;
  tiempoReal = createServidorTiempoReal({ server, pool, tokens, eventos, plazoAutenticacionMs: 300 });
  await new Promise((r) => server.listen(0, r));
  url = `ws://127.0.0.1:${server.address().port}/ws`;
});

beforeEach(async () => {
  await vaciarUsuarios(pool);
  await fs.rm(config.fotos.dir, { recursive: true, force: true });
  rosa = await cuenta('Rosa', 'PRODUCTOR', '3105551234');
  andres = await cuenta('Andres', 'CONSUMIDOR', '3205550000', 'Cúcuta');
  maria = await cuenta('Maria', 'CONSUMIDOR', '3205551111', 'Cúcuta');
  papa = await producto(rosa.token, { nombre: 'Papa pastusa', categoria: 'TUBERCULOS', unidad: 'bulto', precio: 85000, stock: 20 });
});

afterEach(() => { while (abiertos.length) abiertos.pop().terminate(); });

afterAll(async () => {
  await tiempoReal.cerrar();
  await new Promise((r) => server.close(r));
  await fs.rm(config.fotos.dir, { recursive: true, force: true });
  await pool.end();
});

describe('Servidor WebSocket (tiempo real · Entrega 3)', () => {
  test('CA-06: el productor conectado recibe el pedido nuevo en tiempo real', async () => {
    const wsRosa = await conectar(rosa.token);
    const [pedido] = (await confirmar(andres.token, uuid(), { items: [{ idProducto: papa.id, cantidad: 1 }] })).body.pedidos;
    await hasta(async () => de(wsRosa, 'pedido_nuevo').length === 1);
    expect(de(wsRosa, 'pedido_nuevo')[0]).toEqual({ tipo: 'pedido_nuevo', idPedido: pedido.id });
  });

  test('CA-08: cada cambio de estado llega a ambas partes y a nadie más', async () => {
    const [wsRosa, wsAndres, wsMaria] = await Promise.all([conectar(rosa.token), conectar(andres.token), conectar(maria.token)]);
    const [pedido] = (await confirmar(andres.token, uuid(), { items: [{ idProducto: papa.id, cantidad: 1 }] })).body.pedidos;
    await patch(rosa.token, `/pedidos/${pedido.id}/estado`, { estado: 'ACEPTADO', version: pedido.version });
    await hasta(async () => de(wsAndres, 'pedido_actualizado').length === 1 && de(wsRosa, 'pedido_actualizado').length === 1);
    expect(de(wsAndres, 'pedido_actualizado')[0]).toEqual({ tipo: 'pedido_actualizado', idPedido: pedido.id, estado: 'ACEPTADO' });
    await new Promise((r) => setTimeout(r, 100));
    expect(wsMaria.recibidos.filter((m) => m.tipo !== 'listo')).toEqual([]);
  });

  test('CA-09: el mensaje llega al otro teléfono; al leerlo, el emisor ve "leído"', async () => {
    const [wsRosa, wsAndres] = await Promise.all([conectar(rosa.token), conectar(andres.token)]);
    const [pedido] = (await confirmar(andres.token, uuid(), { items: [{ idProducto: papa.id, cantidad: 1 }] })).body.pedidos;
    const id = uuid();
    await post(andres.token, `/pedidos/${pedido.id}/mensajes`, { id, contenido: '¿Llega hoy?' });
    await hasta(async () => de(wsRosa, 'mensaje').length === 1);
    expect(de(wsRosa, 'mensaje')[0].mensaje).toMatchObject({ id, idPedido: pedido.id, idEmisor: andres.id, contenido: '¿Llega hoy?' });

    await post(rosa.token, `/pedidos/${pedido.id}/mensajes/leidos`);
    await hasta(async () => de(wsAndres, 'mensajes_leidos').length === 1);
    expect(de(wsAndres, 'mensajes_leidos')[0]).toEqual({ tipo: 'mensajes_leidos', idPedido: pedido.id, idLector: rosa.id, ids: [id] });
  });

  test('el mismo usuario con dos teléfonos recibe en ambos', async () => {
    const [a, b] = await Promise.all([conectar(rosa.token), conectar(rosa.token)]);
    expect(tiempoReal.conectados()).toBeGreaterThanOrEqual(2);
    await confirmar(andres.token, uuid(), { items: [{ idProducto: papa.id, cantidad: 1 }] });
    await hasta(async () => de(a, 'pedido_nuevo').length === 1 && de(b, 'pedido_nuevo').length === 1);
  });

  test('SEG-01: un token de una sesión cerrada no puede conectarse', async () => {
    await pool.query('UPDATE usuario SET version_sesion = version_sesion + 1 WHERE id_usuario = $1', [rosa.id]);
    const ws = await conectar(null, { autenticar: false });
    ws.send(JSON.stringify({ tipo: 'autenticar', token: rosa.token }));
    expect(await ws.cierre).toBe(CIERRE.TOKEN_INVALIDO);
    expect(de(ws, 'listo')).toEqual([]);
  });

  test('SEG-01: la revalidación cierra la conexión abierta cuando la sesión se cierra o la cuenta se suspende', async () => {
    const [wsRosa, wsAndres] = await Promise.all([conectar(rosa.token), conectar(andres.token)]);
    await pool.query('UPDATE usuario SET version_sesion = version_sesion + 1 WHERE id_usuario = $1', [rosa.id]);
    await pool.query("UPDATE usuario SET estado = 'SUSPENDIDA' WHERE id_usuario = $1", [andres.id]);
    await tiempoReal.revalidar();
    expect(await wsRosa.cierre).toBe(CIERRE.TOKEN_INVALIDO);
    expect(await wsAndres.cierre).toBe(CIERRE.TOKEN_INVALIDO);
  });

  test('SEG-01: la revalidación no toca una sesión vigente', async () => {
    const ws = await conectar(maria.token);
    await tiempoReal.revalidar();
    await new Promise((r) => setTimeout(r, 100));
    expect(ws.readyState).toBe(WebSocket.OPEN);
  });

  test('SEG-03: un usuario no puede abrir más de 5 conexiones a la vez', async () => {
    await hasta(async () => tiempoReal.conectados() === 0); // cierres de las pruebas anteriores
    await Promise.all(Array.from({ length: 5 }, () => conectar(rosa.token)));
    const sexta = await conectar(null, { autenticar: false });
    sexta.send(JSON.stringify({ tipo: 'autenticar', token: rosa.token }));
    expect(await sexta.cierre).toBe(CIERRE.DEMASIADAS_CONEXIONES);
  });

  test('AT-05-002: quien envía la autenticación a tiempo no se desconecta aunque la base tarde en confirmar la sesión', async () => {
    // Base lenta (carga, red): la comprobación de vigencia tarda más que el plazo de autenticación (300 ms).
    const servidorLento = http.createServer();
    const { tokens, eventos } = app.locals.servicios;
    const lentos = { ...tokens, vigencia: async (u) => { await new Promise((r) => setTimeout(r, 600)); return tokens.vigencia(u); } };
    const trLento = createServidorTiempoReal({ server: servidorLento, pool, tokens: lentos, eventos, plazoAutenticacionMs: 300 });
    await new Promise((r) => servidorLento.listen(0, r));
    try {
      const ws = new WebSocket(`ws://127.0.0.1:${servidorLento.address().port}/ws`);
      abiertos.push(ws);
      const recibidos = [];
      const cierre = new Promise((resolve) => ws.on('close', (codigo) => resolve(codigo)));
      ws.on('message', (d) => recibidos.push(JSON.parse(d.toString())));
      await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });
      ws.send(JSON.stringify({ tipo: 'autenticar', token: rosa.token }));
      const resultado = await Promise.race([
        hasta(async () => recibidos.some((m) => m.tipo === 'listo')).then(() => 'listo'),
        cierre.then((codigo) => `cerrada ${codigo}`),
      ]);
      expect(resultado).toBe('listo');
    } finally {
      await trLento.cerrar();
      await new Promise((r) => servidorLento.close(r));
    }
  });

  test('RNF-04: sin autenticarse a tiempo o con token inválido se cierra la conexión', async () => {
    const callado = await conectar(null, { autenticar: false });
    expect(await callado.cierre).toBe(CIERRE.SIN_AUTENTICAR);
    const falso = await conectar(null, { autenticar: false });
    falso.send(JSON.stringify({ tipo: 'autenticar', token: 'no-es-un-jwt' }));
    expect(await falso.cierre).toBe(CIERRE.TOKEN_INVALIDO);
  });
});
