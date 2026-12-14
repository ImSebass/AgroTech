import { Platform } from 'react-native';
import { router } from 'expo-router';
import { act, renderRouter, screen, fireEvent, waitFor } from 'expo-router/testing-library';
import 'expo-secure-store'; // inicializa el almacén simulado (global.__almacenSeguro)
import * as Notifications from 'expo-notifications';
import * as SQLite from 'expo-sqlite';
import { establecerToken } from '../src/api/cliente';
import { baseLocal, borrarDatosLocales, enTransaccion, guardarMeta, leerMeta, reiniciarBaseLocalParaPruebas } from '../src/local/baseLocal';
import { encolarPublicacion, operacionesEnCola } from '../src/local/cola';
import { avisoVisible, presentarAviso, desregistrarPush, establecerUsuarioPush, procesarBajaPendiente, registrarPush, reiniciarPushParaPruebas } from '../src/notificaciones/push';
import { apiFalsa, sesionDe, usuarioAndres, usuarioRosa } from './apiFalsa';

/**
 * AT-05-002 · privacidad y aislamiento en el teléfono:
 * O-1 (avisos push tras cerrar sesión), O-2 (fotos de la cola), O-3/SEG-05 (base local cifrada) y la matriz de dos cuentas.
 */
const TOKEN_FCM = 'fcm-token-de-prueba-0123456789:APA91b';
const CLAVE_PUSH = 'agrotech.push_token';
const BAJA_PENDIENTE = 'agrotech.push_baja_pendiente';
const CLAVE_BASE = 'agrotech.clave_base';

beforeEach(() => {
  global.__almacenSeguro?.clear();
  establecerToken(null);
  reiniciarPushParaPruebas();
  jest.replaceProperty(Platform, 'OS', 'android');
});

const de = (llamadas, clave) => llamadas.filter((l) => l.clave === clave);
const pulsar = async (nombre) => fireEvent.press(await screen.findByRole('button', { name: nombre }));

async function abrirComo(usuario, ruta, manejadores) {
  global.__almacenSeguro.set('agrotech.sesion', JSON.stringify(sesionDe(usuario)));
  const llamadas = apiFalsa({
    'GET /auth/yo': () => [200, { usuario }],
    'POST /dispositivos': () => [201, { dispositivo: { id: 'd-1', estado: 'VIGENTE' } }],
    'GET /pedidos?estado=activos': () => [200, { pedidos: [] }],
    ...manejadores,
  });
  const render = await renderRouter('./src/app', { initialUrl: '/' });
  await waitFor(() => expect(screen.queryByLabelText('Cargando')).toBeNull());
  if (render.getPathname() !== ruta) await act(async () => router.push(ruta));
  await waitFor(() => expect(render.getPathname()).toBe(ruta));
  return { llamadas, getPathname: () => render.getPathname() };
}

describe('O-1 · avisos push de la cuenta anterior', () => {
  test('el aviso solo se muestra con sesión y si es de la cuenta abierta', () => {
    establecerUsuarioPush(null);
    expect(avisoVisible({ idPedido: 'ped-1', idDestinatario: 'u-rosa' })).toBe(false); // sin sesión: nada
    establecerUsuarioPush('u-rosa');
    expect(avisoVisible({ idPedido: 'ped-1', idDestinatario: 'u-rosa' })).toBe(true);
    expect(avisoVisible({ idPedido: 'ped-1', idDestinatario: 'u-andres' })).toBe(false); // de otra cuenta
  });

  test('el manejador de presentación aplica esa regla (no muestra, no suena)', async () => {
    const manejador = Notifications.setNotificationHandler.mock.calls.at(-1)[0];
    expect(manejador.handleNotification).toBe(presentarAviso);
    establecerUsuarioPush('u-rosa');
    const ajena = await manejador.handleNotification({ request: { content: { data: { idDestinatario: 'u-andres' } } } });
    expect(ajena).toMatchObject({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false });
    const propia = await manejador.handleNotification({ request: { content: { data: { idDestinatario: 'u-rosa' } } } });
    expect(propia).toMatchObject({ shouldShowBanner: true, shouldShowList: true });
  });

  test('tocar un aviso de otra cuenta o con un idPedido no válido no navega', async () => {
    const app = await abrirComo(usuarioRosa, '/productor', {
      'GET /pedidos/ped-7': () => [200, { pedido: null }],
    });
    await act(async () => global.__push.tocar({ idPedido: 'ped-7', tipo: 'PEDIDO_NUEVO', idDestinatario: 'u-andres' }));
    await act(async () => global.__push.tocar({ idPedido: '../administrador', tipo: 'PEDIDO_NUEVO', idDestinatario: 'u-rosa' }));
    await act(async () => global.__push.tocar({ idPedido: 'ped-7?x=1', tipo: 'PEDIDO_NUEVO' }));
    expect(app.getPathname()).toBe('/productor');
  });

  test('el token del teléfono sobrevive al reinicio de la app y se da de baja al salir', async () => {
    const llamadas = apiFalsa({ 'POST /dispositivos': () => [201, {}], [`DELETE /dispositivos/${encodeURIComponent(TOKEN_FCM)}`]: () => [204] });
    establecerToken('jwt-rosa');
    await registrarPush();
    expect(global.__almacenSeguro.get(CLAVE_PUSH)).toBe(TOKEN_FCM);
    reiniciarPushParaPruebas(); // la app se cerró: la memoria del módulo se pierde
    await desregistrarPush();
    expect(de(llamadas, `DELETE /dispositivos/${encodeURIComponent(TOKEN_FCM)}`)).toHaveLength(1);
    expect(global.__almacenSeguro.has(CLAVE_PUSH)).toBe(false);
    expect(global.__almacenSeguro.has(BAJA_PENDIENTE)).toBe(false);
  });

  test('al salir se quitan los avisos mostrados y programados aunque no haya señal', async () => {
    apiFalsa({ 'POST /dispositivos': () => [201, {}] });
    establecerToken('jwt-rosa');
    await registrarPush();
    global.__red.desconectar();
    await desregistrarPush();
    expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalled();
    expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(Notifications.unregisterForNotificationsAsync).toHaveBeenCalled();
    // sin señal la baja queda pendiente
    expect(global.__almacenSeguro.get(BAJA_PENDIENTE)).toBe(TOKEN_FCM);
    expect(avisoVisible({ idDestinatario: 'u-rosa' })).toBe(false);
  });

  test('la baja pendiente se envía sin sesión en cuanto vuelve la señal', async () => {
    global.__almacenSeguro.set(BAJA_PENDIENTE, TOKEN_FCM);
    global.__red.desconectar();
    const llamadas = apiFalsa({ 'POST /dispositivos/baja': () => [204] });
    await procesarBajaPendiente();
    expect(global.__almacenSeguro.get(BAJA_PENDIENTE)).toBe(TOKEN_FCM); // sigue pendiente
    global.__red.conectar();
    await procesarBajaPendiente();
    expect(de(llamadas, 'POST /dispositivos/baja')).toHaveLength(1);
    expect(de(llamadas, 'POST /dispositivos/baja')[0].cuerpo).toEqual({ token: TOKEN_FCM });
    expect(de(llamadas, 'POST /dispositivos/baja')[0].cabeceras.Authorization).toBeUndefined();
    expect(global.__almacenSeguro.has(BAJA_PENDIENTE)).toBe(false);
  });

  test('al abrir la app sin sesión se intenta la baja pendiente', async () => {
    global.__almacenSeguro.set(BAJA_PENDIENTE, TOKEN_FCM);
    const llamadas = apiFalsa({ 'POST /dispositivos/baja': () => [204] });
    await renderRouter('./src/app', { initialUrl: '/' });
    await waitFor(() => expect(de(llamadas, 'POST /dispositivos/baja')).toHaveLength(1));
  });
});

describe('O-2 · fotos de publicaciones no enviadas', () => {
  test('borrar los datos locales borra también la carpeta de fotos de la cola', async () => {
    global.__archivosCola = ['file:///documentos/cola/a.jpg', 'file:///documentos/cola/a_min.jpg'];
    await borrarDatosLocales();
    expect(global.__archivosBorrados).toContain('file:///documentos/cola');
    expect(global.__archivosCola).toEqual([]);
  });

  test('al abrir la base se borran las fotos huérfanas (sin operación en la cola) y se conservan las vigentes', async () => {
    // Una publicación sin enviar con sus dos fotos, y una foto vieja que ninguna operación referencia.
    global.__archivosCola = ['file:///documentos/cola/p-1.jpg', 'file:///documentos/cola/p-1_min.jpg', 'file:///documentos/cola/vieja.jpg'];
    await encolarPublicacion(
      { id: 'p-1', nombre: 'Papa', categoria: 'TUBERCULOS', unidad: 'bulto', precio: 85000, stock: 3, municipio: 'Pamplona' },
      { foto: 'file:///documentos/cola/p-1.jpg', miniatura: 'file:///documentos/cola/p-1_min.jpg' },
    );
    const { limpiarFotosHuerfanas } = require('../src/local/baseLocal');
    await limpiarFotosHuerfanas();
    expect(global.__archivosBorrados).toEqual(['file:///documentos/cola/vieja.jpg']);
    expect((await operacionesEnCola()).length).toBe(1);
  });
});

describe('O-3 / SEG-05 · base local cifrada', () => {
  test('la base se abre con una clave aleatoria del almacén seguro, antes de cualquier otra sentencia', async () => {
    await baseLocal();
    const clave = global.__almacenSeguro.get(CLAVE_BASE);
    expect(clave).toMatch(/^[0-9a-f]{64}$/);
    expect(global.__sqlcipher.claves).toEqual([`"x'${clave}'"`]);
    expect(global.__sqlcipher.sentencias[0][0]).toMatch(/^PRAGMA key/);
    reiniciarBaseLocalParaPruebas();
    await baseLocal();
    expect(global.__almacenSeguro.get(CLAVE_BASE)).toBe(clave); // misma clave al reabrir
    expect(global.__sqlcipher.claves).toEqual([`"x'${clave}'"`, `"x'${clave}'"`]);
  });

  test('sin SQLCipher en la compilación no se crea ni se escribe nada (fallo cerrado)', async () => {
    global.__sqlcipher.disponible = false;
    let error;
    try { await baseLocal(); } catch (e) { error = e; }
    expect(error).toMatchObject({ codigo: 'BASE_SIN_CIFRADO' });
    const sentencias = global.__sqlcipher.sentencias.flat();
    expect(sentencias.some((s) => /CREATE|INSERT|UPDATE/i.test(s))).toBe(false);
    expect(error.message).not.toContain(global.__almacenSeguro.get(CLAVE_BASE) || 'ninguna');
  });

  test('una base anterior sin cifrar se descarta y se recrea cifrada', async () => {
    global.__sqlcipher.baseSinCifrar = true;
    await baseLocal();
    expect(SQLite.deleteDatabaseAsync).toHaveBeenCalledWith('agrotech-local.db');
    expect(await leerMeta('version_esquema')).toBe('2');
  });

  test('en la vista web (solo desarrollo) no hay cifrado ni clave', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await baseLocal();
    expect(global.__sqlcipher.claves).toEqual([]);
  });
});

describe('Aislamiento entre cuentas en el mismo teléfono', () => {
  test('tras salir Rosa y entrar Andrés no queda nada de Rosa: base, carrito, pago en curso, fotos, avisos ni socket', async () => {
    await enTransaccion(async (tx) => {
      await tx.runAsync("INSERT INTO cache_pedido (id_pedido, estado, fecha, datos, version, actualizado_en) VALUES ('ped-r', 'PENDIENTE', 'f', '{}', 1, 'f')");
      await tx.runAsync("INSERT INTO cache_mensaje (id_mensaje, id_pedido, fecha, datos) VALUES ('m-r', 'ped-r', 'f', '{}')");
      await tx.runAsync("INSERT INTO carrito_local (id_producto, cantidad, agregado_en) VALUES ('p-r', 1, 'f')");
    });
    await guardarMeta('pago_en_curso', 'ped-r');
    await guardarMeta('dueno_local', 'u-rosa');
    global.__archivosCola = ['file:///documentos/cola/r.jpg'];

    const rosa = await abrirComo(usuarioRosa, '/productor', {
      [`DELETE /dispositivos/${encodeURIComponent(TOKEN_FCM)}`]: () => [204],
    });
    await waitFor(() => expect(de(rosa.llamadas, 'POST /dispositivos')).toHaveLength(1));
    await pulsar('Cerrar sesión');
    await waitFor(() => expect(de(rosa.llamadas, `DELETE /dispositivos/${encodeURIComponent(TOKEN_FCM)}`)).toHaveLength(1));
    await waitFor(() => expect(global.__almacenSeguro.has('agrotech.sesion')).toBe(false));

    const db = await baseLocal();
    for (const tabla of ['cache_pedido', 'cache_mensaje', 'carrito_local', 'cache_producto', 'cola_operaciones']) {
      expect((await db.getFirstAsync(`SELECT count(*) AS n FROM ${tabla}`)).n).toBe(0);
    }
    expect(await leerMeta('pago_en_curso')).toBeNull();
    expect(global.__archivosCola).toEqual([]);
    expect(global.__ws.autenticadas()).toEqual([]);
    expect(avisoVisible({ idDestinatario: 'u-rosa' })).toBe(false);
  });
});
