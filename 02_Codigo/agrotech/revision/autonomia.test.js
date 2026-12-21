'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REVISION_DIR = __dirname;
const iniciar = require('./iniciar');

test('iniciar.js resuelve aislar-red.cjs y proteccion.cjs dentro de revision/ sin depender de .orchestration/', () => {
  assert.equal(path.dirname(iniciar.AISLAR_RED), REVISION_DIR);
  assert.equal(path.dirname(iniciar.PROTECCION), REVISION_DIR);
  assert.equal(fs.existsSync(iniciar.AISLAR_RED), true);
  assert.equal(fs.existsSync(iniciar.PROTECCION), true);
  assert.doesNotMatch(iniciar.AISLAR_RED, /\.orchestration/i);

  const codigo = fs.readFileSync(path.join(REVISION_DIR, 'iniciar.js'), 'utf8');
  assert.doesNotMatch(codigo, /\.orchestration\/tasks\/AT-02-007\/aislar-red\.cjs/);
});

test('nodeOptionsApi configura revisión web con aislar-red + proteccion y --expo-go solo con proteccion (ERR-42)', () => {
  const webOpts = iniciar.nodeOptionsApi({ expoGo: false });
  assert.match(webOpts, /--require "[^"]*\/revision\/aislar-red\.cjs"/);
  assert.match(webOpts, /--require "[^"]*\/revision\/proteccion\.cjs"/);
  assert.doesNotMatch(webOpts, /\\/);

  const expoGoOpts = iniciar.nodeOptionsApi({ expoGo: true });
  assert.doesNotMatch(expoGoOpts, /aislar-red\.cjs/);
  assert.match(expoGoOpts, /--require "[^"]*\/revision\/proteccion\.cjs"/);
  assert.doesNotMatch(expoGoOpts, /\\/);
});

test('copia independiente del producto (sin .orchestration/) mantiene aislamiento de escucha y bloqueo de salida', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agrotech-rev-autonomia-'));
  const copiaRevision = path.join(tmp, 'producto', 'revision');
  fs.mkdirSync(copiaRevision, { recursive: true });
  try {
    for (const archivo of ['iniciar.js', 'aislar-red.cjs', 'proteccion.cjs', 'datos.js', 'datos-demo.cjs', 'cuentas-locales.cjs', 'esquema-demo.cjs', 'servidor-web.js', 'simulador-pago.js']) {
      fs.copyFileSync(path.join(REVISION_DIR, archivo), path.join(copiaRevision, archivo));
    }

    const moduloCopia = require(path.join(copiaRevision, 'iniciar.js'));
    assert.equal(moduloCopia.AISLAR_RED, path.join(copiaRevision, 'aislar-red.cjs'));
    assert.equal(fs.existsSync(moduloCopia.AISLAR_RED), true);

    const scriptWeb = [
      "const net = require('node:net');",
      'const s1 = net.createServer();',
      'const s2 = net.createServer();',
      'Promise.all([',
      '  new Promise((res, rej) => { s1.once("error", rej); s1.listen(0, () => { const a = s1.address(); s1.close(() => res(a.address)); }); }),',
      '  new Promise((res, rej) => { s2.once("error", rej); s2.listen(0, "0.0.0.0", () => { const a = s2.address(); s2.close(() => res(a.address)); }); }),',
      '  new Promise((res) => { const c = net.connect({ host: "198.51.100.1", port: 443 }); c.once("error", (e) => res(e.code)); }),',
      ']).then(([a1, a2, code]) => console.log(JSON.stringify({ a1, a2, code, listenName: net.Server.prototype.listen.name })));',
    ].join('\n');

    const salidaWeb = execFileSync(process.execPath, ['-e', scriptWeb], {
      cwd: copiaRevision,
      encoding: 'utf8',
      env: { ...process.env, NODE_OPTIONS: moduloCopia.nodeOptionsApi({ expoGo: false }) },
    }).trim();
    const resWeb = JSON.parse(salidaWeb);
    assert.equal(resWeb.a1, '127.0.0.1');
    assert.equal(resWeb.a2, '127.0.0.1');
    assert.equal(resWeb.code, 'ECONNREFUSED');
    assert.equal(resWeb.listenName, 'listenAislado');

    const scriptExpoGo = [
      "const net = require('node:net');",
      'new Promise((res) => { const c = net.connect({ host: "198.51.100.1", port: 443 }); c.once("error", (e) => res(e.code)); })',
      '  .then((code) => console.log(JSON.stringify({ code, listenName: net.Server.prototype.listen.name })));',
    ].join('\n');

    const salidaExpoGo = execFileSync(process.execPath, ['-e', scriptExpoGo], {
      cwd: copiaRevision,
      encoding: 'utf8',
      env: { ...process.env, NODE_OPTIONS: moduloCopia.nodeOptionsApi({ expoGo: true }) },
    }).trim();
    const resExpoGo = JSON.parse(salidaExpoGo);
    assert.equal(resExpoGo.code, 'ECONNREFUSED');
    assert.notEqual(resExpoGo.listenName, 'listenAislado');
  } finally {
    delete require.cache[require.resolve(path.join(copiaRevision, 'iniciar.js'))];
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('modo --expo-go conserva la selección de IP privada descartando adaptadores virtuales', () => {
  const ifaces = {
    'vEthernet (WSL)': [{ family: 'IPv4', internal: false, address: '172.24.16.1' }],
    Ethernet: [{ family: 'IPv4', internal: false, address: '10.0.0.15' }],
    'Wi-Fi': [{ family: 'IPv4', internal: false, address: '192.168.1.42' }],
  };
  const elegida = iniciar.elegirIp(null, ifaces);
  assert.equal(elegida.ip, '192.168.1.42');
  assert.equal(elegida.nombre, 'Wi-Fi');
  assert.equal(iniciar.esIpPrivada('192.168.1.42'), true);
  assert.equal(iniciar.esIpPrivada('8.8.8.8'), false);
});
