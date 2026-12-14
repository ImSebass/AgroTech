'use strict';
/**
 * AT-08-001 · Protección de los procesos hijos de la revisión local (se precarga con NODE_OPTIONS=--require).
 *
 * 1) Sin salida a Internet: toda conexión TCP o TLS a un destino que no sea este equipo (127.0.0.1, ::1 o localhost)
 *    falla de inmediato con ECONNREFUSED. Así ni Wompi, ni Firebase, ni ningún otro servicio externo puede recibir
 *    nada aunque una variable quedara mal puesta. Los sockets de nombre (tuberías) no se tocan.
 * 2) Vigía del proceso padre: si `iniciar.js` desaparece sin limpiar (por ejemplo, detenido a la fuerza), este proceso
 *    termina solo en unos segundos y no deja la API ocupando el puerto.
 *
 * No modifica el código del producto: solo se carga en los procesos que lanza la revisión local.
 */
const net = require('node:net');

const LOCALES = new Set(['127.0.0.1', '::1', 'localhost', '::ffff:127.0.0.1']);
const original = net.Socket.prototype.connect;

function destino(args) {
  const a0 = args[0];
  if (Array.isArray(a0)) return destino(a0); // forma interna: connect([options, cb])
  if (a0 && typeof a0 === 'object') {
    if (a0.path) return { tuberia: true };
    return { host: a0.host === undefined ? 'localhost' : a0.host };
  }
  if (typeof a0 === 'string' && !/^\d+$/.test(a0)) return { tuberia: true };
  return { host: typeof args[1] === 'string' ? args[1] : 'localhost' };
}

net.Socket.prototype.connect = function connectSoloLocal(...args) {
  const d = destino(args);
  if (!d.tuberia && !LOCALES.has(String(d.host).toLowerCase())) {
    const err = Object.assign(new Error(`[revisión local] conexión saliente bloqueada hacia ${d.host}`), { code: 'ECONNREFUSED' });
    process.nextTick(() => this.destroy(err));
    return this;
  }
  return original.apply(this, args);
};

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
