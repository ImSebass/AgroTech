/**
 * ERR-31 (AT-08-001): en la vista web, tras recargar, la base local en OPFS puede seguir ocupada por el worker de la
 * página anterior. Tras ese fallo el worker de expo-sqlite queda inutilizable («Invalid VFS state»), así que la app
 * recarga la página (worker nuevo) como mucho 3 veces seguidas; cualquier otro error sube sin recargar.
 */
import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import {
  _abrirWebParaPruebas as abrirWeb, baseLocal, esBloqueoOpfs, reiniciarBaseLocalParaPruebas,
} from '../src/local/baseLocal';

const bloqueo = () => new Error("Failed to execute 'createSyncAccessHandle' on 'FileSystemFileHandle': Access Handles cannot be created if there is another open Access Handle or Writable stream associated with the same file.");
const conexion = (falla) => ({
  getFirstAsync: jest.fn(async () => { if (falla) throw falla; return { uno: 1 }; }),
  closeAsync: jest.fn(async () => {}),
});
const almacenFalso = (inicial = {}) => {
  const datos = { ...inicial };
  return {
    datos,
    getItem: (k) => (k in datos ? datos[k] : null),
    setItem: (k, v) => { datos[k] = String(v); },
    removeItem: (k) => { delete datos[k]; },
  };
};
const ciclo = () => new Promise((r) => { setImmediate(r); });

beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

test('reconoce el bloqueo de OPFS y el worker inutilizable, y no otros errores', () => {
  expect(esBloqueoOpfs(bloqueo())).toBe(true);
  expect(esBloqueoOpfs(new Error('Invalid VFS state'))).toBe(true);
  expect(esBloqueoOpfs(Object.assign(new Error('x'), { name: 'NoModificationAllowedError' }))).toBe(true);
  expect(esBloqueoOpfs(new Error('disk I/O error'))).toBe(false);
  expect(esBloqueoOpfs(null)).toBe(false);
});

test('abre la base y limpia el contador de recargas', async () => {
  const buena = conexion(null);
  jest.spyOn(SQLite, 'openDatabaseAsync').mockResolvedValue(buena);
  const almacen = almacenFalso({ 'agrotech.recargasOpfs': '2' });
  const recargar = jest.fn();
  await expect(abrirWeb({ esperar: async () => {}, recargar, almacen })).resolves.toBe(buena);
  expect(recargar).not.toHaveBeenCalled();
  expect(almacen.datos).toEqual({});
});

test('con el archivo ocupado cierra la conexión a medias y recarga la página tras esperar', async () => {
  const ocupada = conexion(bloqueo());
  jest.spyOn(SQLite, 'openDatabaseAsync').mockResolvedValue(ocupada);
  const almacen = almacenFalso();
  const recargar = jest.fn();
  const esperar = jest.fn(async () => {});
  let resuelta = false;
  abrirWeb({ esperar, recargar, almacen }).then(() => { resuelta = true; }, () => { resuelta = true; });
  await ciclo();
  expect(ocupada.closeAsync).toHaveBeenCalled();
  expect(esperar).toHaveBeenCalledWith(500);
  expect(recargar).toHaveBeenCalledTimes(1);
  expect(almacen.datos['agrotech.recargasOpfs']).toBe('1');
  expect(resuelta).toBe(false); // nadie sigue con una apertura que la recarga va a descartar
});

test('tras 3 recargas seguidas se rinde y el error sube', async () => {
  jest.spyOn(SQLite, 'openDatabaseAsync').mockResolvedValue(conexion(new Error('Invalid VFS state')));
  const almacen = almacenFalso({ 'agrotech.recargasOpfs': '3' });
  const recargar = jest.fn();
  await expect(abrirWeb({ esperar: async () => {}, recargar, almacen })).rejects.toThrow('Invalid VFS state');
  expect(recargar).not.toHaveBeenCalled();
  expect(almacen.datos).toEqual({});
});

test('con el bloqueo persistente el ciclo termina: 3 recargas como máximo y la base nunca se borra', async () => {
  jest.spyOn(SQLite, 'openDatabaseAsync').mockResolvedValue(conexion(bloqueo()));
  const borrar = jest.spyOn(SQLite, 'deleteDatabaseAsync').mockResolvedValue();
  const almacen = almacenFalso(); // sessionStorage sobrevive a las recargas de la misma pestaña
  const recargar = jest.fn();
  const esperar = jest.fn(async () => {});
  // Cada «página» abre la base; las 3 primeras recargan y la cuarta se rinde.
  for (let pagina = 1; pagina <= 3; pagina += 1) {
    abrirWeb({ esperar, recargar, almacen });
    await ciclo();
    expect(recargar).toHaveBeenCalledTimes(pagina);
  }
  await expect(abrirWeb({ esperar, recargar, almacen })).rejects.toThrow('Access Handles');
  expect(recargar).toHaveBeenCalledTimes(3);
  expect(esperar.mock.calls.map(([ms]) => ms)).toEqual([500, 1000, 1500]);
  expect(almacen.datos).toEqual({}); // una recarga manual posterior vuelve a empezar desde 0, no sigue un ciclo
  expect(borrar).not.toHaveBeenCalled(); // la cola de operaciones pendientes sigue en la base local
});

test('sin sessionStorage no recarga nunca (no puede contar las recargas)', async () => {
  jest.spyOn(SQLite, 'openDatabaseAsync').mockResolvedValue(conexion(bloqueo()));
  const recargar = jest.fn();
  await expect(abrirWeb({ esperar: async () => {}, recargar, almacen: null })).rejects.toThrow('Access Handles');
  expect(recargar).not.toHaveBeenCalled();
});

test('en Android la recuperación no existe: un fallo de apertura nunca recarga ni usa sessionStorage', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  reiniciarBaseLocalParaPruebas();
  const reload = jest.fn();
  const almacen = almacenFalso();
  const antesLocation = globalThis.location;
  const antesSesion = globalThis.sessionStorage;
  globalThis.location = { reload };
  globalThis.sessionStorage = almacen;
  const abrir = jest.spyOn(SQLite, 'openDatabaseAsync').mockRejectedValue(bloqueo());
  jest.spyOn(SQLite, 'deleteDatabaseAsync').mockResolvedValue();
  try {
    await expect(baseLocal()).rejects.toThrow('Access Handles');
    expect(abrir).toHaveBeenCalled(); // camino nativo (base cifrada), no abrirWeb
    expect(reload).not.toHaveBeenCalled();
    expect(almacen.datos).toEqual({});
  } finally {
    globalThis.location = antesLocation;
    globalThis.sessionStorage = antesSesion;
    reiniciarBaseLocalParaPruebas();
  }
});

test('otro error sube de inmediato, sin recargar', async () => {
  jest.spyOn(SQLite, 'openDatabaseAsync').mockResolvedValue(conexion(new Error('disk I/O error')));
  const recargar = jest.fn();
  await expect(abrirWeb({ esperar: async () => {}, recargar, almacen: almacenFalso() })).rejects.toThrow('disk I/O error');
  expect(recargar).not.toHaveBeenCalled();
});
