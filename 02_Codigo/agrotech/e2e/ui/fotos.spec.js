// AT-08-002 · Respaldo profesional de la foto del producto en la app web.
// Cada caso publica dos productos con foto real del mismo productor: uno de referencia, cuya foto carga, y otro cuya foto
// falla solo en el navegador: archivo inexistente (404), dañado (200 con bytes que no son JPEG), error del servidor (500)
// o conexión cortada. En todos debe quedar el dibujo de la categoría con las mismas dimensiones que la foto cargada
// (±1 px) y nunca otra foto. La carga lenta muestra el respaldo hasta que llega la foto. La API no se toca.
const crypto = require('node:crypto');
const { test, expect, entrar } = require('./ayudas');
const { crearCuenta, publicar } = require('../soporte/api');

const marca = () => crypto.randomBytes(3).toString('hex');
const FALLOS = {
  inexistente: (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'No encontrado' }),
  danada: (route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: Buffer.from('esto no es un JPEG') }),
  'error del servidor': (route) => route.fulfill({ status: 500, contentType: 'text/plain', body: 'Error' }),
  'sin conexion': (route) => route.abort('internetdisconnected'),
};
const TOLERANCIA = 1; // px, por redondeo de subpíxeles

/**
 * Publica dos tomates con su foto real («<m> bien», referencia, y «<m> falla») y los busca en el catálogo.
 * `preparar(falla)` instala el fallo antes de que la app pida nada. Devuelve las dos tarjetas y los dos productos.
 */
async function dosTarjetas(page, api, preparar) {
  const m = marca();
  const marta = await crearCuenta(api, { rol: 'PRODUCTOR', municipio: 'Chinácota' });
  const datos = (n) => ({ nombre: `Tomate ${m} ${n}`, categoria: 'HORTALIZAS', unidad: 'canastilla', precio: 48000, stock: 12, municipio: 'Chinácota' });
  const bien = await publicar(api, marta.token, datos('bien'), 'tomate');
  const falla = await publicar(api, marta.token, datos('falla'), 'tomate');
  expect(falla.miniaturaUrl).toMatch(/_min\.jpg$/);
  await preparar(falla);
  const andres = await crearCuenta(api);
  await entrar(page, andres.correo);
  await page.getByLabel('Buscar productos').fill(`tomate ${m}`);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  const tarjeta = (p) => page.getByRole('button', { name: new RegExp(`^${p.nombre},`) });
  await expect(tarjeta(bien)).toBeVisible({ timeout: 15_000 });
  await expect(tarjeta(falla)).toBeVisible();
  return { bien, falla, tarjetaBien: tarjeta(bien), tarjetaFalla: tarjeta(falla) };
}

/** La foto dentro de `cont` ya está decodificada (react-native-web pone el <img> desde el principio). */
const decodificada = (cont) => cont.locator('img').evaluateAll((els) => els.length > 0 && els.every((e) => e.naturalWidth > 0));

/** Caja de un elemento, esperando a que no cambie entre dos lecturas (fuentes y diseño ya asentados). */
async function cajaEstable(loc) {
  let previa = null;
  let actual = null;
  await expect.poll(async () => {
    previa = actual;
    const b = await loc.boundingBox();
    actual = b && { ancho: Math.round(b.width * 10) / 10, alto: Math.round(b.height * 10) / 10 };
    return Boolean(previa && actual && actual.ancho > 0 && previa.ancho === actual.ancho && previa.alto === actual.alto);
  }, { timeout: 10_000 }).toBe(true);
  return actual;
}

/** Compara la caja del respaldo con la de la foto cargada y deja la medida en la salida de la prueba (evidencia). */
function mismasDimensiones(contexto, caso, foto, respaldo) {
  console.log(`[medida] ${contexto} · ${caso}: foto ${foto.ancho}×${foto.alto} px; respaldo ${respaldo.ancho}×${respaldo.alto} px`);
  expect(Math.abs(foto.ancho - respaldo.ancho)).toBeLessThanOrEqual(TOLERANCIA);
  expect(Math.abs(foto.alto - respaldo.alto)).toBeLessThanOrEqual(TOLERANCIA);
}

/** El contenedor muestra el respaldo y ninguna imagen (ni la suya ni la de otro producto). */
async function soloRespaldo(cont) {
  await expect(cont.getByTestId('foto-producto-imagen')).toHaveCount(0, { timeout: 10_000 });
  await expect(cont.locator('img')).toHaveCount(0);
}

for (const [caso, fallar] of Object.entries(FALLOS)) {
  test(`Fotos: con la foto ${caso}, la tarjeta muestra el respaldo con las mismas dimensiones`, { tag: '@fotos' }, async ({ page, api }) => {
    const { tarjetaBien, tarjetaFalla } = await dosTarjetas(page, api, (p) => page.route(p.miniaturaUrl, fallar));
    await expect.poll(() => decodificada(tarjetaBien), { timeout: 15_000 }).toBe(true);
    await expect(tarjetaFalla.getByTestId('foto-producto')).toBeVisible();
    await soloRespaldo(tarjetaFalla);
    mismasDimensiones('tarjeta', caso,
      await cajaEstable(tarjetaBien.getByTestId('foto-producto')),
      await cajaEstable(tarjetaFalla.getByTestId('foto-producto')));
  });
}

test('Fotos: con la carga lenta se ve el respaldo y después la foto de ese producto', { tag: '@fotos' }, async ({ page, api }) => {
  let soltar;
  let pedida = false;
  const retenida = new Promise((r) => { soltar = r; });
  const { falla, tarjetaFalla } = await dosTarjetas(page, api, (p) => page.route(p.miniaturaUrl, async (route) => {
    pedida = true;
    await retenida;
    await route.continue();
  }));
  await expect.poll(() => pedida).toBe(true);
  await expect(tarjetaFalla.getByTestId('foto-producto')).toBeVisible();
  expect(await decodificada(tarjetaFalla)).toBe(false); // mientras tanto solo se ve el respaldo de la categoría
  soltar();
  await expect.poll(() => decodificada(tarjetaFalla), { timeout: 15_000 }).toBe(true);
  // Solo la foto de ese producto: una imagen en la tarjeta y con su dirección.
  await expect(tarjetaFalla.locator('img')).toHaveCount(1);
  await expect(tarjetaFalla.locator('img')).toHaveAttribute('src', falla.miniaturaUrl);
});

for (const caso of ['inexistente', 'danada', 'error del servidor']) {
  test(`Fotos: en la ficha, con la foto ${caso}, se ve el respaldo con las mismas dimensiones y la ficha funciona`, { tag: '@fotos' }, async ({ page, api }) => {
    const { bien, falla, tarjetaBien, tarjetaFalla } = await dosTarjetas(page, api, (p) => page.route(p.fotoUrl, FALLOS[caso]));
    // Referencia: la ficha del producto cuya foto carga. Se anuncia «Foto de <producto>».
    await tarjetaBien.click();
    const fotoBien = page.getByRole('img', { name: `Foto de ${bien.nombre}` });
    await expect(fotoBien).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => decodificada(fotoBien), { timeout: 15_000 }).toBe(true);
    const referencia = await cajaEstable(fotoBien);
    await page.getByRole('button', { name: 'Atrás' }).click();
    // Ficha con la foto que falla: respaldo, nombre accesible «<producto>: sin foto» y ninguna imagen.
    await tarjetaFalla.click();
    const respaldo = page.getByRole('img', { name: `${falla.nombre}: sin foto` });
    await expect(respaldo).toBeVisible({ timeout: 15_000 });
    await expect(respaldo).toHaveAttribute('data-testid', 'foto-producto');
    await soloRespaldo(respaldo);
    await expect(page.getByRole('img', { name: `Foto de ${falla.nombre}` })).toHaveCount(0);
    mismasDimensiones('ficha', caso, referencia, await cajaEstable(respaldo));
    await expect(page.getByRole('heading', { name: falla.nombre })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Agregar al carrito' })).toBeEnabled();
  });
}
