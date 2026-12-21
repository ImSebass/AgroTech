'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const { migrate } = require('../../../src/db/migrate');
const { createAlmacenFotosLocal } = require('../../../src/almacenamiento/fotos-local');
const { adaptarCloudflare, adaptarSimulado, configuracionIA } = require('../../../src/modules/asistencia/proveedores');
const { entornoFase2, pool } = require('./comun');
const { vaciarUsuarios } = require('../limpiar');

jest.setTimeout(90_000);

let e; let rosa; let otro; let consumidor; let raiz; let opciones;
const peticion = (nombre = 'Tomate chonto', campos = {}) => ({
  borrador: crypto.randomUUID(), solicitud: crypto.randomUUID(), nombre, ...campos,
});
const portada = (token, datos) => e.post(token, '/asistencia/imagen', datos);
const elegir = (token, cuerpo) => request(e.app).put('/api/v1/asistencia/borrador').set('Authorization', `Bearer ${token}`).send(cuerpo);
const publicar = (token, d, portadaIA) => request(e.app).post('/api/v1/productos').set('Authorization', `Bearer ${token}`)
  .field('datos', JSON.stringify({
    id: d.borrador, nombre: d.nombre, categoria: 'HORTALIZAS', unidad: 'kg', precio: 4000, stock: d.stock ?? 5, municipio: 'Pamplona', portadaIA,
  }));
const manual = (token) => e.producto(token, { nombre: 'Papa pastusa', precio: 4500, stock: 20, unidad: 'kg', categoria: 'TUBERCULOS' });

beforeAll(async () => {
  await migrate({ log: () => {} });
  await migrate({ dir: path.resolve(__dirname, '../../../../db/asistencia'), log: () => {} });
  raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'agrotech-test-asistencia-'));
});
beforeEach(async () => {
  await vaciarUsuarios(pool);
  opciones = {
    almacenFotos: createAlmacenFotosLocal({ dir: path.join(raiz, 'publicas') }),
    configIA: { modo: 'simulado', limites: { imagen: [3, 4], texto: [2, 4] } },
  };
  e = entornoFase2(opciones);
  rosa = await e.cuenta('Rosa', 'PRODUCTOR', '3105551234');
  otro = await e.cuenta('Pedro', 'PRODUCTOR', '3105551235');
  consumidor = await e.cuenta('Ana', 'CONSUMIDOR', '3105551236');
});
afterAll(async () => {
  await pool.end();
  if (raiz) await fs.rm(raiz, { recursive: true, force: true });
});

test('M05 y M06 · aceptación, titularidad, reinicio, procedencia y autorización de reutilización', async () => {
  const d = peticion();
  expect((await portada(consumidor.token, d)).status).toBe(403);
  const r = await portada(rosa.token, d);
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ origen: 'IA_SIMULADA', uri: expect.stringMatching(/^data:image\/jpeg;base64,/) });
  expect((await request(e.app).get(`/fotos/${d.solicitud}.jpg`)).status).toBe(404);
  expect((await portada(otro.token, { ...d, solicitud: crypto.randomUUID() })).status).toBe(404);
  expect((await publicar(rosa.token, d, r.body.id)).status).toBe(404);
  const seleccion = { borrador: d.borrador, portada: r.body.id, reutilizar: true };
  expect((await elegir(otro.token, seleccion)).status).toBe(404);
  expect((await elegir(rosa.token, seleccion)).status).toBe(200);
  e = entornoFase2(opciones);
  expect((await e.get(rosa.token, '/asistencia/borrador')).body).toMatchObject({ borrador: d.borrador, portada: { id: r.body.id } });
  expect((await e.get(otro.token, '/asistencia/borrador')).body).toEqual({ borrador: null });
  expect((await publicar(rosa.token, { ...d, nombre: 'Tomate cherry' }, r.body.id)).status).toBe(404);
  const disponible = await portada(rosa.token, peticion(' TOMATE  CHONTO '));
  expect(disponible.body).toMatchObject({ reutilizada: true, uri: r.body.uri });
  expect((await portada(otro.token, peticion())).body.reutilizada).toBe(false);
  expect((await portada(rosa.token, peticion('Tomate cherry'))).body.reutilizada).not.toBe(true);
  const publicada = await publicar(rosa.token, d, r.body.id);
  expect(publicada.status).toBe(201);
  expect((await publicar(rosa.token, d, r.body.id)).status).toBe(200);
  expect((await e.get(consumidor.token, `/productos/${d.borrador}`)).body.producto.origenFoto).toBe('IA_SIMULADA');
  expect((await e.get(consumidor.token, '/productos')).body.productos[0].origenFoto).toBe('IA_SIMULADA');
  expect((await e.get(consumidor.token, '/sync/pull')).body.productos[0].origenFoto).toBe('IA_SIMULADA');
  const url = new URL(publicada.body.producto.fotoUrl);
  expect((await request(e.app).get(url.pathname)).status).toBe(200);
  expect((await e.get(rosa.token, '/asistencia/borrador')).body.borrador).toBeNull();
  const propia = await manual(rosa.token);
  expect(propia.origenFoto).toBeUndefined();
});

test('M06 · idempotencia concurrente, variante y cuota por cuenta y global', async () => {
  const simulado = adaptarSimulado();
  simulado.imagen = jest.fn(simulado.imagen);
  e = entornoFase2({ ...opciones, proveedorIA: simulado });
  const d = peticion();
  const r = await Promise.all([portada(rosa.token, d), portada(rosa.token, d)]);
  expect(r.map((x) => x.status)).toEqual([200, 200]);
  expect(simulado.imagen).toHaveBeenCalledTimes(1);
  const variante = peticion('Tomate chonto', { borrador: d.borrador, variante: true });
  const otra = await portada(rosa.token, variante);
  expect(otra.status).toBe(200);
  expect(otra.body.uri).not.toBe(r[0].body.uri);
  expect((await portada(rosa.token, peticion('Yuca'))).status).toBe(200);
  expect((await portada(rosa.token, peticion('Mora'))).body.error.codigo).toBe('IA_LIMITE');
  expect((await portada(otro.token, peticion())).status).toBe(200);
  expect((await portada(otro.token, peticion('Mora'))).body.error.codigo).toBe('IA_LIMITE');
  expect(simulado.imagen).toHaveBeenCalledTimes(4);
});

test('M05 y M07 · falla simulada, entrada ambigua y sugerencias validadas con reglas de respaldo', async () => {
  const proveedorIA = {
    imagen: jest.fn(async () => Buffer.from('respuesta inválida')),
    texto: jest.fn(async () => ({ categoria: 'inventada', unidad: 12, ambiguo: false })),
  };
  e = entornoFase2({ ...opciones, proveedorIA });
  const d = peticion();
  expect((await portada(rosa.token, d)).status).toBe(503);
  expect((await portada(rosa.token, d)).status).toBe(503);
  expect(proveedorIA.imagen).toHaveBeenCalledTimes(1);
  const texto = (datos) => e.post(rosa.token, '/asistencia/texto', datos);
  expect((await texto(d)).status).toBe(404);
  expect((await texto(peticion())).body).toMatchObject({ categoria: 'HORTALIZAS', unidad: 'kg', local: true });
  expect((await texto(peticion('Surtido'))).body).toMatchObject({ ambiguo: true, local: true });
  expect((await texto(peticion('otro', { nombre: 12 }))).status).toBe(400);
  expect((await manual(rosa.token)).origenFoto).toBeUndefined();
});

test('M08 · primera prueba consume como máximo una imagen global y resuelve texto localmente', async () => {
  const configIA = configuracionIA({
    AGROTECH_REVISION_LOCAL: '1', AGROTECH_AI_MODE: 'cloudflare', AGROTECH_AI_ENABLED: 'true',
    AGROTECH_REVISION_IA_PRUEBA: '1', CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'token-ficticio',
  }, { revisionAutorizada: true });
  const muestra = await adaptarSimulado().imagen({ normalizado: 'tomate chonto' });
  const transporteFalso = jest.fn(async () => Response.json({ success: true, result: { image: muestra.toString('base64') } }));
  e = entornoFase2({ ...opciones, configIA, proveedorIA: adaptarCloudflare(configIA, transporteFalso) });

  expect((await e.post(rosa.token, '/asistencia/texto', peticion())).body)
    .toMatchObject({ categoria: 'HORTALIZAS', unidad: 'kg', local: true });
  expect(transporteFalso).not.toHaveBeenCalled();
  const d = peticion();
  const r = await portada(rosa.token, d);
  expect(r.body).toMatchObject({ id: d.solicitud, origen: 'IA' });
  await pool.query("UPDATE asistencia_solicitud SET creada = now() - interval '1 day' WHERE id = $1", [d.solicitud]);
  expect((await portada(rosa.token, d)).status).toBe(200);
  expect((await portada(otro.token, peticion())).body.error.codigo).toBe('IA_LIMITE');
  expect(transporteFalso).toHaveBeenCalledTimes(1);
});

test('M09 · IA real local con transporte simulado permite más de 20 imágenes, variantes y sugerencias', async () => {
  const configIA = configuracionIA({
    NODE_ENV: 'development', AGROTECH_REVISION_LOCAL: '1', AGROTECH_AI_MODE: 'cloudflare', AGROTECH_AI_ENABLED: 'true',
    CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'token-ficticio',
  }, { revisionAutorizada: true });
  const muestra = await adaptarSimulado().imagen({ normalizado: 'tomate chonto' });
  const texto = { estado: 'reconocido', categoria: 'HORTALIZAS', unidad: 'kg',
    descripcion: 'El tomate chonto de pulpa jugosa se puede usar en ensaladas, guisos y salsas caseras.' };
  const transporteFalso = jest.fn(async (url) => Response.json({
    success: true, result: url.endsWith(configIA.imagen) ? { image: muestra.toString('base64') } : { response: texto },
  }));
  e = entornoFase2({ ...opciones, configIA, proveedorIA: adaptarCloudflare(configIA, transporteFalso) });
  const primera = peticion();
  expect((await portada(rosa.token, primera)).body).toMatchObject({ origen: 'IA' });
  expect((await portada(rosa.token, primera)).body.id).toBe(primera.solicitud);
  for (let i = 0; i < 22; i += 1) {
    const variante = peticion('Tomate chonto', { borrador: primera.borrador, variante: true });
    expect((await portada(rosa.token, variante)).body.id).toBe(variante.solicitud);
  }
  expect((await portada(otro.token, peticion('Yuca'))).status).toBe(200);
  expect(transporteFalso).toHaveBeenCalledTimes(24);
  for (let i = 0; i < 10; i += 1) {
    const r = await e.post(rosa.token, '/asistencia/texto', peticion());
    expect(r.body).toMatchObject({ categoria: 'HORTALIZAS', unidad: 'kg', descripcion: expect.stringContaining('tomate chonto') });
    expect(r.body.local).toBeUndefined();
  }

  const cuota = () => Response.json({ errors: [{ code: 3036, message: 'detalle interno' }] }, { status: 429 });
  transporteFalso.mockImplementationOnce(async () => cuota()).mockImplementationOnce(async () => cuota());
  const rechazada = peticion('Mora');
  const r = await portada(rosa.token, rechazada);
  expect(r.status).toBe(429);
  expect(r.body.error).toMatchObject({ codigo: 'IA_CUOTA_PROVEEDOR', mensaje: expect.stringContaining('Cloudflare') });
  expect(JSON.stringify(r.body)).not.toContain('detalle interno');
  expect((await portada(rosa.token, rechazada)).status).toBe(429);
  expect((await e.post(rosa.token, '/asistencia/texto', peticion())).body)
    .toMatchObject({ local: true, codigoAviso: 'IA_CUOTA_PROVEEDOR' });
  expect(transporteFalso).toHaveBeenCalledTimes(36);
  expect((await manual(rosa.token)).origenFoto).toBeUndefined();
});

test('M10 · la biblioteca privada incluye imágenes de M09 y su reutilización no invoca el proveedor', async () => {
  const simulado = adaptarSimulado();
  simulado.imagen = jest.fn(simulado.imagen);
  e = entornoFase2({ ...opciones, proveedorIA: simulado });
  const original = peticion();
  const { body: previa } = await portada(rosa.token, original);
  expect((await elegir(rosa.token, { borrador: original.borrador, portada: previa.id, reutilizar: true })).status).toBe(200);
  await pool.query('UPDATE asistencia_solicitud SET clave = $2 WHERE id = $1',
    [original.solicitud, JSON.stringify(['agricola-natural-v1', 'tomate chonto', 'HORTALIZAS'])]);
  expect((await e.get(rosa.token, '/asistencia/biblioteca')).body).toMatchObject({
    imagenes: [{ id: previa.id, nombre: 'Tomate chonto', origen: 'IA_SIMULADA' }],
  });
  expect((await e.get(otro.token, '/asistencia/biblioteca')).body.imagenes).toEqual([]);
  const nuevo = peticion();
  const cuerpo = { borrador: nuevo.borrador, solicitud: nuevo.solicitud, imagen: previa.id };
  expect((await e.post(otro.token, '/asistencia/biblioteca', cuerpo)).status).toBe(404);
  const cargada = await e.post(rosa.token, '/asistencia/biblioteca', cuerpo);
  expect(cargada.body).toMatchObject({ id: nuevo.solicitud, uri: previa.uri, reutilizada: true });
  expect((await e.post(rosa.token, '/asistencia/biblioteca', cuerpo)).body).toEqual(cargada.body);
  expect((await publicar(rosa.token, nuevo, cargada.body.id)).status).toBe(404);
  expect((await elegir(rosa.token, { borrador: nuevo.borrador, portada: cargada.body.id })).status).toBe(200);
  const publicada = await publicar(rosa.token, { ...nuevo, stock: 2.55 }, cargada.body.id);
  expect(publicada.status).toBe(201);
  expect(publicada.body.producto.stock).toBe(2.55);
  expect(simulado.imagen).toHaveBeenCalledTimes(1);
});

test('M10 · recupera una variedad conocida mal clasificada y admite cultivos fuera de las reglas locales', async () => {
  const texto = jest.fn()
    .mockResolvedValueOnce({ estado: 'ambiguo', categoria: null, unidad: null, descripcion: null })
    .mockResolvedValueOnce({ estado: 'reconocido', categoria: 'FRUTAS', unidad: 'kg',
      descripcion: 'Fruta de sabor agridulce para acompañar postres, preparar mermeladas caseras o consumir sola.' });
  e = entornoFase2({ ...opciones, proveedorIA: { texto } });
  expect((await e.post(rosa.token, '/asistencia/texto', peticion('  TOMATES   CHONTOS  '))).body)
    .toMatchObject({ estado: 'reconocido', fuente: 'local', categoria: 'HORTALIZAS', unidad: 'kg' });
  expect((await e.post(rosa.token, '/asistencia/texto', peticion('Uchuva dorada'))).body)
    .toMatchObject({ estado: 'reconocido', fuente: 'simulada', categoria: 'FRUTAS', unidad: 'kg' });
  expect((await e.post(rosa.token, '/asistencia/texto', peticion('Tomate 300 555 0000'))).status).toBe(400);
  expect((await e.post(rosa.token, '/asistencia/texto', peticion('papa@ejemplo.test'))).status).toBe(400);
  expect(texto).toHaveBeenCalledTimes(2);
});
