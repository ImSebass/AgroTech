'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const https = require('node:https');
const tls = require('node:tls');
const { Readable } = require('node:stream');

const HOST = 'api.cloudflare.com';
const url = `https://${HOST}/client/v4/accounts/${'a'.repeat(32)}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
const opciones = {
  method: 'POST', redirect: 'error', headers: { Authorization: 'Bearer ficticio' }, body: '{"prompt":"Tomate chonto"}',
};

test('solo el transporte de inferencia abre TLS hacia Cloudflare, sin realizar conexiones reales', async (t) => {
  Object.assign(process.env, {
    AGROTECH_REVISION_LOCAL: '1', NODE_ENV: 'development', AGROTECH_REVISION_IA_REAL: '1',
    AGROTECH_AI_ENABLED: 'true', AGROTECH_AI_MODE: 'cloudflare',
  });
  const conexiones = [];
  t.mock.method(net.Socket.prototype, 'connect', function (destino) { conexiones.push(destino); return this; });
  const conectarTLS = tls.connect;
  t.mock.method(tls, 'connect', (config) => {
    assert.deepEqual(config, { host: HOST, port: 443, servername: HOST, rejectUnauthorized: true });
    return conectarTLS(config);
  });
  const transporte = t.mock.method(https, 'request', (destino, config, callback) => {
    assert.equal(destino.href, url);
    assert.equal(config.method, 'POST');
    assert.equal(config.headers.Connection, 'close');
    return {
      once() {},
      end(datos) {
        assert.equal(datos, opciones.body);
        config.agent.createConnection().destroy();
        const respuesta = Readable.from([Buffer.from('{"success":true}')]);
        respuesta.headers = { 'content-type': 'application/json' };
        respuesta.statusCode = 200;
        callback(respuesta);
      },
    };
  });
  const { solicitarWorkersAI } = require('./proteccion.cjs');

  for (const host of [HOST, 'example.invalid']) {
    const codigo = await new Promise((resolve) => {
      net.connect({ host, port: 443 }).once('error', (err) => resolve(err.code));
    });
    assert.equal(codigo, 'ECONNREFUSED');
  }
  for (const alternativa of [url.replace('https:', 'http:'), url.replace(HOST, 'example.invalid'),
    url.replace(HOST, `${HOST}:444`), `${url}?extra=1`, `https://${HOST}/client/v4/user/tokens`]) {
    await assert.rejects(solicitarWorkersAI(alternativa, opciones), /fuera del alcance/);
  }
  await assert.rejects(solicitarWorkersAI(url, { ...opciones, redirect: 'follow' }), /fuera del alcance/);
  assert.equal(transporte.mock.callCount(), 0);
  const respuesta = await solicitarWorkersAI(url, opciones);
  assert.equal(respuesta.ok, true);
  assert.equal(await new Response(respuesta.body).text(), '{"success":true}');
  assert.equal(conexiones.length, 1);
  assert.equal(conexiones[0].host, HOST);
  assert.equal(conexiones[0].port, 443);
});

test('el lanzador exige Expo Go para IA real y rechaza opciones incompatibles antes de usar Docker o la red', () => {
  const { spawnSync } = require('node:child_process');
  for (const argumentos of [['--ia-real'], ['--ia-real', '--expo-go', '--comprobar', '.'], ['--ia-real', '--ia-simulada'], ['--prueba-una-imagen']]) {
    const ejecucion = spawnSync(process.execPath, [require.resolve('./iniciar.js'), ...argumentos], { encoding: 'utf8' });
    assert.equal(ejecucion.status, 1);
    assert.match(ejecucion.stderr, /requiere|se usa desde Expo Go/);
    assert.equal(ejecucion.stdout, '');
  }
});
