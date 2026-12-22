'use strict';

// Pruebas de integración: necesitan una base de datos PostgreSQL + PostGIS aislada y desechable.
// - Sin DATABASE_URL_TEST no se ejecuta ninguna: error explícito con la forma de prepararla.
// - Las pruebas vacían tablas (tests/integration/limpiar.js). Para que nunca alcancen una base de datos real (por ejemplo,
//   la de producción en la nube), solo se aceptan servidores locales y bases cuyo nombre indique que son de pruebas.
const path = require('node:path');

if (!process.env.DATABASE_URL_TEST && process.env.AGROTECH_REVISION_LOCAL !== '1') {
  require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
}

const GUIA = 'Prepárela según docs/pruebas/BD_PRUEBAS_AISLADA.md; en la CI la define el servicio postgis de ci.yml.';
const url = process.env.DATABASE_URL_TEST;

if (!url) {
  throw new Error(`Las pruebas de integración necesitan DATABASE_URL_TEST (PostgreSQL 17 + PostGIS de pruebas, aislada y desechable). ${GUIA}`);
}

let destino;
try {
  destino = new URL(url);
} catch {
  throw new Error(`DATABASE_URL_TEST no es una URL válida. ${GUIA}`);
}
const local = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(destino.hostname);
const nombre = destino.pathname.replace(/^\//, '');
if (!local || !/(test|prueba)/i.test(nombre)) {
  throw new Error(`DATABASE_URL_TEST debe apuntar a una base de pruebas local (servidor localhost y nombre con «test» o «prueba»); se recibió ${destino.hostname}/${nombre}. ${GUIA}`);
}
