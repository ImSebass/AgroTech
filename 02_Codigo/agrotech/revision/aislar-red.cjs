'use strict';
/**
 * Aislamiento de red local para los procesos de la API en la revisión web (equivalente autónomo de
 * AT-02-007/aislar-red.cjs, incorporado al producto para no depender de carpetas históricas de coordinación).
 *
 * Mecanismo: se precarga con NODE_OPTIONS=--require <este archivo> en los procesos hijos de la revisión web.
 * Todo net.Server (HTTP, WebSocket, supertest) que no fije host, o que pida 0.0.0.0 o ::, pasa a escuchar
 * en 127.0.0.1. Los sockets de nombre (pipes) y los handles heredados no se tocan.
 */
const net = require('node:net');

const LOOPBACK = '127.0.0.1';
const ABIERTOS = new Set([undefined, null, '', '0.0.0.0', '::', '::0']);
const original = net.Server.prototype.listen;

net.Server.prototype.listen = function listenAislado(...args) {
  const a0 = args[0];
  // listen(options[, cb])
  if (a0 !== null && typeof a0 === 'object') {
    if (a0.path || a0.handle || a0._handle || a0.fd !== undefined) return original.apply(this, args);
    if (ABIERTOS.has(a0.host)) args[0] = { ...a0, host: LOOPBACK };
    return original.apply(this, args);
  }
  // listen(pipe[, ...]): ruta de socket o tubería con nombre
  if (typeof a0 === 'string' && !/^\d+$/.test(a0)) return original.apply(this, args);
  // listen() o listen(cb)
  if (a0 === undefined || typeof a0 === 'function') args.unshift(0);
  // listen(port[, host][, backlog][, cb])
  if (args.length === 1 || ABIERTOS.has(args[1])) args[1] = LOOPBACK;
  else if (typeof args[1] !== 'string') args.splice(1, 0, LOOPBACK);
  return original.apply(this, args);
};
