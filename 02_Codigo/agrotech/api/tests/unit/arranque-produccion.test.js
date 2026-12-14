'use strict';

// O-7 (AT-11-001): arranque real de la configuración con NODE_ENV=production, en un proceso aparte.
// Configuración incompleta → falla con un mensaje que nombra la variable y no muestra su valor.
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { API, entornoProduccion } = require('../apoyo/entorno-produccion');

const SCRIPT = path.join(__dirname, '../apoyo/cargar-config.js');

function cargar(cambios) {
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: API, env: entornoProduccion(cambios), encoding: 'utf8', timeout: 20_000 });
  return JSON.parse(r.stdout);
}

describe('O-7 · configuración de producción al arrancar', () => {
  test('completa (S3 compatible, SMTP y Wompi Sandbox): arranca con HSTS y un proxy de confianza', () => {
    expect(cargar()).toEqual({ ok: true, env: 'production', fotos: 's3', trustProxy: 1, hsts: true });
  });

  test.each([
    ['sin base de datos', { DATABASE_URL: '' }, 'DATABASE_URL'],
    ['secreto JWT corto', { JWT_SECRETO: 'corto' }, 'JWT_SECRETO'],
    ['sin correo real', { CORREO_DRIVER: '' }, 'CORREO_DRIVER'],
    ['SMTP sin URL', { CORREO_SMTP_URL: '' }, 'CORREO_SMTP_URL'],
    ['Resend sin llave (D-6)', { CORREO_DRIVER: 'resend', CORREO_API_KEY: '' }, 'CORREO_API_KEY'],
    ['remitente sin declarar (el de serie es de un dominio ajeno)', { CORREO_REMITENTE: '' }, 'CORREO_REMITENTE'],
    ['sin Wompi', { WOMPI_LLAVE_PUBLICA: '' }, 'WOMPI_LLAVE_PUBLICA'],
    ['llave de Wompi de otro ambiente', { WOMPI_LLAVE_PRIVADA: 'prv_prod_ficticia' }, 'WOMPI_LLAVE_PRIVADA'],
    ['fotos en disco efímero', { FOTOS_DRIVER: 'local' }, 'FOTOS_DIR'],
    ['bucket compatible sin URL pública', { FOTOS_URL_BASE: '' }, 'FOTOS_URL_BASE'],
    ['TRUST_PROXY no numérico', { TRUST_PROXY: 'true' }, 'TRUST_PROXY'],
    ['límites desactivados', { LIMITES_ACTIVOS: 'false' }, 'LIMITES_ACTIVOS'],
  ])('%s: no arranca y nombra la variable', (_c, cambios, variable) => {
    const r = cargar(cambios);
    expect(r.ok).toBe(false);
    expect(r.error).toContain(variable);
    for (const valor of Object.values(cambios)) if (valor.length > 5) expect(r.error).not.toContain(valor);
  });

  test('fotos en disco persistente declarado: arranca', () => {
    expect(cargar({ FOTOS_DRIVER: 'local', FOTOS_DIR: path.join(API, 'tmp', 'fotos-arranque') })).toMatchObject({ ok: true, fotos: 'local' });
  });
});
