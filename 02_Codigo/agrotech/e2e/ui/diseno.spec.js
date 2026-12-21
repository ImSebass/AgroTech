// AT-07-001 · Recorrido del flujo de compra con capturas de diseño y revisión de accesibilidad de cada pantalla:
// catálogo → ficha → carrito → confirmación → pago (pendiente, «Verificar pago», rechazado y aprobado).
// El pago se resuelve con eventos firmados con el secreto local de pruebas: la app nunca abre la página de Wompi aquí,
// así que la prueba no hace ninguna petición a servicios externos.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect, entrar } = require('./ayudas');
const { auth, json, crearCuenta, publicar, eventoWompi } = require('../soporte/api');
const { WOMPI_SECRETO_EVENTOS } = require('../entorno');

const SALIDA = path.resolve(__dirname, '../resultados/diseno');
const TOQUE_MINIMO = 48; // dp (px en la vista web con escala 1): mínimo accesible del sistema de diseño
// Antes del rediseño solo se registraban los problemas (evidencia «antes»); con el sistema de diseño se exige que no haya ninguno.
const EXIGIR_ACCESIBILIDAD = true;

test.skip(!WOMPI_SECRETO_EVENTOS, 'Sin el secreto de eventos de pruebas no se puede simular el resultado del pago');

/** Controles visibles sin nombre accesible o con un área táctil menor de 48 × 48 (los campos de texto: solo alto). */
async function revisarAccesibilidad(page) {
  return page.$$eval('[role="button"], [role="radio"], [role="checkbox"], [role="link"], input, textarea', (els, minimo) => els
    .filter((e) => e.offsetParent !== null)
    .map((e) => {
      const r = e.getBoundingClientRect();
      const nombre = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || '').trim();
      const campo = e.tagName === 'INPUT' || e.tagName === 'TEXTAREA';
      const pequeno = r.height + 0.5 < minimo || (!campo && r.width + 0.5 < minimo);
      return { nombre: nombre.slice(0, 60), alto: Math.round(r.height), ancho: Math.round(r.width), sinNombre: !nombre, pequeno };
    })
    .filter((c) => c.sinNombre || c.pequeno), TOQUE_MINIMO);
}

test('Diseño: recorrido de compra y pago con capturas y revisión de accesibilidad', { tag: '@diseno' }, async ({ page, api }) => {
  test.setTimeout(120_000);
  fs.mkdirSync(SALIDA, { recursive: true });
  const informe = {};
  const capturar = async (nombre) => {
    await page.waitForTimeout(800); // imágenes y transiciones
    const ruta = path.join(SALIDA, `${nombre}.png`);
    await page.screenshot({ path: ruta });
    await test.info().attach(nombre, { path: ruta, contentType: 'image/png' });
    informe[nombre] = await revisarAccesibilidad(page);
  };

  const rosa = await crearCuenta(api, { rol: 'PRODUCTOR', nombres: 'Rosa', municipio: 'Silos' });
  const andres = await crearCuenta(api, { nombres: 'Andrés', municipio: 'Silos' });
  await publicar(api, rosa.token, { nombre: 'Plátano hartón', categoria: 'PLATANO', unidad: 'canastilla', precio: 42000, stock: 15, municipio: 'Silos', descripcion: 'Plátano de clima templado, cosechado esta semana.' }, 'platano');
  await publicar(api, rosa.token, { nombre: 'Cebolla junca', categoria: 'HORTALIZAS', unidad: 'arroba', precio: 38000, stock: 30, municipio: 'Silos' }, 'cebolla');
  await publicar(api, rosa.token, { nombre: 'Papa pastusa', categoria: 'TUBERCULOS', unidad: 'bulto', precio: 85000, stock: 20, municipio: 'Silos', descripcion: 'Papa pastusa de páramo, lavada y seleccionada.' }, 'papa');

  // Catálogo filtrado por el municipio de la productora: lo recién publicado va primero.
  await entrar(page, andres.correo);
  await expect(page.getByRole('button', { name: /^Mi carrito/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Filtros', exact: true }).click();
  await page.getByRole('button', { name: 'Elegir municipio' }).click();
  await page.getByLabel('Buscar municipio').fill('silos');
  await page.getByRole('radio', { name: 'Silos', exact: true }).click();
  await page.getByRole('button', { name: 'Aplicar filtros' }).click();
  const tarjeta = page.getByRole('button', { name: /^Papa pastusa, .* Silos/ }).first();
  await expect(tarjeta).toBeVisible({ timeout: 15_000 });
  await capturar('01_catalogo');

  // Ficha del producto y agregar al carrito.
  await tarjeta.click();
  await expect(page.getByRole('heading', { name: 'Papa pastusa' })).toBeVisible({ timeout: 15_000 });
  await capturar('02_ficha');
  await page.getByRole('button', { name: /Agregar al carrito/ }).click();
  await expect(page.getByTestId('aviso-agregado')).toBeVisible();
  await capturar('03_ficha_agregado');

  // Carrito y confirmación con pago en línea.
  await page.getByRole('button', { name: /Ver carrito/ }).click();
  await expect(page.getByTestId('total-carrito')).toContainText('85.000');
  await capturar('04_carrito');
  await page.getByLabel('Punto de entrega').fill('Parque principal de Silos');
  await page.getByRole('radio', { name: 'Mañana' }).click();
  await page.getByRole('radio', { name: /^En línea/ }).click();
  await page.getByRole('button', { name: 'Confirmar pedido' }).scrollIntoViewIfNeeded();
  await capturar('05_confirmar_compra');
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();

  // Pago pendiente: el pedido existe y falta pagar.
  await expect(page.getByRole('button', { name: 'Pagar en línea' })).toBeVisible({ timeout: 15_000 });
  await capturar('06_pago_pendiente');
  const idPedido = new URL(page.url()).pathname.split('/').pop();

  // Pago iniciado (la app lo inicia antes de abrir Wompi): aparece «Verificar pago».
  const iniciar = async () => {
    const r = await api.post(`pedidos/${idPedido}/pago`, { headers: auth(andres.token) });
    expect(r.status(), await r.text()).toBe(201);
    return (await json(r)).pago;
  };
  const evento = (pago, status) => api.post('pagos/wompi/eventos', {
    data: eventoWompi({ status, reference: pago.referencia, amount: pago.montoCentavos, secreto: WOMPI_SECRETO_EVENTOS }),
  });
  // Al recargar, la app reabre en el inicio del rol: se vuelve al pedido desde «Mis pedidos».
  const reabrirPedido = async () => {
    await page.reload();
    await page.getByRole('button', { name: 'Mis pedidos' }).click();
    await page.getByRole('button', { name: /^Pedido de Rosa/ }).first().click();
  };
  const primero = await iniciar();
  await reabrirPedido();
  await expect(page.getByRole('button', { name: 'Verificar pago' })).toBeVisible({ timeout: 15_000 });
  await capturar('07_pago_verificar');

  // Rechazado: reintentar o cambiar a contra entrega.
  expect((await evento(primero, 'DECLINED')).status()).toBe(200);
  await reabrirPedido();
  await expect(page.getByRole('button', { name: 'Intentar el pago de nuevo' })).toBeVisible({ timeout: 15_000 });
  await capturar('08_pago_rechazado');

  // Aprobado: ya no se ofrece pagar.
  const segundo = await iniciar();
  expect((await evento(segundo, 'APPROVED')).status()).toBe(200);
  await reabrirPedido();
  await expect(page.getByText('Parque principal de Silos', { exact: false }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /Pagar en línea|Intentar el pago/ })).toHaveCount(0);
  await capturar('09_pago_aprobado');

  fs.writeFileSync(path.join(SALIDA, 'accesibilidad.json'), `${JSON.stringify(informe, null, 2)}\n`);
  const problemas = Object.entries(informe).flatMap(([p, l]) => l.map((c) => `${p}: ${c.nombre || '(sin nombre)'} ${c.ancho}×${c.alto}`));
  test.info().annotations.push({ type: 'accesibilidad', description: problemas.length ? problemas.join(' | ') : 'sin problemas' });
  console.log(`[diseno] accesibilidad: ${problemas.length} problema(s)`);
  if (EXIGIR_ACCESIBILIDAD) expect(problemas).toEqual([]);
});

/**
 * Texto recortado o solapado: elementos con desborde oculto cuyo contenido no cabe (puntos suspensivos, alto fijo) y
 * desplazamiento horizontal de la página. Las franjas con desplazamiento propio (los filtros) no cuentan: se recorren.
 */
async function revisarDesbordes(page) {
  return page.evaluate(() => {
    // La medida se toma sin desplazamiento lateral, para no confundir un corrimiento de toda la página con un recorte.
    const desplazada = document.documentElement.scrollWidth > window.innerWidth + 1;
    window.scrollTo(0, window.scrollY);
    const hallados = [];
    for (const e of document.querySelectorAll('body *')) {
      if (e.offsetParent === null || !e.textContent.trim()) continue;
      const s = getComputedStyle(e);
      const ocultaX = ['hidden', 'clip'].includes(s.overflowX);
      const ocultaY = ['hidden', 'clip'].includes(s.overflowY);
      const cortaX = ocultaX && e.scrollWidth > e.clientWidth + 1;
      const cortaY = ocultaY && e.scrollHeight > e.clientHeight + 1;
      if (cortaX || cortaY || s.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) {
        hallados.push({ texto: e.textContent.trim().slice(0, 60), eje: cortaX ? 'horizontal' : 'vertical' });
      }
    }
    // Lo que se sale por los lados de la pantalla: solo el elemento más interno, para nombrar al culpable.
    const fuera = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1); };
    // Las franjas que se recorren a lo ancho (los filtros) pueden tener elementos fuera: se ven al desplazarlas.
    const enFranjaDesplazable = (e) => {
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
        if (['auto', 'scroll'].includes(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true;
      }
      return false;
    };
    for (const e of document.querySelectorAll('body *')) {
      if (e.offsetParent === null || !fuera(e) || [...e.children].some(fuera) || enFranjaDesplazable(e)) continue;
      const r = e.getBoundingClientRect();
      hallados.push({ texto: `${(e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 50)} (fuera: ${Math.round(r.left)}–${Math.round(r.right)} de ${window.innerWidth})`, eje: 'horizontal' });
    }
    if (desplazada) hallados.push({ texto: '(la página se desplaza a lo ancho)', eje: 'horizontal' });
    return hallados;
  });
}

/**
 * Texto al 200 % (WCAG 1.4.4): el mismo teléfono (Pixel 7, 412 × 915) con la vista ampliada al doble, que es lo que hace
 * el navegador con el zoom del 200 %: la mitad de píxeles CSS de ancho y cada píxel CSS dibujado con el doble de pixeles.
 * El recorrido completo de compra debe seguir funcionando, sin texto recortado y con la revisión de accesibilidad en 0.
 */
test.describe('Diseño: texto al 200 %', () => {
  test.use({ viewport: { width: 206, height: 458 }, deviceScaleFactor: 2 });

  test('Diseño: el recorrido de compra funciona con el texto al 200 %, sin recortes', { tag: '@diseno' }, async ({ page, api }) => {
    test.setTimeout(120_000);
    const salida = path.join(SALIDA, 'escalado');
    fs.mkdirSync(salida, { recursive: true });
    const informe = {};
    const capturar = async (nombre) => {
      await page.waitForTimeout(800); // imágenes y transiciones
      const ruta = path.join(salida, `${nombre}.png`);
      await page.screenshot({ path: ruta, fullPage: true });
      await test.info().attach(nombre, { path: ruta, contentType: 'image/png' });
      informe[nombre] = { accesibilidad: await revisarAccesibilidad(page), desbordes: await revisarDesbordes(page) };
    };

    const marta = await crearCuenta(api, { rol: 'PRODUCTOR', nombres: 'Marta', municipio: 'Chinácota' });
    const maria = await crearCuenta(api, { nombres: 'María', municipio: 'Chinácota' });
    await publicar(api, marta.token, { nombre: 'Cebolla junca recién cortada de la vereda', categoria: 'HORTALIZAS', unidad: 'canastilla', precio: 48000, stock: 12, municipio: 'Chinácota', descripcion: 'Recién cortada, en canastilla, de la vereda Lobatica.' }, 'cebolla');

    await entrar(page, maria.correo);
    await expect(page.getByRole('button', { name: /^Mi carrito/ })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Filtros', exact: true }).click();
    await page.getByRole('button', { name: 'Elegir municipio' }).click();
    await page.getByLabel('Buscar municipio').fill('chinácota');
    await page.getByRole('radio', { name: 'Chinácota', exact: true }).click();
    await page.getByRole('button', { name: 'Aplicar filtros' }).click();
    const tarjeta = page.getByRole('button', { name: /^Cebolla junca recién cortada de la vereda, .* Chinácota/ }).first();
    await expect(tarjeta).toBeVisible({ timeout: 15_000 });
    await capturar('10_catalogo_200');

    await tarjeta.click();
    await expect(page.getByRole('heading', { name: 'Cebolla junca recién cortada de la vereda' })).toBeVisible({ timeout: 15_000 });
    await capturar('11_ficha_200');
    await page.getByRole('button', { name: /Agregar al carrito/ }).click();
    await expect(page.getByTestId('aviso-agregado')).toBeVisible();

    await page.getByRole('button', { name: /Ver carrito/ }).click();
    await expect(page.getByTestId('total-carrito')).toContainText('48.000');
    await page.getByLabel('Punto de entrega').fill('Parque principal de Chinácota');
    await page.getByRole('radio', { name: 'Mañana' }).click();
    await page.getByRole('radio', { name: /^En línea/ }).click();
    await capturar('12_carrito_200');
    await page.getByRole('button', { name: 'Confirmar pedido' }).click();

    await expect(page.getByRole('button', { name: 'Pagar en línea' })).toBeVisible({ timeout: 15_000 });
    await capturar('13_pago_pendiente_200');

    fs.writeFileSync(path.join(salida, 'accesibilidad.json'), `${JSON.stringify(informe, null, 2)}\n`);
    const problemas = Object.entries(informe).flatMap(([p, r]) => [
      ...r.accesibilidad.map((c) => `${p}: ${c.nombre || '(sin nombre)'} ${c.ancho}×${c.alto}`),
      ...r.desbordes.map((d) => `${p}: recorte ${d.eje} «${d.texto}»`),
    ]);
    test.info().annotations.push({ type: 'escalado', description: problemas.length ? problemas.join(' | ') : 'sin problemas' });
    console.log(`[diseno] texto al 200 %: ${problemas.length} problema(s)`);
    expect(problemas).toEqual([]);
  });
});
