/**
 * expo-sqlite para las pruebas: misma API asíncrona, ejecutada con el SQLite real de Node (node:sqlite),
 * en memoria. Así las pruebas ejercitan el SQL de la base local tal cual corre en el teléfono.
 */
// Node 22 avisa una vez que node:sqlite es experimental; no afecta las pruebas.
const { DatabaseSync } = require('node:sqlite');

const normalizar = (v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v);

function parametros(params) {
  if (params.length === 1 && Array.isArray(params[0])) return params[0].map(normalizar);
  if (params.length === 1 && params[0] !== null && typeof params[0] === 'object') {
    return [Object.fromEntries(Object.entries(params[0]).map(([k, v]) => [k, normalizar(v)]))];
  }
  return params.map(normalizar);
}

const plano = (fila) => (fila ? { ...fila } : null);

/**
 * SQLCipher simulado (SEG-05, AT-05-002). node:sqlite no cifra; se emula lo que la app observa:
 * - `PRAGMA key = …` se registra (y no llega a SQLite);
 * - `PRAGMA cipher_version` devuelve una fila si global.__sqlcipher.disponible (compilación con SQLCipher) y null si no;
 * - con global.__sqlcipher.baseSinCifrar, la primera lectura de sqlite_master tras poner la clave falla como lo hace
 *   SQLCipher con una base anterior sin cifrar ("file is not a database"), hasta que se borra con deleteDatabaseAsync.
 * global.__sqlcipher.sentencias guarda, por base abierta, el orden de las sentencias (la clave debe ir primero).
 */
function estadoCifrado() {
  if (!global.__sqlcipher) global.__sqlcipher = { disponible: true, baseSinCifrar: false, claves: [], sentencias: [], borradas: [] };
  return global.__sqlcipher;
}

class BaseSimulada {
  constructor(nombre) {
    this.databasePath = nombre;
    this.db = new DatabaseSync(':memory:');
    this.cola = Promise.resolve();
    this.clave = null;
    this.sentencias = [];
    estadoCifrado().sentencias.push(this.sentencias);
  }

  async execAsync(sql) {
    this.sentencias.push(sql.trim().slice(0, 40));
    const clave = /^\s*PRAGMA\s+key\s*=\s*(.+?);?\s*$/i.exec(sql);
    if (clave) {
      this.clave = clave[1];
      estadoCifrado().claves.push(clave[1]);
      return;
    }
    this.db.exec(sql);
  }

  async runAsync(sql, ...params) {
    this.sentencias.push(sql.trim().slice(0, 40));
    const r = this.db.prepare(sql).run(...parametros(params));
    return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
  }

  async getFirstAsync(sql, ...params) {
    this.sentencias.push(sql.trim().slice(0, 40));
    const cifrado = estadoCifrado();
    if (/PRAGMA\s+cipher_version/i.test(sql)) return cifrado.disponible ? { cipher_version: '4.6.1 community (simulado)' } : null;
    if (cifrado.baseSinCifrar && this.clave && /sqlite_master/i.test(sql)) throw new Error('file is not a database');
    return plano(this.db.prepare(sql).get(...parametros(params)));
  }

  async getAllAsync(sql, ...params) { return this.db.prepare(sql).all(...parametros(params)).map(plano); }

  /** Transacciones serializadas, como withExclusiveTransactionAsync en el teléfono. */
  withExclusiveTransactionAsync(tarea) {
    const ejecutar = async () => {
      this.db.exec('BEGIN');
      try {
        await tarea(this);
        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }
    };
    const resultado = this.cola.then(ejecutar, ejecutar);
    this.cola = resultado.catch(() => {});
    return resultado;
  }

  withTransactionAsync(tarea) { return this.withExclusiveTransactionAsync(() => tarea()); }

  async closeAsync() { this.db.close(); }
}

module.exports = {
  openDatabaseAsync: jest.fn(async (nombre) => new BaseSimulada(nombre)),
  deleteDatabaseAsync: jest.fn(async (nombre) => {
    const cifrado = estadoCifrado();
    cifrado.borradas.push(nombre);
    cifrado.baseSinCifrar = false;
  }),
};
