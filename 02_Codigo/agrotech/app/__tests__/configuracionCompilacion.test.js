/**
 * AT-05-002 (objetivo 8 y SEG-05): la configuración de compilación es coherente y no lleva secretos.
 */
const eas = require('../eas.json');
const { expo } = require('../app.json');

const perfiles = eas.build;

test('perfiles desarrollo (cliente de desarrollo), piloto (APK interno) y produccion', () => {
  expect(perfiles.desarrollo).toMatchObject({ developmentClient: true, distribution: 'internal', android: { buildType: 'apk' } });
  expect(perfiles.piloto).toMatchObject({ distribution: 'internal', android: { buildType: 'apk' } });
  expect(perfiles.produccion).toMatchObject({ autoIncrement: true, android: { buildType: 'app-bundle' } });
});

test('piloto y produccion usan la API por https (Android bloquea el tráfico en claro en las compilaciones de release)', () => {
  for (const nombre of ['piloto', 'produccion']) {
    expect(perfiles[nombre].env.EXPO_PUBLIC_API_URL).toMatch(/^https:\/\/[a-z0-9.-]+$/);
  }
});

test('las variables EXPO_PUBLIC_* de los perfiles no llevan llaves ni secretos (quedan dentro del APK)', () => {
  const texto = JSON.stringify(eas);
  expect(texto).not.toMatch(/prv_|_integrity_|_events_|secret|password|contrasena|BEGIN PRIVATE KEY/i);
  for (const perfil of Object.values(perfiles)) {
    for (const clave of Object.keys(perfil.env || {})) expect(clave).toMatch(/^EXPO_PUBLIC_(API_URL)$/);
  }
});

test('SEG-05: la base local se compila con SQLCipher y el esquema de enlaces es agrotech', () => {
  const sqlite = expo.plugins.find((p) => (Array.isArray(p) ? p[0] : p) === 'expo-sqlite');
  expect(sqlite).toEqual(['expo-sqlite', { useSQLCipher: true }]);
  expect(expo.scheme).toBe('agrotech');
  // D-4 (director, AT-11-001): identificador definitivo antes del primer APK y de registrar la app en Firebase.
  expect(expo.android.package).toBe('com.imsebass.agrotech');
  expect(expo.ios.bundleIdentifier).toBe('com.imsebass.agrotech');
  expect(expo.name).toBe('AgroTech');
});
