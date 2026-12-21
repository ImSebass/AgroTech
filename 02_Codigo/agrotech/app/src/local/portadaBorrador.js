import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const CLAVE = 'agrotech.portadaBorrador';
const archivo = () => new File(Paths.document, 'agrotech-portada-borrador.jpg');

export async function leerPortadaBorrador(propietario) {
  const valor = Platform.OS === 'web' ? globalThis.localStorage.getItem(CLAVE) : await SecureStore.getItemAsync(CLAVE);
  const datos = JSON.parse(valor || 'null');
  if (datos?.propietario !== propietario) return null;
  if (datos.retirada) return datos;
  const foto = archivo();
  return foto.exists ? { ...datos, portada: { ...datos.portada, uri: foto.uri } } : null;
}

export async function guardarPortadaBorrador(propietario, borrador, portada) {
  if (Platform.OS === 'web') return;
  const { uri, ...datos } = portada;
  const foto = archivo();
  const prefijo = 'data:image/jpeg;base64,';
  if (!uri.startsWith(prefijo)) return;
  await SecureStore.deleteItemAsync(CLAVE);
  await foto.write(uri.slice(prefijo.length), { encoding: 'base64' });
  await SecureStore.setItemAsync(CLAVE, JSON.stringify({ propietario, borrador, portada: datos }));
}

export async function retirarPortadaBorrador(propietario, borrador, portada) {
  const valor = JSON.stringify({ propietario, borrador, retirada: portada });
  if (Platform.OS === 'web') { globalThis.localStorage.setItem(CLAVE, valor); return; }
  await SecureStore.setItemAsync(CLAVE, valor);
  const foto = archivo();
  if (foto.exists) foto.delete();
}

export async function borrarPortadaBorrador() {
  if (Platform.OS === 'web') { globalThis.localStorage.removeItem(CLAVE); return; }
  await SecureStore.deleteItemAsync(CLAVE);
  const foto = archivo();
  if (foto.exists) foto.delete();
}
