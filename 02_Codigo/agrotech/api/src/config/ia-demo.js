'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('dotenv');

function credencialesDemo(leer = fs.readFileSync) {
  try {
    const archivo = path.resolve(__dirname, '../../.env.ia.local');
    const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN } = parse(leer(archivo));
    if (/^[a-f0-9]{32}$/i.test(CLOUDFLARE_ACCOUNT_ID) && /^[\w-]{20,256}$/.test(CLOUDFLARE_API_TOKEN)) {
      return { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN };
    }
  } catch {
    // El mensaje de arranque nunca incluye errores de lectura ni valores privados.
  }
  return { CLOUDFLARE_ACCOUNT_ID: '', CLOUDFLARE_API_TOKEN: '' };
}

module.exports = { credencialesDemo };
