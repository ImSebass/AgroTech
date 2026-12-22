import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import NetInfo from '@react-native-community/netinfo';
import { api } from '../api/cliente';
import { esExpoGo } from '../entorno/modo';

/**
 * Notificaciones push (CU-16 · RF-16a: aviso de nuevo pedido al productor; también "pedido pagado").
 * - Paso 1: en el inicio de sesión se pide permiso y se registra el token FCM del teléfono (POST /dispositivos).
 * - Paso 3: al tocar el aviso, la app abre el pedido.
 * - A1: si el permiso se niega, los avisos llegan solo dentro de la app (WebSocket y "Mis pedidos").
 * Requiere una compilación de desarrollo o el APK (Expo Go no recibe push en Android) y google-services.json.
 *
 * O-1 (AT-05-002) · el teléfono puede ser compartido:
 * - El backend nunca pone datos personales en el texto del aviso (lo que el sistema muestra sin pasar por la app).
 * - Cada aviso lleva `idDestinatario`: con la app abierta solo se muestra, y solo se navega al tocarlo, si es de la
 *   cuenta con sesión. Sin sesión no se muestra ninguno.
 * - Al cerrar sesión se quitan los avisos del panel, se anula el registro FCM del teléfono y se da de baja el token en el
 *   backend. Sin señal, la baja queda pendiente en el almacén seguro y se envía (sin JWT) en cuanto vuelve la red.
 * - El token se guarda en el almacén seguro (no solo en memoria), para darlo de baja aunque la app se haya reiniciado.
 */
const CLAVE_TOKEN = 'agrotech.push_token';
const CLAVE_BAJA = 'agrotech.push_baja_pendiente';
// Los id de pedido son UUID; se acepta solo [A-Za-z0-9-] para que un aviso no pueda componer otra ruta.
const ID_SEGURO = /^[A-Za-z0-9-]{1,64}$/;

let usuarioActual = null;
let bajaEnCurso = null;

const almacen = {
  leer: (clave) => (Platform.OS === 'web' ? Promise.resolve(null) : SecureStore.getItemAsync(clave).catch(() => null)),
  guardar: (clave, valor) => (Platform.OS === 'web' ? Promise.resolve() : SecureStore.setItemAsync(clave, valor).catch(() => {})),
  borrar: (clave) => (Platform.OS === 'web' ? Promise.resolve() : SecureStore.deleteItemAsync(clave).catch(() => {})),
};

/** Lo llama la sesión: cuenta abierta en el teléfono (null sin sesión). */
export function establecerUsuarioPush(idUsuario) {
  usuarioActual = idUsuario || null;
}

/** Un aviso solo es visible con sesión y si es de la cuenta abierta. */
export function avisoVisible(datos) {
  return !!usuarioActual && !!datos && typeof datos.idDestinatario === 'string' && datos.idDestinatario === usuarioActual;
}

/** Presentación con la app abierta (expo-notifications pide la respuesta en menos de 3 s). */
export async function presentarAviso(notificacion) {
  const datos = notificacion && notificacion.request && notificacion.request.content ? notificacion.request.content.data : null;
  const ver = avisoVisible(datos);
  return { shouldShowBanner: ver, shouldShowList: ver, shouldPlaySound: ver, shouldSetBadge: false };
}

Notifications.setNotificationHandler({ handleNotification: presentarAviso });

export async function registrarPush() {
  if (Platform.OS !== 'android') return null;
  try {
    await Notifications.setNotificationChannelAsync('pedidos', {
      // eslint-disable-next-line import/namespace -- AndroidImportance sí existe (export * de expo-notifications 58); el plugin no lo resuelve
      name: 'Pedidos', importance: Notifications.AndroidImportance.HIGH, sound: 'default', vibrationPattern: [0, 250, 250, 250],
    });
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return null; // A1
    // AT-15-002: Expo Go no tiene push remoto (SDK 53+). Con el permiso basta para los avisos locales (avisoLocal).
    if (esExpoGo()) return null;
    const { data: token } = await Notifications.getDevicePushTokenAsync();
    // Una baja pendiente del mismo token no debe anular el registro de la cuenta que entra ahora.
    if (bajaEnCurso) await bajaEnCurso;
    if ((await almacen.leer(CLAVE_BAJA)) === token) await almacen.borrar(CLAVE_BAJA);
    await almacen.guardar(CLAVE_TOKEN, token);
    await api.registrarDispositivo(token);
    return token;
  } catch {
    return null; // sin Firebase configurado (Expo Go) o sin señal: se reintenta en el próximo inicio de sesión (A2)
  }
}

/**
 * AT-15-002 · Expo Go: el aviso que en el APK llegaría por FCM se muestra como notificación LOCAL al recibirlo por el
 * canal de tiempo real (con la app abierta o recién en segundo plano). Mismas reglas que el push (O-1): texto genérico por
 * tipo, sin datos personales, y `idDestinatario` para que solo lo vea y lo abra la cuenta con sesión. Fuera de Expo Go no
 * hace nada (allí el aviso llega por FCM).
 */
const TEXTO_LOCAL = Object.freeze({
  PEDIDO_NUEVO: ['Nuevo pedido', 'Tiene un pedido nuevo. Ábralo para aceptarlo.'],
  PEDIDO_PAGADO: ['Pedido pagado', 'El pago en línea fue aprobado. Ya puede aceptar el pedido.'],
  PEDIDO_ACEPTADO: ['Pedido aceptado', 'Su pedido fue aceptado. Le avisaremos cuando salga.'],
  PEDIDO_EN_CAMINO: ['Pedido en camino', 'Su pedido va en camino.'],
  PEDIDO_ENTREGADO: ['Pedido entregado', 'Su pedido fue entregado. Ya puede calificarlo.'],
  PEDIDO_CANCELADO: ['Pedido cancelado', 'Se canceló un pedido. Ábralo para ver el detalle.'],
  MENSAJE: ['Mensaje nuevo', 'Tiene un mensaje nuevo en un pedido.'],
});

export async function avisoLocal(notificacion) {
  if (!esExpoGo() || !usuarioActual || !notificacion) return false;
  const [titulo, cuerpo] = TEXTO_LOCAL[notificacion.tipo] || ['AgroTech', 'Tiene un aviso nuevo. Ábralo en la app.'];
  const idPedido = notificacion.datos && typeof notificacion.datos.idPedido === 'string' && ID_SEGURO.test(notificacion.datos.idPedido)
    ? notificacion.datos.idPedido : undefined;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: titulo, body: cuerpo,
        data: { idDestinatario: usuarioActual, ...(idPedido ? { idPedido, abrir: notificacion.tipo === 'MENSAJE' ? 'CHAT' : 'PEDIDO' } : {}) },
      },
      trigger: null,
    });
    return true;
  } catch {
    return false; // sin permiso: el aviso sigue en la bandeja interna
  }
}

/** Quita lo que la cuenta que sale deja en el panel del sistema y anula el registro FCM del teléfono. */
async function limpiarAvisos() {
  const pasos = [
    Notifications.dismissAllNotificationsAsync,
    Notifications.cancelAllScheduledNotificationsAsync,
    Notifications.unregisterForNotificationsAsync,
  ];
  for (const paso of pasos) {
    try {
      if (typeof paso === 'function') await paso();
    } catch {
      // no disponible en esta plataforma o compilación
    }
  }
}

/** Al cerrar sesión: el teléfono deja de recibir avisos de esa cuenta. Sin señal no bloquea la salida. */
export async function desregistrarPush() {
  usuarioActual = null;
  if (Platform.OS === 'web') return;
  await limpiarAvisos();
  const token = await almacen.leer(CLAVE_TOKEN);
  if (!token) return;
  await almacen.borrar(CLAVE_TOKEN);
  try {
    await api.borrarDispositivo(token);
  } catch (e) {
    await almacen.guardar(CLAVE_BAJA, token); // sin señal o sesión ya vencida: baja diferida sin JWT
    if (e && e.status > 0) await procesarBajaPendiente(); // hay red pero la sesión ya no vale: se intenta ya
  }
}

/** Envía la baja pendiente, si la hay. Se conserva si no hay señal o el servidor falla; se descarta si la rechaza. */
export function procesarBajaPendiente() {
  if (Platform.OS === 'web') return Promise.resolve();
  if (!bajaEnCurso) {
    bajaEnCurso = (async () => {
      const token = await almacen.leer(CLAVE_BAJA);
      if (!token) return;
      try {
        await api.bajaDispositivo(token);
        await almacen.borrar(CLAVE_BAJA);
      } catch (e) {
        const rechazada = e && e.status >= 400 && e.status < 500 && e.status !== 429;
        if (rechazada) await almacen.borrar(CLAVE_BAJA);
      }
    })().finally(() => { bajaEnCurso = null; });
  }
  return bajaEnCurso;
}

/** Al abrir la app y cada vez que vuelve la señal: envía la baja pendiente del teléfono. */
export function useBajaPendientePush() {
  useEffect(() => {
    procesarBajaPendiente();
    const quitar = NetInfo.addEventListener((estado) => {
      if (estado && estado.isConnected !== false) procesarBajaPendiente();
    });
    return () => { if (typeof quitar === 'function') quitar(); };
  }, []);
}

/** Registra el teléfono al iniciar sesión y abre el pedido al tocar un aviso de la cuenta abierta. */
export function useNotificacionesPush(usuario) {
  const router = useRouter();
  const idUsuario = usuario ? usuario.id : null;
  const rol = usuario ? usuario.rol : null;

  useEffect(() => {
    if (idUsuario) registrarPush();
  }, [idUsuario]);

  useEffect(() => {
    if (!rol) return undefined;
    if (rol === 'ADMINISTRADOR') return undefined;
    const base = rol === 'PRODUCTOR' ? '/productor' : '/consumidor';
    // CU-16 paso 3: el aviso abre el pedido o, si es un mensaje, el chat del pedido.
    const abrir = (respuesta) => {
      const datos = respuesta && respuesta.notification ? respuesta.notification.request.content.data : null;
      if (!avisoVisible(datos)) return; // de otra cuenta o sin sesión (O-1)
      const id = datos.idPedido;
      if (typeof id !== 'string' || !ID_SEGURO.test(id)) return;
      router.push(`${base}/${datos.abrir === 'CHAT' ? 'chat' : 'pedido'}/${id}`);
    };
    // App cerrada: el aviso que la abrió.
    Notifications.getLastNotificationResponseAsync().then(abrir).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(abrir);
    return () => sub.remove();
  }, [rol, router]);
}

/** Solo pruebas: estado del módulo como recién cargado. */
export function reiniciarPushParaPruebas() {
  usuarioActual = null;
  bajaEnCurso = null;
}
