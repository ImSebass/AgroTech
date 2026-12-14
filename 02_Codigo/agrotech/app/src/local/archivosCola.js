import { Directory, File, Paths } from 'expo-file-system';

/**
 * Fotos de las publicaciones en cola (CU-02 sin red).
 * La foto comprimida queda en la caché temporal, que el sistema puede borrar: se copia a
 * documentos/cola/ hasta que la publicación llegue al servidor.
 * CU-17 A4 (poco almacenamiento): la caché de imágenes del catálogo la libera el sistema; estas no.
 */
const carpeta = () => new Directory(Paths.document, 'cola');

export async function guardarFotosCola(id, fotos) {
  const dir = carpeta();
  dir.create({ idempotent: true, intermediates: true });
  const copiar = async (origen, nombre) => {
    const destino = new File(dir, nombre);
    await new File(origen).copy(destino, { overwrite: true });
    return destino.uri;
  };
  return {
    foto: await copiar(fotos.foto.uri, `${id}.jpg`),
    miniatura: await copiar(fotos.miniatura.uri, `${id}_min.jpg`),
  };
}

/**
 * O-2 (AT-05-002): al cerrar sesión se borra la carpeta entera (solo contiene copias hechas por AgroTech; las fotos
 * originales de la galería o la cámara nunca se tocan).
 */
export async function borrarCarpetaCola() {
  try {
    const dir = carpeta();
    if (dir.exists) dir.delete();
  } catch {
    // no existe o ya se borró
  }
}

/**
 * O-2: borra las fotos de la carpeta de la cola que ya no corresponden a ninguna operación pendiente (la app se cerró
 * entre la copia y el encolado, o el borrado tras publicar falló). `vigentes` son las URI aún referenciadas.
 */
export async function borrarFotosHuerfanas(vigentes) {
  const conservar = new Set(vigentes);
  let archivos = [];
  try {
    const dir = carpeta();
    if (!dir.exists) return 0;
    archivos = dir.list();
  } catch {
    return 0;
  }
  let borradas = 0;
  for (const archivo of archivos) {
    if (conservar.has(archivo.uri)) continue;
    try {
      archivo.delete();
      borradas += 1;
    } catch {
      // se reintenta en la próxima apertura
    }
  }
  return borradas;
}

export async function borrarFotosCola(archivos) {
  if (!archivos) return;
  for (const uri of [archivos.foto, archivos.miniatura]) {
    try {
      const f = new File(uri);
      if (f.exists) f.delete();
    } catch {
      // ya no existe
    }
  }
}
