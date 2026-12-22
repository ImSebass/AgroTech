import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { guardarFotosCola } from './archivosCola';

const CLAVE = 'agrotech.borradorPublicacion';
const web = Platform.OS === 'web';
const carpeta = () => new Directory(Paths.document, 'borrador-publicacion');
const leer = async () => JSON.parse((web ? globalThis.localStorage.getItem(CLAVE) : await SecureStore.getItemAsync(CLAVE)) || 'null');

export async function leerBorradorPublicacion(propietario) {
  const datos = await leer();
  return datos?.propietario === propietario ? datos : null;
}

function borrarArchivos(datos) {
  for (const uri of [datos?.fotos?.foto.uri, datos?.fotos?.miniatura.uri, datos?.portada?.uri]) {
    if (web || !uri?.startsWith(`${carpeta().uri}/`)) continue;
    try { const foto = new File(uri); if (foto.exists) foto.delete(); } catch { /* copia local no disponible */ }
  }
}

export async function guardarBorradorPublicacion(propietario, datos) {
  const anterior = await leer();
  const copia = { ...datos, propietario, fotos: null, portada: null };
  const temporales = [];
  const copiar = async (uri) => {
    const dir = carpeta();
    dir.create({ idempotent: true, intermediates: true });
    const destino = new File(dir, `${Crypto.randomUUID()}.jpg`);
    temporales.push(destino);
    const prefijo = 'data:image/jpeg;base64,';
    if (uri.startsWith(prefijo)) await destino.write(uri.slice(prefijo.length), { encoding: 'base64' });
    else await new File(uri).copy(destino, { overwrite: true });
    return destino.uri;
  };
  try {
    if (datos.fotos) {
      const { foto, miniatura } = datos.fotos;
      const archivos = web ? await guardarFotosCola(datos.id, datos.fotos) : {
        foto: await copiar(foto.uri), miniatura: await copiar(miniatura.uri),
      };
      copia.fotos = { foto: { ...foto, uri: archivos.foto }, miniatura: { ...miniatura, uri: archivos.miniatura } };
    }
    if (datos.portada) copia.portada = { ...datos.portada, uri: web ? datos.portada.uri : await copiar(datos.portada.uri) };
    const json = JSON.stringify(copia);
    if (web) globalThis.localStorage.setItem(CLAVE, json);
    else await SecureStore.setItemAsync(CLAVE, json);
    borrarArchivos(anterior);
  } catch (err) {
    for (const foto of temporales) {
      try { if (foto.exists) foto.delete(); } catch { /* conserva el borrador previo */ }
    }
    throw err;
  }
}

export async function borrarBorradorPublicacion(propietario) {
  const datos = await leer();
  if (!datos || (propietario && datos.propietario !== propietario)) return;
  if (web) globalThis.localStorage.removeItem(CLAVE);
  else await SecureStore.deleteItemAsync(CLAVE);
  borrarArchivos(datos);
}
