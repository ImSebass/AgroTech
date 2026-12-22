'use strict';

const { adaptarCloudflare, configuracionIA, validarSugerencias } = require('../../src/modules/asistencia/proveedores');
const { credencialesDemo } = require('../../src/config/ia-demo');
const { promptImagen, reglaLocal } = require('../../src/modules/asistencia/agricultura');

const config = {
  cuenta: 'a'.repeat(32), token: 'token-ficticio',
  imagen: '@cf/black-forest-labs/flux-1-schnell', texto: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
};
const json = (result) => Response.json({ success: true, result });
const ficha = {
  estado: 'reconocido', categoria: 'HORTALIZAS', unidad: 'kg',
  descripcion: 'El tomate chonto de pulpa jugosa se puede usar en ensaladas, guisos y salsas caseras.',
};

test('la revisión conserva el bloqueo del proveedor real y el conector está apagado por defecto', () => {
  expect(configuracionIA({}).modo).toBe('apagado');
  const env = { AGROTECH_AI_ENABLED: 'true', AGROTECH_AI_MODE: 'cloudflare' };
  expect(configuracionIA({ ...env, AGROTECH_REVISION_LOCAL: '1' }).modo).toBe('apagado');
  expect(configuracionIA({ ...env, NODE_ENV: 'test' }).modo).toBe('apagado');
  expect(configuracionIA({ ...env, AGROTECH_AI_MODE: 'simulado', AGROTECH_REVISION_LOCAL: '1' }).modo).toBe('simulado');
  expect(configuracionIA({ ...env, AGROTECH_REVISION_LOCAL: '1', AGROTECH_REVISION_IA_PRUEBA: '1' },
    { revisionAutorizada: true })).toMatchObject({ modo: 'cloudflare', pruebaUnaImagen: true, limites: { imagen: [1, 1], texto: [8, 40] } });
});

test('el archivo privado solo aporta las dos credenciales y descarta marcadores', () => {
  const entrada = `CLOUDFLARE_ACCOUNT_ID=${'a'.repeat(32)}\nCLOUDFLARE_API_TOKEN=token-ficticio-para-pruebas\nNODE_OPTIONS=valor-ajeno\n`;
  expect(credencialesDemo(() => entrada)).toEqual({ CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'token-ficticio-para-pruebas' });
  expect(credencialesDemo(() => 'CLOUDFLARE_ACCOUNT_ID=IDENTIFICADOR_FICTICIO')).toEqual({ CLOUDFLARE_ACCOUNT_ID: '', CLOUDFLARE_API_TOKEN: '' });
});

test('usa el destino fijo y lee las respuestas REST de imagen y texto de la configuración', async () => {
  const respuesta = ficha;
  const jpg = Buffer.from([255, 216, 255, 217]);
  const fetchFalso = jest.fn()
    .mockResolvedValueOnce(json({ image: jpg.toString('base64') }))
    .mockResolvedValueOnce(json({ response: JSON.stringify(respuesta) }));
  const ia = adaptarCloudflare(config, fetchFalso);
  expect(await ia.imagen({ nombre: 'Tomate chonto' })).toEqual(jpg);
  expect(await ia.texto({ nombre: 'Tomate chonto' })).toEqual(respuesta);
  const [url, req] = fetchFalso.mock.calls[0];
  expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/${config.cuenta}/ai/run/${config.imagen}`);
  expect(req).toMatchObject({ method: 'POST', redirect: 'error' });
  expect(JSON.parse(req.body)).toMatchObject({ prompt: expect.stringContaining('"Tomate chonto"'), steps: 4 });
  expect(JSON.parse(fetchFalso.mock.calls[1][1].body)).toMatchObject({ response_format: { type: 'json_object' } });
  expect(validarSugerencias(respuesta)).toEqual(ficha);
  expect(() => validarSugerencias({ ...respuesta, descripcion: 'Producto cosechado hoy y certificado, de calidad garantizada.' })).toThrow();
});

test('lee respuestas estructuradas que el proveedor ya decodificó', async () => {
  const respuesta = ficha;
  const fetchFalso = jest.fn(async () => json({ response: respuesta }));
  await expect(adaptarCloudflare(config, fetchFalso).texto({ nombre: 'Tomate chonto' })).resolves.toEqual(respuesta);
});

test('lee un único bloque Markdown y distingue el JSON malformado del texto válido', async () => {
  const fetchFalso = jest.fn()
    .mockResolvedValueOnce(json({ response: '```json\n' + JSON.stringify(ficha) + '\n```' }))
    .mockResolvedValueOnce(json({ response: '{"estado":' }));
  const ia = adaptarCloudflare(config, fetchFalso);
  await expect(ia.texto({ nombre: 'Tomate chonto' })).resolves.toEqual(ficha);
  await expect(ia.texto({ nombre: 'Tomate chonto' })).rejects.toMatchObject({ codigo: 'invalida' });
  expect(() => validarSugerencias({ ...ficha, categoria: 'Hortalizas' })).toThrow();
  expect(() => validarSugerencias({ ...ficha, unidad: 'gramos' })).toThrow();
});

test.each([
  ['Tomate chonto', 'HORTALIZAS', 'kg'], ['Tomate de árbol', 'FRUTAS', 'kg'], ['Tomate cherry', 'HORTALIZAS', 'kg'],
  ['Papa pastusa', 'TUBERCULOS', 'kg'], ['Papa criolla', 'TUBERCULOS', 'kg'], ['Papa capira', 'TUBERCULOS', 'kg'],
  ['Aguacate Hass', 'FRUTAS', 'kg'], ['Aguacate papelillo', 'FRUTAS', 'kg'],
  ['Cebolla junca', 'HORTALIZAS', 'kg'], ['Cebolla cabezona', 'HORTALIZAS', 'kg'],
  ['Plátano hartón', 'PLATANO', 'unidad'], ['Banano', 'PLATANO', 'unidad'],
  ['Yuca', 'TUBERCULOS', 'kg'], ['Arracacha', 'TUBERCULOS', 'kg'], ['Zanahoria', 'HORTALIZAS', 'kg'],
  ['Mora de Castilla', 'FRUTAS', 'kg'], ['Fresa', 'FRUTAS', 'kg'], ['Maracuyá', 'FRUTAS', 'kg'], ['Lulo', 'FRUTAS', 'kg'], ['Guayaba', 'FRUTAS', 'kg'],
  ['Fríjol rojo', 'GRANOS', 'kg'], ['Arveja', 'GRANOS', 'kg'], ['Maíz amarillo', 'GRANOS', 'kg'],
  ['Café pergamino', 'CAFE_CACAO', 'kg'], ['Café tostado en grano', 'CAFE_CACAO', 'kg'], ['Cacao en grano', 'CAFE_CACAO', 'kg'],
  ['Leche de vaca', 'LACTEOS_HUEVOS', 'litro'], ['Huevos campesinos', 'LACTEOS_HUEVOS', 'docena'],
  ['Queso campesino', 'LACTEOS_HUEVOS', 'kg'], ['Miel de abejas', 'OTROS', 'kg'],
  ['  TOMATES   CHONTOS  ', 'HORTALIZAS', 'kg'], ['tomate de arbol', 'FRUTAS', 'kg'], ['Frijoles rojos', 'GRANOS', 'kg'],
  ['Cafe Pergamino', 'CAFE_CACAO', 'kg'], ['Platanos Hartones', 'PLATANO', 'unidad'],
])('%s conserva clasificación, unidad y una descripción útil', (nombre, categoria, unidad) => {
  const sugerencia = validarSugerencias(reglaLocal(nombre));
  expect(sugerencia).toMatchObject({ estado: 'reconocido', categoria, unidad });
  expect(sugerencia.descripcion.length).toBeGreaterThanOrEqual(80);
});

test.each([['Surtido', 'ambiguo'], ['Televisor', 'no_agricola'], ['Uchuva dorada', 'sin_sugerencia']])('%s distingue %s', (nombre, estado) => {
  expect(reglaLocal(nombre).estado).toBe(estado);
});

test('los prompts distinguen presentación y encuadre, con variantes sin parámetros extra', () => {
  expect(promptImagen({ nombre: 'Tomate chonto' })).toMatch(/Photorealistic.*slightly elongated oval/i);
  expect(promptImagen({ nombre: 'Papa pastusa' })).toContain('dry soil');
  expect(promptImagen({ nombre: 'Aguacate Hass' })).toContain('Pebbly');
  expect(promptImagen({ nombre: 'Café pergamino' })).toMatch(/papery husks/);
  expect(promptImagen({ nombre: 'Café tostado en grano' })).toContain('roasted brown coffee');
  expect(promptImagen({ nombre: 'Huevos campesinos' })).toContain('pulp tray');
  expect(promptImagen({ nombre: 'Leche de vaca' })).toContain('food-grade carafe');
  expect(new Set([0, 1, 2].map((alternativa) => promptImagen({ nombre: 'Tomate chonto', variante: true, alternativa }))).size).toBe(3);
});

test.each([[401, 'autenticacion', null], [403, 'autenticacion', null], [429, 'cuota', 3036],
  [429, 'proveedor', 3040], [429, 'proveedor', null], [503, 'proveedor', null], [408, 'conexion', null]])(
  'maneja HTTP %s sin reenviar la petición',
  async (status, codigo, error) => {
    const fetchFalso = jest.fn(async () => Response.json({ errors: error ? [{ code: error }] : [] }, { status }));
    await expect(adaptarCloudflare(config, fetchFalso).imagen({ nombre: 'Tomate chonto' })).rejects.toMatchObject({ codigo });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  },
);

test('solo el perfil local de IA real autorizado en desarrollo omite las cuotas diarias', () => {
  const env = { NODE_ENV: 'development', AGROTECH_REVISION_LOCAL: '1', AGROTECH_AI_ENABLED: 'true', AGROTECH_AI_MODE: 'cloudflare' };
  const autorizada = { revisionAutorizada: true };
  expect(configuracionIA(env, autorizada).sinCuotasDiarias).toBe(true);
  expect(configuracionIA(env).sinCuotasDiarias).toBe(false);
  for (const perfil of [{ NODE_ENV: 'production' }, { AGROTECH_REVISION_LOCAL: '0' },
    { AGROTECH_AI_MODE: 'simulado' }, { AGROTECH_REVISION_IA_PRUEBA: '1' }]) {
    expect(configuracionIA({ ...env, ...perfil }, autorizada).sinCuotasDiarias).toBe(false);
  }
});
