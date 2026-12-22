'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const VERSION = /^\d{3}_[a-z0-9_]+\.sql$/;
const hash = (sql) => crypto.createHash('sha256').update(sql).digest('hex');

function verificarMigraciones(consultar, directorios) {
  if (consultar("SELECT to_regclass('public.schema_migrations') IS NOT NULL") !== 't') {
    throw new Error('La base persistente carece del historial de migraciones de AgroTech.');
  }
  const aplicadas = consultar('SELECT version || chr(9) || checksum FROM schema_migrations');
  const versiones = new Map(aplicadas.split('\n').filter(Boolean).map((fila) => fila.split('\t').map((v) => v.trim())));
  for (const directorio of directorios) {
    for (const archivo of fs.readdirSync(directorio).filter((f) => VERSION.test(f)).sort()) {
      const version = archivo.slice(0, 3);
      if (!versiones.has(version)) {
        throw new Error(`La base persistente requiere la migración ${version}. Aplique la migración solo con respaldo verificado y autorización específica.`);
      }
      const sql = fs.readFileSync(path.join(directorio, archivo), 'utf8').replace(/\r\n/g, '\n');
      if (![hash(sql), hash(sql.replace(/\n/g, '\r\n'))].includes(versiones.get(version))) {
        throw new Error(`La huella de la migración ${version} difiere de la registrada en la base persistente.`);
      }
    }
  }
}

module.exports = { verificarMigraciones };
