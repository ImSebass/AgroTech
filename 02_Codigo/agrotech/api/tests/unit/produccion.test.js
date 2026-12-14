'use strict';

// AT-11-001: configuración de producción independiente del alojamiento (O-6, B-8, B-10 y fotos persistentes).
const express = require('express');
const request = require('supertest');
const { saltosProxy, validarFotos, credencialesFcm, validarRemitente } = require('../../src/config/politicas');
const { ipDe } = require('../../src/tiempo-real/servidorWs');
const { createApp } = require('../../src/app');

describe('O-6 · TRUST_PROXY', () => {
  test('por defecto un proxy de confianza', () => {
    expect(saltosProxy(undefined)).toBe(1);
    expect(saltosProxy('')).toBe(1);
  });

  test.each([['0', 0], ['1', 1], ['2', 2], ['5', 5]])('acepta %s', (valor, esperado) => {
    expect(saltosProxy(valor)).toBe(esperado);
  });

  test.each(['-1', '6', 'true', '1.5', 'uno', '10.0.0.0/8'])('rechaza %s con un mensaje que nombra la variable', (valor) => {
    expect(() => saltosProxy(valor)).toThrow('TRUST_PROXY');
  });

  // El WebSocket y Express deben llegar a la misma IP: es la clave de los límites por IP (SEG-03).
  const casos = [];
  for (const saltos of [0, 1, 2, 3]) {
    for (const xff of [undefined, '203.0.113.7', '6.6.6.6, 203.0.113.7', '6.6.6.6, 7.7.7.7, 203.0.113.7']) casos.push([saltos, xff]);
  }
  test.each(casos)('con %s saltos y X-Forwarded-For %s, ipDe coincide con req.ip de Express', async (saltos, xff) => {
    const app = express();
    app.set('trust proxy', saltos);
    app.get('/', (req, res) => res.json({ express: req.ip, ws: ipDe(req, saltos) }));
    const peticion = request(app).get('/');
    if (xff) peticion.set('X-Forwarded-For', xff);
    const { body } = await peticion;
    expect(body.ws).toBe(body.express);
  });

  test('un X-Forwarded-For falsificado no cambia la IP con 0 saltos ni la del último proxy con 1', () => {
    const req = (xff) => ({ headers: { 'x-forwarded-for': xff }, socket: { remoteAddress: '10.0.0.9' } });
    expect(ipDe(req('1.2.3.4'), 0)).toBe('10.0.0.9');
    // El atacante envía «1.2.3.4»; el proxy añade la IP real 198.51.100.20 al final.
    expect(ipDe(req('1.2.3.4, 198.51.100.20'), 1)).toBe('198.51.100.20');
  });
});

describe('B-10 · HSTS', () => {
  const deps = { pool: { query: async () => ({ rows: [] }) }, fcm: null, almacenFotos: { tipo: 's3' }, limites: null };

  test('en producción la API envía Strict-Transport-Security', async () => {
    const res = await request(createApp({ ...deps, hsts: true })).get('/api/v1/no-existe');
    expect(res.headers['strict-transport-security']).toBe('max-age=15552000');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  test('fuera de producción no la envía (desarrollo por http en la red local)', async () => {
    const res = await request(createApp({ ...deps, hsts: false })).get('/api/v1/no-existe');
    expect(res.headers['strict-transport-security']).toBeUndefined();
  });
});

describe('Fotos en producción', () => {
  const s3 = (extra = {}) => ({ driver: 's3', s3Bucket: 'agrotech-fotos', s3Endpoint: '', urlBase: '', ...extra });

  test('fuera de producción no se valida nada', () => {
    expect(() => validarFotos({ entorno: 'development', fotos: { driver: 'local' }, dirDeclarado: false })).not.toThrow();
  });

  test('driver local sin FOTOS_DIR declarado: no arranca (disco efímero)', () => {
    expect(() => validarFotos({ entorno: 'production', fotos: { driver: 'local' }, dirDeclarado: false })).toThrow('FOTOS_DIR');
    expect(() => validarFotos({ entorno: 'production', fotos: { driver: 'local' }, dirDeclarado: true })).not.toThrow();
  });

  test('Amazon S3 con bucket: arranca', () => {
    expect(() => validarFotos({ entorno: 'production', fotos: s3() })).not.toThrow();
  });

  test.each([
    ['sin bucket', s3({ s3Bucket: '' }), 'FOTOS_S3_BUCKET'],
    ['endpoint sin https', s3({ s3Endpoint: 'http://cuenta.r2.cloudflarestorage.com', urlBase: 'https://fotos.ejemplo.org' }), 'FOTOS_S3_ENDPOINT'],
    ['endpoint sin URL pública', s3({ s3Endpoint: 'https://cuenta.r2.cloudflarestorage.com' }), 'FOTOS_URL_BASE'],
    ['URL pública sin https', s3({ urlBase: 'http://fotos.ejemplo.org' }), 'FOTOS_URL_BASE'],
  ])('S3: %s → no arranca', (_c, fotos, variable) => {
    expect(() => validarFotos({ entorno: 'production', fotos })).toThrow(variable);
  });

  test('servicio compatible (R2) completo: arranca', () => {
    expect(() => validarFotos({
      entorno: 'production', fotos: s3({ s3Endpoint: 'https://cuenta.r2.cloudflarestorage.com', urlBase: 'https://fotos.ejemplo.org' }),
    })).not.toThrow();
  });
});

describe('Remitente del correo en producción', () => {
  test('sin declarar, vacío o sin dirección: no arranca y nombra la variable', () => {
    for (const remitente of [undefined, '', '   ', 'AgroTech', 'AgroTech <sin-arroba>', 'avisos@localhost']) {
      expect(() => validarRemitente({ entorno: 'production', remitente })).toThrow(/CORREO_REMITENTE/);
    }
  });

  test('una dirección propia, con o sin nombre visible, es válida', () => {
    expect(() => validarRemitente({ entorno: 'production', remitente: 'avisos@dominio-propio.org' })).not.toThrow();
    expect(() => validarRemitente({ entorno: 'production', remitente: 'AgroTech <avisos@dominio-propio.org>' })).not.toThrow();
  });

  test('fuera de producción se usa el remitente de serie', () => {
    expect(() => validarRemitente({ entorno: 'development', remitente: undefined })).not.toThrow();
    expect(() => validarRemitente({ entorno: 'test', remitente: '' })).not.toThrow();
  });
});

describe('ERR-47 · campos del perfil en la bitácora', () => {
  const { resumenCampos } = require('../../src/modules/perfil/perfil.service');

  test('nunca corta un nombre de campo por la mitad y respeta los 20 caracteres', () => {
    expect(resumenCampos(['veredaDireccion'])).toBe('veredaDireccion');
    expect(resumenCampos(['telefono', 'municipio', 'veredaDireccion'])).toBe('telefono,municipio');
    expect(resumenCampos(['telefono', 'municipio', 'veredaDireccion']).length).toBeLessThanOrEqual(20);
    expect(resumenCampos(['unNombreDeCampoMuyLargoQueNoCabe'])).toBe('EXITOSO');
  });
});

describe('B-8 · credenciales de FCM', () => {
  const cuenta = { type: 'service_account', project_id: 'agrotech-ejemplo', client_email: 'fcm@agrotech-ejemplo.iam.gserviceaccount.com', private_key: 'LLAVE-FICTICIA' };
  const leerArchivo = jest.fn(() => JSON.stringify(cuenta));

  test('sin ninguna variable, avisos push desactivados', () => {
    expect(credencialesFcm({ ruta: '', contenido: '', leerArchivo })).toBeNull();
  });

  test('ruta a un archivo secreto', () => {
    expect(credencialesFcm({ ruta: '/etc/secrets/fcm.json', contenido: '', leerArchivo })).toEqual(cuenta);
    expect(leerArchivo).toHaveBeenCalledWith('/etc/secrets/fcm.json');
  });

  test('contenido JSON en la variable', () => {
    expect(credencialesFcm({ ruta: '', contenido: JSON.stringify(cuenta), leerArchivo })).toEqual(cuenta);
  });

  test('contenido JSON en base64', () => {
    expect(credencialesFcm({ ruta: '', contenido: Buffer.from(JSON.stringify(cuenta)).toString('base64'), leerArchivo })).toEqual(cuenta);
  });

  test('las dos variables a la vez: no arranca', () => {
    expect(() => credencialesFcm({ ruta: '/x.json', contenido: '{}', leerArchivo })).toThrow('no las dos');
  });

  test('JSON inválido: error sin el valor', () => {
    let mensaje = '';
    try { credencialesFcm({ ruta: '', contenido: '{"private_key":"SECRETO"', leerArchivo }); } catch (e) { mensaje = e.message; }
    expect(mensaje).toMatch('FCM_CREDENCIALES_JSON');
    expect(mensaje).not.toMatch('SECRETO');
  });

  test('JSON que no es una cuenta de servicio: no arranca', () => {
    expect(() => credencialesFcm({ ruta: '', contenido: '{"project_id":"x"}', leerArchivo })).toThrow('cuenta de servicio');
  });
});
