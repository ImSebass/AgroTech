// AT-08-001 · Recorrido de TODAS las pantallas de los tres roles, a 412 px y con el texto al 200 %.
// Cada pantalla se captura (resultados/pantallas/<vista>/<rol>_<nn>_<pantalla>.png) y se revisa: nombres accesibles,
// áreas táctiles de 48 dp y desbordes deben quedar en 0. Se navega por la interfaz, como una persona: una recarga a una
// ruta interna devuelve al inicio del rol, así que no se usan enlaces directos.
// La ruta consumidor/pago no tiene pantalla propia (redirige al pedido al volver de la pasarela) y no se captura.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('./ayudas');
const { revisarAccesibilidad, revisarDesbordes } = require('./revision-pantallas');
const { auth, json, uuid, crearCuenta, publicar, pedir, entregar, entrarAdmin, CONTRASENA, ADMIN } = require('../soporte/api');

const SALIDA = path.resolve(__dirname, '../resultados/pantallas');
const MUNICIPIO = 'Cácota';
const VISTAS = [
  { clave: 'normal', uso: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 } },
  // Texto al 200 % (WCAG 1.4.4): el mismo teléfono con la mitad de píxeles CSS de ancho, como hace el zoom del navegador.
  { clave: '200', uso: { viewport: { width: 206, height: 458 }, deviceScaleFactor: 2 } },
];

/** Datos propios de cada recorrido: productora, comprador, dos publicaciones, un pedido entregado y calificado,
 *  uno pendiente con chat, y un reporte del comprador. */
async function prepararDatos(api) {
  const rosa = await crearCuenta(api, { rol: 'PRODUCTOR', nombres: 'Rosa', municipio: MUNICIPIO });
  const andres = await crearCuenta(api, { nombres: 'Andrés', municipio: MUNICIPIO });
  const papa = await publicar(api, rosa.token, { nombre: 'Papa pastusa de páramo', categoria: 'TUBERCULOS', unidad: 'bulto', precio: 85000, stock: 20, municipio: MUNICIPIO, descripcion: 'Lavada y seleccionada.' }, 'papa');
  const cebolla = await publicar(api, rosa.token, { nombre: 'Cebolla junca', categoria: 'HORTALIZAS', unidad: 'arroba', precio: 32000, stock: 40, municipio: MUNICIPIO }, 'cebolla');

  const r1 = await pedir(api, andres.token, [{ idProducto: papa.id, cantidad: 1 }]);
  expect(r1.status(), await r1.text()).toBe(201);
  const entregado = await entregar(api, rosa.token, (await json(r1)).pedidos[0]);
  const cal = await api.post(`pedidos/${entregado.id}/calificacion`, { headers: auth(andres.token), data: { puntuacion: 5, comentario: 'Llegó limpia y a tiempo.' } });
  expect(cal.status(), await cal.text()).toBe(201);

  const r2 = await pedir(api, andres.token, [{ idProducto: cebolla.id, cantidad: 2 }]);
  expect(r2.status(), await r2.text()).toBe(201);
  const pendiente = (await json(r2)).pedidos[0];
  const m = await api.post(`pedidos/${pendiente.id}/mensajes`, { headers: auth(andres.token), data: { id: uuid(), contenido: '¿Puede entregar el sábado en la plaza?' } });
  expect(m.status(), await m.text()).toBe(201);

  const rep = await api.post('reportes', { headers: auth(andres.token), data: { tipoContenido: 'PRODUCTO', idContenido: cebolla.id, motivo: 'PRECIO_ABUSIVO', descripcion: 'Precio muy alto para la temporada.' } });
  expect(rep.status(), await rep.text()).toBe(201);
  return { rosa, andres, papa, cebolla };
}

/** Capturas y revisión de cada pantalla de un recorrido. */
function crearRegistro(page, vista, rol) {
  const carpeta = path.join(SALIDA, vista);
  fs.mkdirSync(carpeta, { recursive: true });
  const informe = {};
  let n = 0;
  const capturar = async (pantalla) => {
    n += 1;
    await page.waitForTimeout(700); // imágenes y transiciones
    const nombre = `${rol}_${String(n).padStart(2, '0')}_${pantalla}`;
    const ruta = path.join(carpeta, `${nombre}.png`);
    await page.screenshot({ path: ruta, fullPage: true });
    await test.info().attach(nombre, { path: ruta, contentType: 'image/png' });
    informe[nombre] = { accesibilidad: await revisarAccesibilidad(page), desbordes: await revisarDesbordes(page) };
  };
  const cerrar = () => {
    fs.writeFileSync(path.join(carpeta, `${rol}_revision.json`), `${JSON.stringify(informe, null, 2)}\n`);
    const problemas = Object.entries(informe).flatMap(([p, r]) => [
      ...r.accesibilidad.map((c) => `${p}: ${c.sinNombre ? 'sin nombre' : 'menor de 48'} «${c.nombre}» ${c.ancho}×${c.alto}`),
      ...r.desbordes.map((d) => `${p}: recorte ${d.eje} «${d.texto}»`),
    ]);
    test.info().annotations.push({ type: `pantallas ${rol} ${vista}`, description: `${Object.keys(informe).length} pantallas; ${problemas.length} problema(s)` });
    console.log(`[roles] ${rol} ${vista}: ${Object.keys(informe).length} pantallas, ${problemas.length} problema(s)`);
    return problemas;
  };
  return { capturar, cerrar };
}

const volver = async (page) => { await page.goBack(); await page.waitForTimeout(400); };

async function iniciarSesion(page, identificador, contrasena = CONTRASENA) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByLabel('Correo o celular').fill(identificador);
  await page.getByRole('textbox', { name: 'Contraseña', exact: true }).fill(contrasena);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

for (const vista of VISTAS) {
  test.describe(`Pantallas de los tres roles · ${vista.clave === 'normal' ? '412 px' : 'texto al 200 %'}`, () => {
    test.use(vista.uso);

    test(`Consumidor y acceso · ${vista.clave}`, { tag: '@pantallas' }, async ({ page, api }) => {
      test.setTimeout(240_000);
      const d = await prepararDatos(api);
      const { capturar, cerrar } = crearRegistro(page, vista.clave, 'consumidor');

      // Acceso: bienvenida, registro (dos pasos), iniciar sesión y recuperar contraseña.
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Crear cuenta' })).toBeVisible({ timeout: 15_000 });
      await capturar('bienvenida');
      await page.getByRole('button', { name: 'Crear cuenta' }).click();
      await expect(page.getByRole('button', { name: /^Compro productos/ })).toBeVisible();
      await capturar('registro_tipo');
      await page.getByRole('button', { name: /^Compro productos/ }).click();
      await expect(page.getByRole('button', { name: 'Cambiar tipo de cuenta' })).toBeVisible();
      await capturar('registro_datos');
      await page.goto('/');
      await page.getByRole('button', { name: 'Iniciar sesión' }).click();
      await expect(page.getByLabel('Correo o celular')).toBeVisible();
      await capturar('iniciar_sesion');
      await page.getByRole('button', { name: '¿Olvidó su contraseña?' }).click();
      await page.waitForTimeout(500);
      await capturar('recuperar');

      // Catálogo y ficha.
      await iniciarSesion(page, d.andres.correo);
      await expect(page.getByRole('button', { name: /^Mi carrito/ })).toBeVisible({ timeout: 15_000 });
      await page.getByRole('button', { name: 'Filtros', exact: true }).click();
      await page.getByRole('button', { name: 'Elegir municipio' }).click();
      await page.getByLabel('Buscar municipio').fill(MUNICIPIO.toLowerCase());
      await page.getByRole('radio', { name: MUNICIPIO, exact: true }).click();
      await page.getByRole('button', { name: 'Aplicar filtros' }).click();
      const tarjeta = page.getByRole('button', { name: /^Papa pastusa de páramo, / }).first();
      await expect(tarjeta).toBeVisible({ timeout: 15_000 });
      await capturar('catalogo');
      await tarjeta.click();
      await expect(page.getByRole('heading', { name: 'Papa pastusa de páramo' })).toBeVisible({ timeout: 15_000 });
      await capturar('producto');
      await page.getByRole('button', { name: /^Ver opiniones/ }).click();
      await expect(page.getByText('Llegó limpia y a tiempo.', { exact: false })).toBeVisible({ timeout: 15_000 });
      await capturar('opiniones_productor');
      await volver(page);
      await page.getByRole('button', { name: 'Reportar esta publicación' }).click();
      await expect(page.getByRole('heading', { name: /^Reportar la publicación/ })).toBeVisible();
      await capturar('reportar');
      await page.getByRole('button', { name: 'Cancelar' }).click();
      await page.getByRole('button', { name: /Agregar al carrito/ }).click();
      await page.getByRole('button', { name: /Ver carrito/ }).click();
      await expect(page.getByTestId('total-carrito')).toBeVisible();
      await capturar('carrito');
      await volver(page);
      await volver(page);

      // Pedidos, pedido y chat.
      await page.getByRole('button', { name: 'Mis pedidos' }).click();
      await expect(page.getByRole('button', { name: /^Pedido de Rosa/ }).first()).toBeVisible({ timeout: 15_000 });
      await capturar('pedidos');
      // Las tarjetas muestran el nombre corto de la otra parte (RNF-05): «Rosa P.».
      await page.getByRole('button', { name: /^Pedido de Rosa P\., Pendiente/ }).first().click();
      await expect(page.getByRole('button', { name: /^Chat con Rosa/ })).toBeVisible({ timeout: 15_000 });
      await capturar('pedido');
      await page.getByRole('button', { name: /^Chat con Rosa/ }).click();
      await expect(page.getByLabel('Escriba un mensaje')).toBeVisible();
      await capturar('chat');
      await volver(page);
      await volver(page);
      await volver(page);

      // Mensajes y cuenta.
      await page.getByRole('button', { name: 'Mensajes' }).click();
      await expect(page.getByRole('button', { name: /^Chat con Rosa/ })).toBeVisible({ timeout: 15_000 });
      await capturar('mensajes');
      await volver(page);
      await page.getByRole('button', { name: 'Mi cuenta' }).click();
      await expect(page.getByRole('button', { name: /^Mi perfil/ })).toBeVisible();
      await capturar('cuenta');
      for (const [boton, nombre, señal] of [
        [/^Mi perfil/, 'perfil', () => page.getByLabel('Nombres')],
        [/^Avisos/, 'avisos', () => page.getByRole('button').first()],
        [/^Privacidad y datos/, 'privacidad', () => page.getByTestId('mis-datos')],
        [/^Mis reportes/, 'mis_reportes', () => page.getByText(/Precio abusivo/)],
      ]) {
        await page.getByRole('button', { name: boton }).click();
        await expect(señal()).toBeVisible({ timeout: 15_000 });
        await capturar(nombre);
        await volver(page);
      }

      expect(cerrar()).toEqual([]);
    });

    test(`Productor · ${vista.clave}`, { tag: '@pantallas' }, async ({ page, api }) => {
      test.setTimeout(240_000);
      const d = await prepararDatos(api);
      const { capturar, cerrar } = crearRegistro(page, vista.clave, 'productor');

      await iniciarSesion(page, d.rosa.correo);
      await expect(page.getByRole('button', { name: /^Mis productos/ })).toBeVisible({ timeout: 15_000 });
      await capturar('inicio');

      await page.getByRole('button', { name: /^Mis productos/ }).click();
      await expect(page.getByTestId('resumen-inventario')).toBeVisible({ timeout: 15_000 });
      await capturar('productos');
      await page.getByRole('button', { name: /^Papa pastusa de páramo/ }).first().click();
      await expect(page.getByRole('button', { name: 'Pausar publicación' })).toBeVisible({ timeout: 15_000 });
      await capturar('editar_producto');
      await volver(page);
      await page.getByRole('button', { name: 'Publicar producto' }).first().click();
      await expect(page.getByRole('button', { name: 'Subir foto propia' })).toBeVisible();
      await capturar('publicar');
      await volver(page);
      await volver(page);

      await page.getByRole('button', { name: /^Mis pedidos/ }).click();
      await expect(page.getByRole('button', { name: /^Pedido de Andrés/ }).first()).toBeVisible({ timeout: 15_000 });
      await capturar('pedidos');
      await page.getByRole('button', { name: /^Pedido de Andrés P\., Pendiente/ }).first().click();
      await expect(page.getByRole('button', { name: 'Aceptar pedido' })).toBeVisible({ timeout: 15_000 });
      await capturar('pedido');
      await page.getByRole('button', { name: /^Chat con Andrés/ }).click();
      await expect(page.getByLabel('Escriba un mensaje')).toBeVisible();
      await capturar('chat');
      await volver(page);
      await page.getByRole('button', { name: 'Reportar un problema con este pedido' }).click();
      await expect(page.getByRole('heading', { name: /^Reportar el pedido/ })).toBeVisible();
      await capturar('reportar');
      await page.getByRole('button', { name: 'Cancelar' }).click();
      await volver(page);
      await volver(page);

      await page.getByRole('button', { name: /^Mis ventas/ }).click();
      await expect(page.getByTestId('kpi-ingresos')).toBeVisible({ timeout: 15_000 });
      await capturar('ventas');
      await volver(page);
      await page.getByRole('button', { name: /^Mensajes/ }).click();
      await expect(page.getByRole('button', { name: /^Chat con Andrés/ })).toBeVisible({ timeout: 15_000 });
      await capturar('mensajes');
      await volver(page);
      await page.getByRole('button', { name: /^Avisos/ }).click();
      await page.waitForTimeout(800);
      await capturar('avisos');
      await volver(page);
      await page.getByRole('button', { name: /^Mi cuenta/ }).click();
      await expect(page.getByRole('button', { name: /^Mi perfil/ })).toBeVisible();
      await capturar('cuenta');
      for (const [boton, nombre, señal] of [
        [/^Mi perfil/, 'perfil', () => page.getByLabel('Nombres')],
        [/^Privacidad y datos/, 'privacidad', () => page.getByTestId('mis-datos')],
        [/^Mis reportes/, 'mis_reportes', () => page.getByText(/No ha hecho reportes|Pendiente|Atendido/).first()],
      ]) {
        await page.getByRole('button', { name: boton }).click();
        await expect(señal()).toBeVisible({ timeout: 15_000 });
        await capturar(nombre);
        await volver(page);
      }

      expect(cerrar()).toEqual([]);
    });

    test(`Administrador · ${vista.clave}`, { tag: '@pantallas' }, async ({ page, api }) => {
      test.setTimeout(240_000);
      const d = await prepararDatos(api);
      await entrarAdmin(api); // falla con un mensaje claro si falta el administrador de pruebas
      const { capturar, cerrar } = crearRegistro(page, vista.clave, 'administrador');

      await iniciarSesion(page, ADMIN.correo, ADMIN.contrasena);
      await expect(page.getByTestId('resumen-admin')).toBeVisible({ timeout: 15_000 });
      await capturar('panel');

      await page.getByRole('button', { name: /^Reportes/ }).click();
      await expect(page.getByRole('button', { name: /^Reporte de / }).first()).toBeVisible({ timeout: 15_000 });
      await capturar('reportes');
      await page.getByRole('button', { name: /^Reporte de Publicación: Precio abusivo/ }).first().click();
      await expect(page.getByRole('button', { name: 'Registrar decisión' })).toBeVisible({ timeout: 15_000 });
      await capturar('revisar_reporte');
      await volver(page);
      await volver(page);

      await page.getByRole('button', { name: /^Usuarios/ }).click();
      await page.getByLabel('Buscar usuarios').fill(d.rosa.correo);
      await page.getByRole('button', { name: 'Buscar', exact: true }).click();
      // La base de E2E acumula cuentas «Rosa Prueba» de otras ejecuciones: se elige la de este recorrido por su correo.
      const fichaRosa = page.getByRole('button', { name: /^Rosa Prueba, productor/ }).filter({ hasText: d.rosa.correo });
      await expect(fichaRosa).toBeVisible({ timeout: 15_000 });
      await capturar('usuarios');
      await fichaRosa.click();
      await expect(page.getByTestId('estado-cuenta')).toBeVisible({ timeout: 15_000 });
      await capturar('usuario');
      await volver(page);
      await volver(page);

      await page.getByRole('button', { name: /^Supresión de datos/ }).click();
      await page.waitForTimeout(800);
      await capturar('supresiones');
      await volver(page);
      await page.getByRole('button', { name: /^Bitácora/ }).click();
      await page.waitForTimeout(800);
      await capturar('bitacora');
      await volver(page);

      expect(cerrar()).toEqual([]);
    });
  });
}
