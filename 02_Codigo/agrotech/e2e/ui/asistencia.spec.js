const { test, expect, entrar, evidencia } = require('./ayudas');
const { auth, crearCuenta } = require('../soporte/api');

test('M05–M07: publicación asistida y procedencia visible desde otra cuenta', async ({ page, api, otraPagina }) => {
  test.skip(process.env.E2E_IA_SIMULADA !== '1' || !!process.env.E2E_API_URL, 'Requiere la API E2E local en modo simulado.');
  const productor = await crearCuenta(api, { rol: 'PRODUCTOR' });
  const consumidor = await crearCuenta(api);
  const estado = await api.get('asistencia', { headers: auth(productor.token) });
  expect(estado.ok()).toBe(true);
  expect((await estado.json()).activa).toBe(true);

  await entrar(page, productor.correo);
  await page.getByRole('button', { name: 'Publicar producto' }).click();
  await page.getByLabel('Nombre del producto').fill('Tomate chonto');
  await page.getByRole('switch', { name: 'Sugerir con IA' }).click();
  await page.getByLabel('Nombre del producto').press('Tab');
  await page.getByRole('button', { name: 'Sugerir datos' }).click();
  await page.getByRole('button', { name: 'Generar imagen' }).click();
  await expect(page.getByTestId('origen-portada')).toContainText('IA simulada');
  await evidencia(page, 'entrada IA simulada');
  await page.getByRole('button', { name: 'Usar imagen' }).click();
  await expect(page.getByText('Imagen aprobada')).toBeVisible();
  await page.getByLabel('Descripción sugerida').fill('Consulte al vendedor para acordar la compra.');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Categoría', exact: true })).toContainText('Hortalizas');
  await expect(page.getByRole('button', { name: 'Unidad de venta', exact: true })).toContainText('Kilogramo (kg)');
  await page.getByLabel('Precio por kilo').fill('4500');
  await page.getByRole('button', { name: 'Ver vista previa', exact: true }).click();
  await expect(page.getByTestId('vista-previa-precio')).toContainText('$ 4.500 / kg');
  const [publicacion] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/v1/productos') && r.request().method() === 'POST' && r.status() === 201),
    page.getByRole('button', { name: 'Publicar producto', exact: true }).click(),
  ]);
  await expect(page.getByTestId('aviso-publicado')).toContainText('Tomate chonto');

  const { producto } = await publicacion.json();
  await entrar(otraPagina, consumidor.correo);
  const tarjeta = otraPagina.getByRole('button', { name: /^Tomate chonto,.*IA simulada/ }).first();
  await expect(tarjeta.getByTestId('origen-portada')).toContainText('IA simulada');
  await tarjeta.click();
  await expect(otraPagina).toHaveURL(new RegExp(`/consumidor/producto/${producto.id}$`));
  const ficha = otraPagina.getByRole('heading', { name: 'Tomate chonto', exact: true }).locator('..');
  await expect(ficha.getByTestId('origen-portada')).toContainText('IA simulada');
  await expect(otraPagina.getByText('Imagen representativa. Puede diferir del producto entregado.')).toBeVisible();
  await expect(otraPagina.getByText('Consulte al vendedor para acordar la compra.')).toBeVisible();
  await evidencia(otraPagina, 'origen en ficha del consumidor');
});
