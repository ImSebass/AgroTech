/**
 * npm run preparar — deja listo el entorno local de las pruebas de sistema:
 * 1) crea la base E2E si no existe y aplica las migraciones; 2) crea el administrador de pruebas (Fase 2);
 * 3) compila la app web apuntando a la API de pruebas.
 *
 * SEG-20 y SEG-21: sin `node -e` ni interpolación de la URL en el comando (api/scripts/crear-base.js valida
 * y parametriza), argumentos como lista (sin shell) y entorno limpio: los procesos hijos solo reciben lo que
 * necesitan, no las variables del terminal (que podrían apuntar a otra base de datos).
 */
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { API, BASE_DATOS, ADMIN } = require('../entorno');

const api = path.resolve(__dirname, '../../api');
const app = path.resolve(__dirname, '../../app');
const SECRETO_E2E = 'e2e-secreto-de-pruebas-de-sistema-0123456789';

// Variables del sistema que los procesos hijos necesitan para funcionar (Windows y Unix).
const DEL_SISTEMA = ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'SYSTEMROOT', 'ComSpec', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR',
  'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'ProgramData', 'ProgramFiles', 'LANG', 'CI',
  'EXPO_NO_TELEMETRY'];

function entornoLimpio(extra) {
  const env = {};
  for (const k of DEL_SISTEMA) if (process.env[k] !== undefined) env[k] = process.env[k];
  return { ...env, AGROTECH_REVISION_LOCAL: '1', EXPO_NO_DOTENV: '1', ...extra };
}

const node = (args, cwd, extra) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit', env: entornoLimpio(extra) });

node(['scripts/crear-base.js'], api, { DATABASE_URL: BASE_DATOS });
node(['src/db/migrate.js'], api, { DATABASE_URL: BASE_DATOS, JWT_SECRETO: SECRETO_E2E });
if (process.env.E2E_IA_SIMULADA === '1') {
  node(['src/db/migrate.js'], api, {
    DATABASE_URL: BASE_DATOS, JWT_SECRETO: SECRETO_E2E, MIGRATIONS_DIR: path.resolve(api, '../db/asistencia'),
  });
}
// Fase 2 · CP-30: cuenta de administrador del panel (si ya existe, el script lo informa y se sigue).
try {
  node(['scripts/crear-admin.js', '--correo', ADMIN.correo, '--telefono', ADMIN.telefono, '--nombres', 'Admin',
    '--apellidos', 'E2E', '--municipio', 'Pamplona'], api, {
    DATABASE_URL: BASE_DATOS, JWT_SECRETO: SECRETO_E2E, ADMIN_CONTRASENA: ADMIN.contrasena, BCRYPT_COSTO: '10',
  });
} catch { console.log('[preparar] el administrador de pruebas ya existía'); }
// La CLI de Expo se ejecuta con Node directamente (sin npx ni shell).
const expoCli = require.resolve('expo/bin/cli', { paths: [app] });
node([expoCli, 'export', '--platform', 'web', '--output-dir', 'dist'], app, { EXPO_PUBLIC_API_URL: API, EXPO_OFFLINE: '1' });
console.log('\n[preparar] Listo: base de datos migrada y app web compilada contra', API);
