// @ts-check
const { defineConfig, devices } = require('@playwright/test');
const { local, API, WEB, BASE_DATOS, WOMPI_ENTORNO_LOCAL, BUZON } = require('./entorno');

/**
 * AGRO-14 · Pruebas de sistema (caja negra) de AgroTech.
 *   npm run preparar   → migra la base E2E y compila la app web contra la API de pruebas (solo en local)
 *   npm test           → ejecuta los proyectos "api" y "ui" y genera:
 *                        informe-html/ (detalle con trazas y capturas), resultados/junit.xml (CI)
 *                        y resultados/informe-cp.md (matriz CP-01…CP-30 → resultado, para el informe de pruebas)
 *                        resultados/capturas/ guarda las evidencias (capturas) de cada caso de interfaz
 */
module.exports = defineConfig({
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'informe-html', open: 'never' }],
    ['junit', { outputFile: 'resultados/junit.xml' }],
    ['./reportero-cp.js', { salida: 'resultados/informe-cp.md' }],
  ],
  outputDir: 'resultados/evidencias',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
  },
  projects: [
    { name: 'api', testDir: './api', use: { baseURL: `${API}/api/v1/` } },
    {
      name: 'ui',
      testDir: './ui',
      use: {
        ...devices['Pixel 7'],
        browserName: 'chromium',
        isMobile: false, // la vista web de Expo no necesita emulación táctil; se conserva el tamaño de teléfono
        hasTouch: false,
        baseURL: WEB,
        screenshot: 'on', // evidencia final de cada prueba de interfaz (además de las capturas por paso)
        ...(process.env.CHROMIUM_EJECUTABLE ? { launchOptions: { executablePath: process.env.CHROMIUM_EJECUTABLE } } : {}),
      },
    },
  ],
  // En local, Playwright levanta la API y la app web; contra un servidor desplegado no levanta nada.
  webServer: local ? [
    {
      command: 'node src/server.js',
      cwd: '../api',
      url: `${API}/api/v1/salud`,
      // Nunca se reutiliza un servidor ya encendido: podría ser la API de desarrollo sobre otra base de datos.
      // Si el puerto está ocupado, Playwright se detiene en vez de escribir datos de prueba donde no debe.
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'development',
        AGROTECH_REVISION_LOCAL: '1',
        AGROTECH_AI_ENABLED: process.env.E2E_IA_SIMULADA === '1' ? 'true' : 'false',
        AGROTECH_AI_MODE: 'simulado',
        FOTOS_DIR: require('node:path').resolve(__dirname, 'resultados/fotos-e2e'),
        HOST: '127.0.0.1', // secreto JWT de pruebas público: solo accesible desde este equipo
        PORT: new URL(API).port,
        DATABASE_URL: BASE_DATOS,
        JWT_SECRETO: 'e2e-secreto-de-pruebas-de-sistema-0123456789',
        CORS_ORIGINS: WEB,
        BCRYPT_COSTO: '10',
        CORREO_DRIVER: 'archivo', // CP-20: el código de recuperación queda en el buzón que leen las pruebas
        CORREO_DIR: BUZON,
        ...WOMPI_ENTORNO_LOCAL,
        ...(process.env.MIGRATIONS_DIR ? { MIGRATIONS_DIR: process.env.MIGRATIONS_DIR } : {}),
      },
    },
    {
      command: 'node soporte/servidor-web.js',
      url: WEB,
      reuseExistingServer: false,
      env: { PUERTO_WEB: new URL(WEB).port },
    },
  ] : undefined,
});
