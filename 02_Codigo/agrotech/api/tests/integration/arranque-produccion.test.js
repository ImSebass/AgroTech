'use strict';

// O-7 (AT-11-001): prueba de humo del servidor completo con NODE_ENV=production contra la base de pruebas aislada.
// Configuración completa y ficticia (tests/apoyo/entorno-produccion.js): arranca, `salud` responde 200 con HSTS y el
// proceso termina limpio con SIGTERM.
const path = require('node:path');
const { spawn } = require('node:child_process');
const { API, entornoProduccion } = require('../apoyo/entorno-produccion');

const PUERTO = 39_000 + Math.floor(Math.random() * 900);

function esperarTexto(hijo, texto, ms) {
  return new Promise((resolve, reject) => {
    let salida = '';
    const plazo = setTimeout(() => reject(new Error(`La API no escribió «${texto}» en ${ms} ms. Salida:\n${salida}`)), ms);
    const leer = (d) => {
      salida += d.toString();
      if (salida.includes(texto)) { clearTimeout(plazo); resolve(salida); }
    };
    hijo.stdout.on('data', leer);
    hijo.stderr.on('data', leer);
    hijo.once('exit', (codigo) => { clearTimeout(plazo); reject(new Error(`La API terminó (código ${codigo}). Salida:\n${salida}`)); });
  });
}

describe('O-7 · arranque real en producción', () => {
  let hijo;

  beforeAll(async () => {
    hijo = spawn(process.execPath, [path.join(API, 'src/server.js')], {
      cwd: API,
      env: entornoProduccion({ DATABASE_URL: process.env.DATABASE_URL_TEST, PORT: String(PUERTO) }),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await esperarTexto(hijo, `127.0.0.1:${PUERTO}/api/v1 (production)`, 20_000);
  }, 30_000);

  afterAll(() => {
    if (hijo && hijo.exitCode === null) hijo.kill('SIGKILL');
  });

  test('salud responde 200 con HSTS y sin cabecera X-Powered-By', async () => {
    const r = await fetch(`http://127.0.0.1:${PUERTO}/api/v1/salud`);
    expect(r.status).toBe(200);
    expect(r.headers.get('strict-transport-security')).toBe('max-age=15552000');
    expect(r.headers.get('x-powered-by')).toBeNull();
  });

  test('SIGTERM cierra el servidor', async () => {
    const fin = new Promise((resolve) => hijo.once('exit', (codigo, senal) => resolve({ codigo, senal })));
    hijo.kill('SIGTERM');
    const { codigo, senal } = await fin;
    // En Windows SIGTERM termina el proceso sin pasar por el manejador; en Linux (CI y alojamiento) sale con 0.
    if (process.platform === 'win32') expect(codigo === 0 || senal === 'SIGTERM').toBe(true);
    else expect(codigo).toBe(0);
  }, 15_000);
});
