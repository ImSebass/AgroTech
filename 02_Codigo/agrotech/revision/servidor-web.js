'use strict';
/**
 * Servidor estático de la app web exportada (carpeta temporal de la revisión), solo en 127.0.0.1.
 * Mismas cabeceras de aislamiento (COOP/COEP) que exige SQLite en WebAssembly y que usa e2e/soporte/servidor-web.js.
 * Rutas desconocidas → index.html (navegación de Expo Router).
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
};

function crearServidorWeb({ raiz, puerto }) {
  const base = path.resolve(raiz);
  const servidor = http.createServer((req, res) => {
    let ruta;
    try { ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    let archivo = path.join(base, ruta);
    if (archivo !== base && !archivo.startsWith(base + path.sep)) { res.writeHead(403).end(); return; }
    if (!fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) archivo = path.join(base, 'index.html');
    res.writeHead(200, {
      'Content-Type': TIPOS[path.extname(archivo)] || 'application/octet-stream',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(archivo).pipe(res);
  });
  return new Promise((resolve, reject) => {
    servidor.once('error', reject);
    servidor.listen(puerto, '127.0.0.1', () => resolve(servidor));
  });
}

module.exports = { crearServidorWeb };
