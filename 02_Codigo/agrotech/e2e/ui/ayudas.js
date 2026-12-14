/**
 * Ayudas de las pruebas de interfaz (proyecto "ui"): la app web de Expo en un navegador con tamaño de teléfono.
 * Los datos de partida (cuentas, productos, pedidos) se crean por la API; lo que se evalúa se hace en la pantalla.
 */
const base = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { API, CAPTURAS } = require('../entorno');
const { CONTRASENA } = require('../soporte/api');

const test = base.test.extend({
  /** Cliente HTTP de la API (la baseURL del proyecto "ui" es la app web). */
  api: async ({ playwright }, use) => {
    const ctx = await playwright.request.newContext({ baseURL: `${API}/api/v1/` });
    await use(ctx);
    await ctx.dispose();
  },
  /** Segundo teléfono (otro usuario) con el mismo tamaño de pantalla, idioma y zona horaria. */
  otraPagina: async ({
    browser, baseURL, viewport, locale, timezoneId, deviceScaleFactor, userAgent,
  }, use) => {
    const ctx = await browser.newContext({ baseURL, viewport, locale, timezoneId, deviceScaleFactor, userAgent });
    const pagina = await ctx.newPage();
    await use(pagina);
    await ctx.close();
  },
});

/** CU-01 · Iniciar sesión desde la bienvenida. */
async function entrar(page, identificador) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByLabel('Correo o celular').fill(identificador);
  await page.getByRole('textbox', { name: 'Contraseña', exact: true }).fill(CONTRASENA);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

/**
 * CU-01 + CU-17 paso 4: inicia sesión y espera a que la primera sincronización (GET /sync/pull) responda, antes de
 * usar la copia local sin señal. Una espera fija de 2 s fallaba con la máquina cargada (CP-17 inestable, AT-04-003).
 * La descarga se pagina de 500 en 500 productos, del más antiguo al más reciente (sync.service.js, R-09). La base de E2E
 * acumula publicaciones de ejecuciones anteriores, así que lo recién creado llega en la última página: se espera la
 * respuesta con `hayMas: false`, no la primera (causa de CP-17 con «sincronizado nunca», AT-05-002).
 * El margen posterior cubre la escritura de la última página en la base local del teléfono.
 */
async function entrarYSincronizar(page, identificador) {
  let paginas = 0;
  const ultima = page.waitForResponse(async (r) => {
    if (!r.url().includes('/api/v1/sync/pull') || r.status() !== 200) return false;
    paginas += 1;
    const cuerpo = await r.json().catch(() => ({}));
    return !cuerpo.hayMas;
  }, { timeout: 30_000 });
  await entrar(page, identificador);
  await ultima;
  base.test.info().annotations.push({ type: 'sync-pull', description: `${paginas} página(s)` });
  console.log(`[e2e] primera sincronización: ${paginas} página(s) de /sync/pull`); // evidencia de la causa de CP-17
  await page.waitForTimeout(1000);
}

/**
 * Modo avión / vuelve la señal. Chromium emulado no siempre emite el evento "change" de navigator.connection
 * (del que depende NetInfo en la web), así que se emite a mano en ambos sentidos.
 */
async function red(page, enLinea) {
  await page.context().setOffline(!enLinea);
  await page.evaluate(() => navigator.connection && navigator.connection.dispatchEvent(new Event('change')));
}

/** Perfil "3G" de Chrome DevTools (antes "Fast 3G"): 562,5 ms de latencia, 1,44 Mbps de bajada, 675 kbps de subida. */
const RED_3G = { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1000 * 1000 / 8) * 0.9, uploadThroughput: (750 * 1000 / 8) * 0.9 };
async function emular3G(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', RED_3G);
  return cdp;
}

/** Tarjetas de producto visibles: [{ nombre, municipio }] leídas de su etiqueta accesible. */
async function tarjetasVisibles(page) {
  return page.$$eval('[role="button"][aria-label*=" disponibles, "]', (els) => els
    .filter((e) => e.offsetParent !== null)
    .map((e) => {
      const l = e.getAttribute('aria-label');
      return { nombre: l.split(',')[0], municipio: l.split(' disponibles, ')[1].split(',')[0] };
    }));
}

/**
 * Evidencia de un paso (Fase 2): guarda la captura en resultados/capturas/<CP>_<n>_<paso>.png y la adjunta al informe HTML.
 * El nombre del caso sale de la etiqueta @CP-xx de la prueba.
 */
async function evidencia(page, paso) {
  const info = base.test.info();
  const cp = (info.tags.find((t) => /^@CP-\d{2}$/.test(t)) || '@CP-00').slice(1);
  info.__capturas = (info.__capturas || 0) + 1;
  const nombre = `${cp}_${String(info.__capturas).padStart(2, '0')}_${paso.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '').toLowerCase()}.png`;
  fs.mkdirSync(CAPTURAS, { recursive: true });
  const ruta = path.join(CAPTURAS, nombre);
  await page.waitForTimeout(600); // deja terminar las animaciones (hojas que se cierran) antes de capturar
  await page.screenshot({ path: ruta });
  await info.attach(`${cp} · ${paso}`, { path: ruta, contentType: 'image/png' });
}

module.exports = { test, expect: base.expect, entrar, entrarYSincronizar, red, emular3G, RED_3G, tarjetasVisibles, evidencia };
