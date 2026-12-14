'use strict';

// SEG-03: límites de peticiones por IP montados en la app (las demás pruebas los tienen desactivados).
const request = require('supertest');
const { pool } = require('../../src/db/pool');
const { createApp } = require('../../src/app');

const limites = {
  general: { ventanaMs: 60_000, maximo: 8 },
  autenticacion: { ventanaMs: 60_000, maximo: 3 },
  pagosEventos: { ventanaMs: 60_000, maximo: 2 },
  pagosVerificar: { ventanaMs: 60_000, maximo: 2 },
  dispositivosBaja: { ventanaMs: 60_000, maximo: 2 },
};

afterAll(() => pool.end());

describe('SEG-03 · límite de peticiones', () => {
  test('autenticación: al superar el máximo responde 429 DEMASIADAS_PETICIONES con Retry-After', async () => {
    const app = createApp({ pool, limites });
    const intento = () => request(app).post('/api/v1/auth/sesion').send({ identificador: 'nadie@correo.co', contrasena: 'x' });
    for (let i = 0; i < 3; i += 1) expect((await intento()).status).not.toBe(429);
    const r = await intento();
    expect(r.status).toBe(429);
    expect(r.body.error).toMatchObject({ codigo: 'DEMASIADAS_PETICIONES', detalles: { reintentarEnSegundos: expect.any(Number) } });
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
    // /auth/yo no cuenta para el límite de credenciales (sí para el general)
    expect((await request(app).get('/api/v1/auth/yo')).status).toBe(401);
  });

  test('eventos de Wompi tienen su propio límite', async () => {
    const app = createApp({ pool, limites });
    const evento = () => request(app).post('/api/v1/pagos/wompi/eventos').send({});
    for (let i = 0; i < 2; i += 1) expect((await evento()).status).not.toBe(429);
    expect((await evento()).status).toBe(429);
  });

  test('AT-05-002: verificar pagos tiene su propio límite (antes de la autenticación, por IP)', async () => {
    const app = createApp({ pool, limites });
    const verificar = () => request(app).post('/api/v1/pagos/pedidos/00000000-0000-4000-8000-000000000000/verificar').send({});
    for (let i = 0; i < 2; i += 1) expect((await verificar()).status).toBe(401);
    expect((await verificar()).status).toBe(429);
  });

  test('AT-05-002: la baja de dispositivos sin sesión tiene su propio límite', async () => {
    const app = createApp({ pool, limites });
    const baja = () => request(app).post('/api/v1/dispositivos/baja').send({ token: 'corto' });
    for (let i = 0; i < 2; i += 1) expect((await baja()).status).toBe(400);
    expect((await baja()).status).toBe(429);
  });

  test('límite general para toda la API', async () => {
    const app = createApp({ pool, limites });
    for (let i = 0; i < 8; i += 1) expect((await request(app).get('/api/v1/salud')).status).not.toBe(429);
    expect((await request(app).get('/api/v1/salud')).status).toBe(429);
  });
});
