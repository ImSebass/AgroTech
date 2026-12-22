/*
 * AT-05-002: funciones de los simuladores que jest.setup.js no define. Se añaden aquí, antes de que el archivo de prueba
 * importe la app, para que las vean también los `import * as` de la app.
 */
const Notifications = require('expo-notifications');
Object.assign(Notifications, {
  dismissAllNotificationsAsync: jest.fn(async () => {}),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  unregisterForNotificationsAsync: jest.fn(async () => {}),
  // AT-15-002: notificaciones locales en Expo Go.
  scheduleNotificationAsync: jest.fn(async () => 'aviso-local'),
});

const Crypto = require('expo-crypto');
Object.assign(Crypto, {
  // 32 bytes distintos en cada llamada: suficiente para comprobar que la clave de la base sale de aquí.
  getRandomBytes: jest.fn((n) => {
    global.__bytesAleatorios = (global.__bytesAleatorios || 0) + 1;
    return Uint8Array.from({ length: n }, (_, i) => (i * 31 + global.__bytesAleatorios * 17) % 256);
  }),
});

// Carpeta documentos/cola/: global.__archivosCola son las URI que contiene (O-2).
const { Directory, File } = require('expo-file-system');
Object.defineProperty(Directory.prototype, 'exists', { configurable: true, get() { return true; } });
Directory.prototype.list = function list() {
  return (global.__archivosCola || []).filter((u) => u.startsWith(`${this.uri}/`)).map((u) => new File(u));
};
Directory.prototype.delete = function borrar() {
  global.__archivosBorrados.push(this.uri);
  global.__archivosCola = (global.__archivosCola || []).filter((u) => !u.startsWith(`${this.uri}/`));
};

// AT-07-001: los iconos vectoriales se dibujan con una fuente que en las pruebas no existe. El simulador deja un Text
// vacío con las mismas propiedades (nombre, accesibilidad) para poder comprobarlas.
jest.mock('@react-native-vector-icons/material-design-icons', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const MaterialDesignIcons = ({ name, size, color, ...props }) => React.createElement(Text, { ...props, testID: props.testID || `icono-${name}` }, '');
  return { __esModule: true, MaterialDesignIcons, default: MaterialDesignIcons };
});

// Después de completar los simuladores (con import, Babel lo subiría antes que ellos).
const { reiniciarBaseLocalParaPruebas } = require('../src/local/baseLocal');
const { forzarModoParaPruebas } = require('../src/entorno/modo');

// Cada prueba empieza con base local vacía, red disponible y la secuencia de UUID desde el principio.
beforeEach(() => {
  forzarModoParaPruebas(null); // AT-15-002: cada prueba detecta el modo (desarrollo en Jest) salvo que lo fije
  global.__expoGo = false;
  reiniciarBaseLocalParaPruebas();
  global.__red?.reiniciar(); // el simulador de red se crea al primer uso
  global.__uuids = 0;
  global.__archivosBorrados = [];
  global.__archivosCola = [];
  global.__sqlcipher = { disponible: true, baseSinCifrar: false, claves: [], sentencias: [], borradas: [] };
  global.__ws.reiniciar();
  if (global.__push) global.__push.permiso = 'granted';
});
