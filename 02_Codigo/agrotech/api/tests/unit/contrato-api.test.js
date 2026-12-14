'use strict';

/**
 * AT-05-002 (CA-4): docs/API.md coincide con las rutas reales montadas bajo /api/v1.
 * Se registran las rutas al construir los routers de Express (sin base de datos ni red) y se comparan, en los dos
 * sentidos, con las referencias `MÉTODO /ruta` del documento. Los parámetros se comparan sin nombre ({id} ≡ :id).
 */
const fs = require('node:fs');
const path = require('node:path');
const { Router } = require('express');

const METODOS = ['get', 'post', 'put', 'patch', 'delete'];
const original = { route: Router.prototype.route, use: Router.prototype.use };

Router.prototype.route = function route(ruta) {
  const r = original.route.call(this, ruta);
  (this.__rutas || (this.__rutas = [])).push({ ruta, route: r });
  return r;
};
Router.prototype.use = function use(...args) {
  if (typeof args[0] === 'string') {
    for (const destino of args.slice(1)) {
      if (typeof destino === 'function') (this.__montajes || (this.__montajes = [])).push({ ruta: args[0], router: destino });
    }
  }
  return original.use.apply(this, args);
};

afterAll(() => Object.assign(Router.prototype, original));

const unir = (a, b) => `${a.replace(/\/$/, '')}/${b.replace(/^\//, '')}`.replace(/\/$/, '') || '/';
const normalizar = (ruta) => ruta.replace(/:[A-Za-z_]+/g, '{}').replace(/\{[A-Za-z_]*\}/g, '{}');

function rutasDe(router, prefijo, salida) {
  for (const { ruta, route } of router.__rutas || []) {
    for (const metodo of METODOS) {
      if (route.methods && route.methods[metodo]) salida.add(`${metodo.toUpperCase()} ${normalizar(unir(prefijo, ruta))}`);
    }
  }
  for (const { ruta, router: hijo } of router.__montajes || []) rutasDe(hijo, unir(prefijo, ruta), salida);
  return salida;
}

function rutasDocumentadas() {
  const texto = fs.readFileSync(path.join(__dirname, '../../../docs/API.md'), 'utf8');
  const salida = new Set();
  for (const m of texto.matchAll(/`(GET|POST|PUT|PATCH|DELETE) (\/[^`\s?]*)/g)) salida.add(`${m[1]} ${normalizar(m[2].replace(/\/$/, '') || '/')}`);
  return salida;
}

test('CA-4: cada ruta real está en docs/API.md y cada ruta del documento existe', () => {
  const { apiRoutes } = require('../../src/routes');
  const router = apiRoutes({ pool: { query: async () => ({ rows: [] }) }, fcm: null, almacenFotos: { tipo: 's3' }, limites: null });
  const reales = rutasDe(router, '', new Set());
  const documentadas = rutasDocumentadas();
  expect(reales.size).toBeGreaterThan(40);
  expect([...reales].filter((r) => !documentadas.has(r)).sort()).toEqual([]);
  expect([...documentadas].filter((r) => !reales.has(r)).sort()).toEqual([]);
  // Las que pide la orden expresamente.
  for (const r of ['POST /pagos/pedidos/{}/verificar', 'GET /pagos/retorno', 'POST /dispositivos/baja']) expect(reales.has(r)).toBe(true);
});
