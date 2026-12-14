'use strict';

/**
 * Vacía las tablas de usuarios (y en cascada todo lo demás) antes de cada prueba.
 * Las tareas en segundo plano de la prueba anterior (avisos, WebSocket cerrándose) pueden seguir escribiendo:
 * TRUNCATE choca con ellas y PostgreSQL aborta una de las dos con interbloqueo (40P01).
 * Se reintenta unas veces: el choque es momentáneo (fallo intermitente en CI, ERR-13).
 */
// SEG-21: TRUNCATE ... CASCADE solo contra una base de pruebas (nombre terminado en _test o _e2e).
const BASE_DE_PRUEBAS = /_(test|e2e)$/;
const verificadas = new WeakSet();

async function exigirBaseDePruebas(pool) {
  if (verificadas.has(pool)) return;
  const { rows: [{ base }] } = await pool.query('SELECT current_database() AS base');
  if (!BASE_DE_PRUEBAS.test(base)) {
    throw new Error(`Se negó a vaciar la base «${base}»: las pruebas solo vacían bases terminadas en _test o _e2e.`);
  }
  verificadas.add(pool);
}

async function vaciarUsuarios(pool, intentos = 5) {
  await exigirBaseDePruebas(pool);
  for (let i = 1; ; i += 1) {
    try {
      return await pool.query('TRUNCATE usuario RESTART IDENTITY CASCADE');
    } catch (err) {
      if (err.code !== '40P01' || i >= intentos) throw err;
      await new Promise((r) => setTimeout(r, 100 * i));
    }
  }
}

module.exports = { vaciarUsuarios, exigirBaseDePruebas, BASE_DE_PRUEBAS };
