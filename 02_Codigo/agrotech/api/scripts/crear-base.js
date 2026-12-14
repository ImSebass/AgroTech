'use strict';

/**
 * Crea la base de datos de DATABASE_URL si no existe (la usa e2e/soporte/preparar.js).
 * SEG-20: primero intenta conectarse a la base destino; solo si no existe (3D000) se conecta a la base de
 * mantenimiento (CREAR_BASE_MANTENIMIENTO, por defecto «postgres») para crearla.
 * SEG-21: el nombre se valida (solo minúsculas, dígitos y _) y la consulta va parametrizada: nada se interpola.
 * Uso: DATABASE_URL=postgres://.../agrotech_e2e node scripts/crear-base.js
 */
const { Client } = require('pg');

const NOMBRE_VALIDO = /^[a-z][a-z0-9_]{0,62}$/;

async function existeYConecta(url) {
  const c = new Client({ connectionString: url });
  try {
    await c.connect();
    return true;
  } catch (err) {
    if (err.code === '3D000') return false; // la base no existe
    throw err;
  } finally {
    await c.end().catch(() => {});
  }
}

async function crearBase(urlTexto, mantenimiento = 'postgres') {
  const url = new URL(urlTexto);
  const nombre = decodeURIComponent(url.pathname.slice(1));
  if (!NOMBRE_VALIDO.test(nombre)) throw new Error('Nombre de base de datos no válido (solo minúsculas, dígitos y _).');
  if (!NOMBRE_VALIDO.test(mantenimiento)) throw new Error('Nombre de la base de mantenimiento no válido.');
  if (await existeYConecta(url.toString())) return { creada: false, nombre };

  url.pathname = `/${mantenimiento}`;
  const c = new Client({ connectionString: url.toString() });
  await c.connect();
  try {
    const r = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [nombre]);
    if (r.rowCount) return { creada: false, nombre };
    // CREATE DATABASE no admite parámetros: el nombre ya está validado y además se cita como identificador.
    await c.query(`CREATE DATABASE "${nombre}"`);
    return { creada: true, nombre };
  } finally {
    await c.end();
  }
}

if (require.main === module) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('[crear-base] Falta DATABASE_URL.');
    process.exit(1);
  }
  crearBase(url, process.env.CREAR_BASE_MANTENIMIENTO || 'postgres')
    .then(({ creada, nombre }) => console.log(`[crear-base] ${nombre}: ${creada ? 'creada' : 'ya existía'}`))
    .catch((err) => {
      console.error(`[crear-base] ${err.message}`);
      process.exit(1);
    });
}

module.exports = { crearBase, NOMBRE_VALIDO };
