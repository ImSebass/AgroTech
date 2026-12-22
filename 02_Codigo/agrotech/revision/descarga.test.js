'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { descargar } = require('./iniciar.js');

async function conServidor(responder, usar) {
  const servidor = http.createServer(responder);
  await new Promise((listo) => { servidor.listen(0, '127.0.0.1', listo); });
  try {
    return await usar(new URL(`http://127.0.0.1:${servidor.address().port}/paquete.js`));
  } finally {
    servidor.closeAllConnections();
    await new Promise((listo) => { servidor.close(listo); });
  }
}

test('descargar devuelve el estado y el texto completo aunque llegue en partes', async () => {
  const r = await conServidor((_, res) => { res.write('uno·'); setTimeout(() => res.end('dós'), 20); }, (url) => descargar(url, 5000));
  assert.deepEqual(r, { status: 200, texto: 'uno·dós' });
});

test('descargar solo se rinde al vencer el plazo indicado, y lo dice', async () => {
  await conServidor(() => {}, (url) => assert.rejects(descargar(url, 100), /no respondió en 0\.1 s/));
});
