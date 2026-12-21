import { Platform } from 'react-native';
import Constants from 'expo-constants';
import 'expo-secure-store'; // inicializa el almacén simulado (global.__almacenSeguro)
import * as Notifications from 'expo-notifications';
import * as SQLite from 'expo-sqlite';
import { MODOS, esExpoGo, forzarModoParaPruebas, modoApp } from '../src/entorno/modo';
import { baseLocal, enTransaccion, guardarMeta, leerMeta } from '../src/local/baseLocal';
import { avisoLocal, establecerUsuarioPush, registrarPush, reiniciarPushParaPruebas } from '../src/notificaciones/push';
import { rutaDeEnlace } from '../src/navegacion/enlacesEntrantes';
import { idTransaccionDeUrlInicial } from '../src/pagos/resultadoPago';

/**
 * AT-15-002 · Demostración con Expo Go. Expo Go no incluye SQLCipher, ni push remoto (FCM), ni el esquema agrotech://.
 * Lo que se adapta se decide solo con el modo detectado (isRunningInExpoGo() del paquete expo; en las pruebas,
 * global.__expoGo, ver jest.setup.js); el APK conserva
 * todas las protecciones (las pruebas de privacidadTelefono.test.js siguen cubriendo la compilación nativa).
 */
const CLAVE_BASE = 'agrotech.clave_base';
const RETORNO_EXPO = 'exp://192.168.1.20:8081/--/consumidor/pago';

beforeEach(() => {
  global.__almacenSeguro?.clear();
  reiniciarPushParaPruebas();
  jest.replaceProperty(Platform, 'OS', 'android');
  Notifications.scheduleNotificationAsync.mockClear();
  Notifications.getDevicePushTokenAsync.mockClear();
});

describe('modo de la app', () => {
  test('se detecta con isRunningInExpoGo() (módulo nativo de Expo Go), no con variables ni con executionEnvironment', () => {
    expect(modoApp()).toBe(MODOS.DESARROLLO); // Jest: __DEV__ y sin Expo Go
    const original = Constants.executionEnvironment;
    Object.defineProperty(Constants, 'executionEnvironment', { value: 'storeClient', configurable: true, writable: true });
    try {
      expect(esExpoGo()).toBe(false); // también lo usa un cliente de desarrollo: no basta
    } finally {
      Object.defineProperty(Constants, 'executionEnvironment', { value: original, configurable: true, writable: true });
    }
    global.__expoGo = true; // módulo nativo de Expo Go presente
    expect(modoApp()).toBe(MODOS.EXPO_GO);
    expect(esExpoGo()).toBe(true);
  });
});

describe('base local en Expo Go', () => {
  test('se abre en memoria: sin archivo, sin clave en el almacén seguro y sin SQLCipher, y las transacciones funcionan', async () => {
    forzarModoParaPruebas(MODOS.EXPO_GO);
    global.__sqlcipher.disponible = false; // Expo Go no trae SQLCipher: no debe fallar
    await baseLocal();
    expect(SQLite.openDatabaseAsync).toHaveBeenLastCalledWith(':memory:');
    expect(global.__almacenSeguro.has(CLAVE_BASE)).toBe(false);
    expect(global.__sqlcipher.claves).toEqual([]);
    await enTransaccion(async (tx) => {
      await tx.runAsync("INSERT INTO carrito_local (id_producto, cantidad, agregado_en) VALUES ('p-1', 2, 'f')");
    });
    await guardarMeta('pago_en_curso', 'ped-1');
    expect(await leerMeta('pago_en_curso')).toBe('ped-1');
  });

  test('fuera de Expo Go, sin SQLCipher, sigue el fallo cerrado aunque exista la antigua variable de desarrollo', async () => {
    process.env.EXPO_PUBLIC_BASE_SIN_CIFRAR_DEV = '1'; // atajo retirado en AT-15-002: ya no tiene efecto
    try {
      global.__sqlcipher.disponible = false;
      await expect(baseLocal()).rejects.toMatchObject({ codigo: 'BASE_SIN_CIFRADO' });
      expect(SQLite.openDatabaseAsync).not.toHaveBeenLastCalledWith(':memory:');
    } finally {
      delete process.env.EXPO_PUBLIC_BASE_SIN_CIFRAR_DEV;
    }
  });
});

describe('notificaciones en Expo Go', () => {
  test('no pide el token de push remoto (no existe en Expo Go) y no registra el teléfono', async () => {
    forzarModoParaPruebas(MODOS.EXPO_GO);
    expect(await registrarPush()).toBeNull();
    expect(Notifications.getDevicePushTokenAsync).not.toHaveBeenCalled();
  });

  test('un aviso del canal de tiempo real se muestra como notificación local, sin datos personales y para la cuenta abierta', async () => {
    forzarModoParaPruebas(MODOS.EXPO_GO);
    establecerUsuarioPush('u-andres');
    const ok = await avisoLocal({ tipo: 'MENSAJE', titulo: 'Rosa Pérez', cuerpo: 'Le llevo la papa a las 9', datos: { idPedido: 'ped-1a2b3c4d' } });
    expect(ok).toBe(true);
    const { content } = Notifications.scheduleNotificationAsync.mock.calls[0][0];
    expect(content).toEqual({
      title: 'Mensaje nuevo', body: 'Tiene un mensaje nuevo en un pedido.',
      data: { idDestinatario: 'u-andres', idPedido: 'ped-1a2b3c4d', abrir: 'CHAT' },
    });
    expect(JSON.stringify(content)).not.toMatch(/Rosa|papa/);
  });

  test('sin sesión, con un id no válido o fuera de Expo Go no se muestra o no lleva a otra ruta', async () => {
    forzarModoParaPruebas(MODOS.EXPO_GO);
    expect(await avisoLocal({ tipo: 'PEDIDO_NUEVO', datos: { idPedido: 'p-1' } })).toBe(false); // sin sesión
    establecerUsuarioPush('u-rosa');
    await avisoLocal({ tipo: 'PEDIDO_NUEVO', datos: { idPedido: '../admin' } });
    expect(Notifications.scheduleNotificationAsync.mock.calls[0][0].content.data).toEqual({ idDestinatario: 'u-rosa' });
    forzarModoParaPruebas(MODOS.PRODUCCION);
    expect(await avisoLocal({ tipo: 'PEDIDO_NUEVO', datos: { idPedido: 'p-1' } })).toBe(false); // en el APK llega por FCM
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });
});

describe('enlaces de Expo Go (retorno del pago simulado)', () => {
  test('en Expo Go, exp://<IP>:8081/--/consumidor/pago?id=… lleva a la ruta de retorno con las mismas reglas', () => {
    forzarModoParaPruebas(MODOS.EXPO_GO);
    expect(rutaDeEnlace(`${RETORNO_EXPO}?id=sim-0a1b2c`)).toBe('/consumidor/pago?id=sim-0a1b2c');
    expect(rutaDeEnlace('/--/consumidor/pago?id=sim-0a1b2c')).toBe('/consumidor/pago?id=sim-0a1b2c');
    expect(rutaDeEnlace('exp://192.168.1.20:8081/--/consumidor/producto/p-1')).toBe('/consumidor/producto/p-1');
    expect(rutaDeEnlace('exp://192.168.1.20:8081')).toBe('/');
    // Rutas no permitidas siguen yendo al inicio.
    expect(rutaDeEnlace('exp://192.168.1.20:8081/--/administrador/usuarios')).toBe('/');
    expect(rutaDeEnlace('exp://192.168.1.20:8081/--/consumidor/../administrador')).toBe('/');
    expect(idTransaccionDeUrlInicial(`${RETORNO_EXPO}?id=sim-0a1b2c`)).toBe('sim-0a1b2c');
  });

  test('en el APK un enlace exp:// no abre nada', () => {
    forzarModoParaPruebas(MODOS.PRODUCCION);
    expect(rutaDeEnlace(`${RETORNO_EXPO}?id=sim-0a1b2c`)).toBe('/');
  });
});
