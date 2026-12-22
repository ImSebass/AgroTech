const fs = require('node:fs/promises');
const path = require('node:path');
const { test, expect, entrar, red } = require('./ayudas');
const { crearCuenta } = require('../soporte/api');

const carpeta = path.resolve(__dirname, '../resultados/M10');
const boton = (page, name) => page.getByRole('button', { name, exact: true });
const paso = (page, name) => page.getByRole('heading', { name, exact: true });

async function capturar(page, nombre) {
  await fs.mkdir(carpeta, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  const ruta = path.join(carpeta, `${nombre}.png`);
  await page.screenshot({ path: ruta, scale: 'css', animations: 'disabled' });
  await test.info().attach(nombre, { path: ruta, contentType: 'image/png' });
}

test('M10 · publicación, selectores, biblioteca, borrador y capturas web', async ({ page, api }) => {
  test.skip(process.env.E2E_IA_SIMULADA !== '1' || !!process.env.E2E_API_URL, 'Preparar una base E2E local con IA simulada.');
  test.setTimeout(120_000);
  const productor = await crearCuenta(api, { rol: 'PRODUCTOR', municipio: 'Pamplonita' });
  await page.setViewportSize({ width: 390, height: 900 });
  await entrar(page, productor.correo);
  await boton(page, 'Publicar producto').click();
  await expect(paso(page, '1. Producto')).toBeVisible();

  for (const [ancho, alto, etiqueta] of [
    [320, 720, '320'], [360, 800, '360'], [390, 900, '390'], [412, 915, '412'],
    [480, 960, '480'], [768, 1024, 'tableta'], [1366, 900, 'escritorio'], [844, 390, 'horizontal'],
  ]) {
    await page.setViewportSize({ width: ancho, height: alto });
    await expect(boton(page, 'Continuar')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);
    await capturar(page, `01-vacio-${etiqueta}`);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.evaluate(() => { document.body.style.zoom = '1.6'; });
  await expect(boton(page, 'Continuar')).toBeInViewport();
  await capturar(page, '01-vacio-zoom-160');
  await page.evaluate(() => { document.body.style.zoom = ''; });

  const sugerencias = [];
  page.on('request', (r) => { if (/\/asistencia\/(imagen|texto)$/.test(r.url())) sugerencias.push(r.url()); });
  await page.getByLabel('Nombre del producto').fill('Tomate chonto');
  await page.getByRole('switch', { name: 'Sugerir con IA' }).click();
  await page.getByLabel('Nombre del producto').press('Tab');
  expect(sugerencias).toHaveLength(0);
  await boton(page, 'Sugerir datos').click();
  await expect(page.getByLabel('Descripción sugerida')).toHaveValue(/pulpa jugosa/);
  await capturar(page, '02-paso-1-sugerencias');
  await simularCuotaImagen(page);
  await capturar(page, '03-error-ia-cuota');
  await page.unroute('**/asistencia/imagen');

  const respuestaImagen = () => page.waitForResponse((r) => r.url().endsWith('/asistencia/imagen')
    && r.request().method() === 'POST' && r.ok()).then((r) => r.json());
  const [primera] = await Promise.all([respuestaImagen(), boton(page, 'Reintentar imagen').click()]);
  const imagen = page.getByLabel('Imagen representativa del producto');
  await expect(imagen).toBeVisible();
  const [variante] = await Promise.all([respuestaImagen(), boton(page, 'Generar otra').click()]);
  expect(variante.uri).not.toBe(primera.uri);
  await expect(boton(page, 'Usar imagen')).toBeEnabled();
  await capturar(page, '04-paso-1-imagen-ia-simulada');
  await page.getByRole('switch', { name: 'Guardar para reutilizar' }).click();
  await boton(page, 'Usar imagen').click();
  await expect(page.getByText('Imagen aprobada')).toBeVisible();
  await boton(page, 'Imágenes guardadas').click();
  await expect(boton(page, 'Revisar imagen de Tomate chonto')).toBeVisible();
  await boton(page, 'Cerrar imágenes guardadas').click();
  await boton(page, 'Continuar').click();
  await expect(paso(page, '2. Datos de venta')).toBeVisible();
  await expect(boton(page, 'Categoría')).toContainText('Hortalizas');
  await expect(boton(page, 'Unidad de venta')).toContainText('Kilogramo (kg)');
  await page.getByLabel('Cantidad disponible').fill('25');
  await page.getByLabel('Precio por kilo').fill('4500');
  await page.getByLabel('Precio por kilo').press('Tab');
  await expect(page.getByLabel('Precio por kilo')).toHaveValue('$ 4.500');
  await capturar(page, '05-paso-2-sugerido');
  await boton(page, 'Categoría').click();
  await expect(page.getByRole('radio', { name: 'Hortalizas' })).toBeChecked();
  await capturar(page, '06-selector-categoria');
  await boton(page, 'Cerrar categoría').click();
  await boton(page, 'Unidad de venta').click();
  await expect(page.getByRole('radio', { name: 'Kilogramo (kg)' })).toBeChecked();
  await capturar(page, '07-selector-unidad');
  await boton(page, 'Cerrar unidad de venta').click();
  await page.getByLabel('Cantidad disponible').fill('0');
  await boton(page, 'Ver vista previa').click();
  await expect(page.getByText('Escriba una cantidad mayor que 0.')).toBeVisible();
  await boton(page, 'Sumar 1').click();
  await expect(page.getByLabel('Cantidad disponible')).toHaveValue('1');
  await page.getByLabel('Cantidad disponible').fill('25');
  await boton(page, 'Ver vista previa').click();
  await expect(page.getByTestId('vista-previa-publicacion')).toContainText('Pamplonita');
  await expect(page.getByTestId('vista-previa-publicacion')).toContainText('25 kg disponibles');
  await capturar(page, '08-paso-3-vista-previa');
  const antesDeEditar = sugerencias.length;
  await boton(page, 'Editar datos').click();
  await expect(page.getByLabel('Cantidad disponible')).toHaveValue('25');
  await boton(page, 'Atrás').click();
  await boton(page, 'Atrás').click();
  await boton(page, 'Conservar borrador').click();
  await boton(page, 'Publicar producto').click();
  await expect(page.getByLabel('Nombre del producto')).toHaveValue('Tomate chonto');
  await expect(page.getByText('Imagen aprobada')).toBeVisible();
  await boton(page, 'Continuar').click();
  await expect(page.getByLabel('Cantidad disponible')).toHaveValue('25');
  await expect(page.getByLabel('Precio por kilo')).toHaveValue('$ 4.500');
  await boton(page, 'Ver vista previa').click();
  expect(sugerencias).toHaveLength(antesDeEditar);
  await red(page, false);
  await expect(page.getByText(/Puede publicar y dejar el envío pendiente/)).toBeVisible();
  await capturar(page, '09-sin-conexion');
  await red(page, true);
  await expect(page.getByText(/Puede publicar y dejar el envío pendiente/)).toHaveCount(0);
  await boton(page, 'Publicar producto').click();
  await expect(page.getByTestId('aviso-publicado')).toContainText('Tomate chonto');
  await capturar(page, '10-publicacion-satisfactoria');

  await boton(page, 'Publicar producto').click();
  await expect(paso(page, '1. Producto')).toBeVisible();
  await page.getByLabel('Nombre del producto').fill('Papa pastusa');
  await boton(page, 'Subir foto propia').click();
  const archivo = page.waitForEvent('filechooser');
  await boton(page, 'Elegir de la galería').click();
  await (await archivo).setFiles(path.resolve(__dirname, '../fixtures/papa.jpg'));
  await expect(page.getByLabel('Foto del producto')).toBeVisible();
  await capturar(page, '11-paso-1-fotografia-propia');
});

async function simularCuotaImagen(page) {
  await page.route('**/asistencia/imagen', (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    return route.fulfill({
      status: 429,
      headers: { 'Access-Control-Allow-Origin': new URL(page.url()).origin },
      json: { error: { codigo: 'IA_CUOTA_PROVEEDOR', mensaje: 'Cloudflare alcanzó la cuota disponible de Workers AI. Puede continuar con una foto propia.' } },
    });
  });
  await boton(page, 'Generar imagen').click();
  await expect(page.getByTestId('error-ia-imagen')).toContainText('cuota disponible');
  await expect(page.getByLabel('Descripción sugerida')).toHaveValue(/pulpa jugosa/);
}
