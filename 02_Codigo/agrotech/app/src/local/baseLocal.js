import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { borrarCarpetaCola, borrarFotosHuerfanas } from './archivosCola';
import { esExpoGo } from '../entorno/modo';
import { borrarPortadaBorrador } from './portadaBorrador';
import { borrarBorradorPublicacion } from './borradorPublicacion';

/**
 * Base local SQLite del teléfono (RF-17 / CU-17).
 * - cola_operaciones: cambios hechos sin señal, en orden cronológico (estado PENDIENTE / ENVIANDO / CON_ERROR;
 *   al publicarse se eliminan).
 * - cache_producto / cache_pedido: copia de lo último recibido del servidor. Las columnas de filtro
 *   (municipio, categoría, precio…) se derivan de `datos` para filtrar el catálogo sin red.
 * - carrito_local: el carrito persiste aunque se cierre la app (CU-04 sin red).
 * - cache_mensaje: historial del chat por pedido (CU-05), para leerlo sin señal.
 * - meta_sync: marca de la última sincronización, clave del carrito, último panel de ventas y versión del esquema.
 * El token JWT NO se guarda aquí (almacén seguro del sistema).
 *
 * O-3 / SEG-05 (AT-05-002): la base está cifrada con SQLCipher (plugin de expo-sqlite con useSQLCipher, solo en
 * compilaciones nativas). La clave son 32 bytes aleatorios del sistema (expo-crypto), guardados en el almacén seguro
 * (Android Keystore) y nunca en el código ni en la base. Fallo cerrado: si la compilación no incluye SQLCipher, la base
 * no se crea ni se escribe. Una base anterior sin cifrar (o con una clave perdida, p. ej. tras restaurar una copia) no se
 * puede leer con la clave: se descarta y se crea vacía; solo contiene copias de caché y la cola de la sesión.
 * La vista web (solo desarrollo) no cifra.
 *
 * AT-15-002 · Expo Go (demostración): no incluye SQLCipher. La base se abre EN MEMORIA: nada del usuario se escribe sin
 * cifrar en el teléfono; la cola sin conexión, el carrito y las copias funcionan mientras la app está abierta y se pierden
 * al cerrarla. Una sola conexión: las transacciones usan withTransactionAsync (una conexión exclusiva sería otra base
 * vacía). La compilación nativa sigue exigiendo SQLCipher con fallo cerrado.
 */
const NOMBRE = 'agrotech-local.db';
const CLAVE_BASE = 'agrotech.clave_base';
const CLAVE_VALIDA = /^[0-9a-f]{64}$/;

class ErrorBaseLocal extends Error {
  constructor(codigo, mensaje) {
    super(mensaje);
    this.name = 'ErrorBaseLocal';
    this.codigo = codigo;
  }
}

const MIGRACIONES = [
  `CREATE TABLE IF NOT EXISTS cola_operaciones (
     id_operacion TEXT PRIMARY KEY NOT NULL,
     tipo TEXT NOT NULL,
     entidad TEXT NOT NULL,
     id_entidad TEXT NOT NULL,
     payload TEXT NOT NULL,
     ruta_local_archivo TEXT,
     estado TEXT NOT NULL DEFAULT 'PENDIENTE',
     intentos INTEGER NOT NULL DEFAULT 0,
     error TEXT,
     creado_en TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS ix_cola_estado ON cola_operaciones (estado, creado_en);
   CREATE INDEX IF NOT EXISTS ix_cola_entidad ON cola_operaciones (id_entidad);
   CREATE TABLE IF NOT EXISTS cache_producto (
     id_producto TEXT PRIMARY KEY NOT NULL,
     id_productor TEXT NOT NULL,
     estado TEXT NOT NULL,
     municipio TEXT NOT NULL,
     categoria TEXT NOT NULL,
     precio REAL NOT NULL,
     stock REAL NOT NULL,
     fecha_publicacion TEXT NOT NULL,
     datos TEXT NOT NULL,
     foto_local TEXT,
     version INTEGER NOT NULL,
     actualizado_en TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS ix_cache_producto_catalogo ON cache_producto (estado, municipio, categoria);
   CREATE INDEX IF NOT EXISTS ix_cache_producto_productor ON cache_producto (id_productor);
   CREATE TABLE IF NOT EXISTS cache_pedido (
     id_pedido TEXT PRIMARY KEY NOT NULL,
     estado TEXT NOT NULL,
     fecha TEXT NOT NULL,
     datos TEXT NOT NULL,
     version INTEGER NOT NULL,
     actualizado_en TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS carrito_local (
     id_producto TEXT PRIMARY KEY NOT NULL,
     cantidad REAL NOT NULL,
     agregado_en TEXT NOT NULL
   );`,
  // Versión 2 (AGRO-11): historial del chat para leerlo sin señal (CU-05).
  `CREATE TABLE IF NOT EXISTS cache_mensaje (
     id_mensaje TEXT PRIMARY KEY NOT NULL,
     id_pedido TEXT NOT NULL,
     fecha TEXT NOT NULL,
     datos TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS ix_cache_mensaje_pedido ON cache_mensaje (id_pedido, fecha);`,
];

let apertura = null;
let colaTransacciones = Promise.resolve();
let unaSolaConexion = false; // web y Expo Go (memoria)

/**
 * Transacción serializada. En el teléfono, withExclusiveTransactionAsync aísla la transacción en su propia conexión;
 * la vista web (wa-sqlite) no la soporta y usa withTransactionAsync. En ambos casos una cola en JS evita que dos
 * transacciones de la app se mezclen. No se deben anidar.
 */
function transaccionSerializada(db, fn) {
  const ejecutar = async () => {
    let resultado;
    if (Platform.OS === 'web' || unaSolaConexion) await db.withTransactionAsync(async () => { resultado = await fn(db); });
    else await db.withExclusiveTransactionAsync(async (tx) => { resultado = await fn(tx); });
    return resultado;
  };
  const r = colaTransacciones.then(ejecutar, ejecutar);
  colaTransacciones = r.catch(() => {});
  return r;
}

const aHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Clave de la base: se crea una vez por instalación y solo vive en el almacén seguro (solo este dispositivo). */
async function claveBase() {
  const guardada = await SecureStore.getItemAsync(CLAVE_BASE);
  if (guardada && CLAVE_VALIDA.test(guardada)) return guardada;
  const nueva = aHex(Crypto.getRandomBytes(32));
  await SecureStore.setItemAsync(CLAVE_BASE, nueva, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return nueva;
}

async function abrirCifrada(clave) {
  const db = await SQLite.openDatabaseAsync(NOMBRE);
  try {
    // La clave debe ser la primera sentencia de la conexión (clave en bruto, sin derivación).
    await db.execAsync(`PRAGMA key = "x'${clave}'";`);
    const cifrado = await db.getFirstAsync('PRAGMA cipher_version');
    if (!cifrado || !cifrado.cipher_version) {
      throw new ErrorBaseLocal('BASE_SIN_CIFRADO', 'Esta compilación de la app no puede cifrar los datos del teléfono. Instale la versión oficial de AgroTech.');
    }
    await db.getFirstAsync('SELECT count(*) AS n FROM sqlite_master'); // falla si la base no se abre con esta clave
    return db;
  } catch (err) {
    await db.closeAsync().catch(() => {});
    throw err;
  }
}

/**
 * ERR-31 (causa comprobada con la traza E2E): en la vista web la base vive en OPFS y solo admite un «access handle»
 * por archivo. Tras recargar la página, el worker de la página anterior puede tardar un momento en soltarlo y la
 * apertura falla con «Access Handles cannot be created if there is another open Access Handle…». Antes eso hacía que
 * la sesión no se restaurara.
 * Reintentar dentro de la misma página no sirve (comprobado con una segunda traza): el worker de expo-sqlite guarda
 * su estado a medias tras el primer fallo y todas las aperturas siguientes responden «Invalid VFS state». La única
 * salida es un worker nuevo, es decir, recargar la página. Se hace como mucho 3 veces seguidas (contador en
 * sessionStorage, con espera creciente para que el worker anterior termine); si sigue ocupado (por ejemplo, otra
 * pestaña con la app abierta) el error sube igual que antes. Cualquier otro error sube sin recargar.
 */
const ESPERA_RECARGA_MS = 500;
const RECARGAS_MAX = 3;
const CLAVE_RECARGAS = 'agrotech.recargasOpfs';
export const esBloqueoOpfs = (err) => !!err && (
  err.name === 'NoModificationAllowedError'
  || /Access Handle|Invalid VFS state/i.test(String(err.message || ''))
);

const almacenSesion = () => { try { return globalThis.sessionStorage || null; } catch { return null; } };

async function abrirWeb({
  esperar = (ms) => new Promise((r) => { setTimeout(r, ms); }),
  recargar = () => globalThis.location.reload(),
  almacen = almacenSesion(),
} = {}) {
  let db = null;
  try {
    db = await SQLite.openDatabaseAsync(NOMBRE);
    await db.getFirstAsync('SELECT 1 AS uno'); // la apertura en el worker es perezosa: se comprueba aquí
    if (almacen) almacen.removeItem(CLAVE_RECARGAS);
    return db;
  } catch (err) {
    if (db) await db.closeAsync().catch(() => {});
    const hechas = almacen ? Number(almacen.getItem(CLAVE_RECARGAS) || 0) : RECARGAS_MAX;
    if (!esBloqueoOpfs(err) || hechas >= RECARGAS_MAX) {
      if (almacen) almacen.removeItem(CLAVE_RECARGAS);
      throw err;
    }
    almacen.setItem(CLAVE_RECARGAS, String(hechas + 1));
    console.warn(`[base local] la copia local sigue ocupada por la página anterior: se recarga (${hechas + 1}/${RECARGAS_MAX})`);
    await esperar(ESPERA_RECARGA_MS * (hechas + 1));
    recargar();
    return new Promise(() => {}); // la página se va a recargar: nadie debe seguir con esta apertura
  }
}
export const _abrirWebParaPruebas = abrirWeb;

async function abrirConexion() {
  unaSolaConexion = false;
  if (Platform.OS === 'web') return abrirWeb();
  if (esExpoGo()) {
    unaSolaConexion = true;
    return SQLite.openDatabaseAsync(':memory:'); // AT-15-002: sin archivo, sin clave y sin datos tras cerrar la app
  }
  const clave = await claveBase();
  try {
    return await abrirCifrada(clave);
  } catch (err) {
    if (err && err.codigo === 'BASE_SIN_CIFRADO') throw err;
    // Base sin cifrar de una versión anterior, o cifrada con una clave que ya no existe: se descarta.
    await SQLite.deleteDatabaseAsync(NOMBRE);
    return abrirCifrada(clave);
  }
}

async function abrir() {
  const db = await abrirConexion();
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('CREATE TABLE IF NOT EXISTS meta_sync (clave TEXT PRIMARY KEY NOT NULL, valor TEXT);');
  const fila = await db.getFirstAsync("SELECT valor FROM meta_sync WHERE clave = 'version_esquema'");
  let version = fila ? Number(fila.valor) : 0;
  while (version < MIGRACIONES.length) {
    const siguiente = version + 1;
    const sql = MIGRACIONES[version];
    await transaccionSerializada(db, async (tx) => {
      await tx.execAsync(sql);
      await tx.runAsync("INSERT OR REPLACE INTO meta_sync (clave, valor) VALUES ('version_esquema', ?)", String(siguiente));
    });
    version = siguiente;
  }
  // Una operación que quedó "Enviando" (app cerrada en pleno envío) vuelve a la cola: reenviarla es seguro (idempotente).
  await db.runAsync("UPDATE cola_operaciones SET estado = 'PENDIENTE' WHERE estado = 'ENVIANDO'");
  return db;
}

/** Conexión única y perezosa. */
export function baseLocal() {
  if (!apertura) {
    apertura = abrir().catch((err) => {
      apertura = null;
      throw err;
    });
  }
  return apertura;
}

/** Ejecuta `fn(tx)` en una transacción exclusiva y devuelve su resultado. */
export async function enTransaccion(fn) {
  return transaccionSerializada(await baseLocal(), fn);
}

export async function leerMeta(clave) {
  const db = await baseLocal();
  const fila = await db.getFirstAsync('SELECT valor FROM meta_sync WHERE clave = ?', clave);
  return fila ? fila.valor : null;
}

export async function guardarMeta(clave, valor) {
  const db = await baseLocal();
  if (valor === null || valor === undefined) await db.runAsync('DELETE FROM meta_sync WHERE clave = ?', clave);
  else await db.runAsync('INSERT OR REPLACE INTO meta_sync (clave, valor) VALUES (?, ?)', clave, String(valor));
}

/** Al cerrar sesión: el teléfono puede ser compartido, no quedan datos del usuario anterior. */
export async function borrarDatosLocales() {
  await enTransaccion(async (tx) => {
    await tx.execAsync(`DELETE FROM cola_operaciones; DELETE FROM cache_producto; DELETE FROM cache_pedido; DELETE FROM cache_mensaje;
                        DELETE FROM carrito_local; DELETE FROM meta_sync WHERE clave <> 'version_esquema';`);
  });
  await borrarCarpetaCola(); // O-2: las copias de las fotos de publicaciones no enviadas
  await borrarPortadaBorrador().catch(() => {});
  await borrarBorradorPublicacion().catch(() => {});
}

/**
 * O-2: fotos de la carpeta de la cola sin operación pendiente que las use. Se llama al restaurar la sesión, antes de
 * mostrar la app (nunca con una publicación a medio encolar).
 */
export async function limpiarFotosHuerfanas() {
  const db = await baseLocal();
  const filas = await db.getAllAsync('SELECT ruta_local_archivo FROM cola_operaciones WHERE ruta_local_archivo IS NOT NULL');
  const vigentes = [];
  for (const { ruta_local_archivo: ruta } of filas) {
    try {
      const archivos = JSON.parse(ruta);
      if (archivos && archivos.foto) vigentes.push(archivos.foto);
      if (archivos && archivos.miniatura) vigentes.push(archivos.miniatura);
    } catch {
      // formato antiguo o dañado: no protege ningún archivo
    }
  }
  return borrarFotosHuerfanas(vigentes);
}

/** Solo pruebas: la siguiente llamada abre una base nueva. */
export function reiniciarBaseLocalParaPruebas() {
  apertura = null;
  colaTransacciones = Promise.resolve();
  unaSolaConexion = false;
}
