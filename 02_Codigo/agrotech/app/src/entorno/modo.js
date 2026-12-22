import { isRunningInExpoGo } from 'expo';

/**
 * AT-15-002 · Modo en que corre la app.
 * - 'expo-go': dentro de Expo Go. Se detecta con isRunningInExpoGo() del paquete expo, que comprueba el módulo nativo
 *   propio de Expo Go (no existe en el APK ni en un cliente de desarrollo). Solo para la demostración en la red local:
 *   Expo Go no tiene SQLCipher, ni push remoto (FCM), ni el esquema agrotech://.
 *   Constants.executionEnvironment no sirve: agrupa Expo Go con los clientes de desarrollo y en la prueba física del
 *   SDK 58 no identificó Expo Go.
 * - 'desarrollo': cliente de desarrollo o vista web con __DEV__.
 * - 'produccion': compilación nativa (APK) sin __DEV__. Aquí no se relaja ninguna protección.
 * Lo que se adapta a Expo Go se decide con esExpoGo(); nunca con variables de entorno que una compilación pudiera heredar.
 */
export const MODOS = Object.freeze({ EXPO_GO: 'expo-go', DESARROLLO: 'desarrollo', PRODUCCION: 'produccion' });

let forzado = null;

function enExpoGo() {
  try {
    return isRunningInExpoGo() === true;
  } catch {
    return false;
  }
}

export function modoApp() {
  if (forzado) return forzado;
  if (enExpoGo()) return MODOS.EXPO_GO;
  return typeof __DEV__ !== 'undefined' && __DEV__ ? MODOS.DESARROLLO : MODOS.PRODUCCION;
}

export const esExpoGo = () => modoApp() === MODOS.EXPO_GO;

/** Solo pruebas: fija el modo (null vuelve a detectarlo). */
export function forzarModoParaPruebas(modo) {
  forzado = modo || null;
}
