'use strict';
/**
 * AT-08-001 · Protección de los procesos hijos de la revisión local (se precarga con NODE_OPTIONS=--require).
 *
 * 1) Sin salida a Internet: toda conexión TCP o TLS a un destino que no sea este equipo (127.0.0.1, ::1 o localhost)
 *    falla de inmediato con ECONNREFUSED. Así ni Wompi, ni Firebase, ni ningún otro servicio externo puede recibir
 *    nada aunque una variable quedara mal puesta. La demo temporal con IA real dispone de un transporte HTTPS dedicado
 *    a la ruta de inferencia de Workers AI. Los sockets de nombre (tuberías) no se tocan.
 * 2) Vigía del proceso padre: si `iniciar.js` desaparece sin limpiar (por ejemplo, detenido a la fuerza), este proceso
 *    termina solo en unos segundos y no deja la API ocupando el puerto.
 *
 * No modifica el código del producto: solo se carga en los procesos que lanza la revisión local.
 */
const net = require('node:net');
const os = require('node:os');
const https = require('node:https');
const tls = require('node:tls');
const { Readable } = require('node:stream');

const CLOUDFLARE = 'api.cloudflare.com';
const INFERENCIA = /^\/client\/v4\/accounts\/[a-f0-9]{32}\/ai\/run\/@[\w-]+\/[\w-][\w.-]*\/[\w-][\w.-]*$/i;
const IA_REAL = process.env.AGROTECH_REVISION_LOCAL === '1' && process.env.NODE_ENV === 'development'
  && process.env.AGROTECH_REVISION_IA_REAL === '1' && process.env.AGROTECH_AI_ENABLED === 'true'
  && process.env.AGROTECH_AI_MODE === 'cloudflare';
let abriendoWorkersAI = false;

const LOCALES = new Set(['127.0.0.1', '::1', 'localhost', '::ffff:127.0.0.1']);
// AT-15-002 (Expo Go): la IP privada de ESTE equipo donde escucha el simulador. Solo se acepta si de verdad es una dirección
// de una interfaz local; nunca abre la salida hacia otro equipo de la red ni hacia Internet.
const propias = new Set(Object.values(os.networkInterfaces()).flat().filter(Boolean).map((i) => i.address));
for (const ip of String(process.env.REVISION_IPS_PROPIAS || '').split(',').map((s) => s.trim()).filter(Boolean)) {
  if (propias.has(ip)) LOCALES.add(ip);
}
const original = net.Socket.prototype.connect;

function destino(args) {
  const a0 = args[0];
  if (Array.isArray(a0)) return destino(a0); // forma interna: connect([options, cb])
  if (a0 && typeof a0 === 'object') {
    if (a0.path) return { tuberia: true };
    return { host: a0.host === undefined ? 'localhost' : a0.host, puerto: a0.port };
  }
  if (typeof a0 === 'string' && !/^\d+$/.test(a0)) return { tuberia: true };
  return { host: typeof args[1] === 'string' ? args[1] : 'localhost', puerto: a0 };
}

net.Socket.prototype.connect = function connectSoloLocal(...args) {
  const d = destino(args);
  const workersAI = abriendoWorkersAI && d.host === CLOUDFLARE && Number(d.puerto) === 443;
  if (!d.tuberia && !workersAI && !LOCALES.has(String(d.host).toLowerCase())) {
    const err = Object.assign(new Error(`[revisión local] conexión saliente bloqueada hacia ${d.host}`), { code: 'ECONNREFUSED' });
    process.nextTick(() => this.destroy(err));
    return this;
  }
  return original.apply(this, args);
};

// Agente privado y sin conexiones compartidas con fetch, Wompi ni otros módulos.
const agenteWorkersAI = new https.Agent({ keepAlive: false });
agenteWorkersAI.createConnection = () => {
  abriendoWorkersAI = true;
  try {
    return tls.connect({ host: CLOUDFLARE, port: 443, servername: CLOUDFLARE, rejectUnauthorized: true });
  } finally {
    abriendoWorkersAI = false;
  }
};

async function solicitarWorkersAI(url, { method, redirect, headers, body, signal }) {
  const destino = new URL(url);
  if (!IA_REAL || method !== 'POST' || redirect !== 'error' || destino.origin !== `https://${CLOUDFLARE}`
    || destino.username || destino.password || destino.search || destino.hash || !INFERENCIA.test(destino.pathname)) {
    throw new Error('Solicitud de Workers AI fuera del alcance de la demo.');
  }
  return new Promise((resolve, reject) => {
    // https.request no sigue redirecciones. Solo se transmiten las cabeceras que usa el adaptador.
    const req = https.request(destino, {
      method: 'POST', agent: agenteWorkersAI, signal,
      headers: {
        Authorization: headers.Authorization,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        Connection: 'close',
      },
    }, (res) => {
      const tipo = res.headers['content-type'] || '';
      resolve({
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        headers: new Headers({ 'content-type': tipo }),
        body: Readable.toWeb(res),
      });
    });
    req.once('error', reject);
    req.end(body);
  });
}

const padre = Number(process.env.REVISION_PADRE || 0);
if (padre > 0) {
  const vigia = setInterval(() => {
    try {
      process.kill(padre, 0);
    } catch {
      console.error('[revisión local] el proceso principal ya no existe: se cierra este servicio.');
      process.exit(0);
    }
  }, 2000);
  vigia.unref();
}

module.exports = { solicitarWorkersAI };
