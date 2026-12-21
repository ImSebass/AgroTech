'use strict';

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const { verificarMigraciones } = require('./esquema-demo.cjs');

const carpetaIA = path.join(__dirname, '../db/asistencia');
const sql = fs.readFileSync(path.join(carpetaIA, '008_asistencia_productos.sql'), 'utf8').replace(/\r\n/g, '\n');
const hash = (contenido) => createHash('sha256').update(contenido).digest('hex');

test('verifica 008 por consultas de lectura y reconoce huellas LF y CRLF', () => {
  for (const huella of [hash(sql), hash(sql.replace(/\n/g, '\r\n'))]) {
    const consultas = [];
    verificarMigraciones((consulta) => {
      consultas.push(consulta);
      return consultas.length === 1 ? 't' : `008\t${huella}`;
    }, [carpetaIA]);
    assert.equal(consultas.length, 2);
    assert.ok(consultas.every((consulta) => consulta.startsWith('SELECT')));
  }
});

test('bloquea una migración pendiente o divergente en el volumen existente', () => {
  const consultar = (historial) => (consulta) => consulta.includes('to_regclass') ? 't' : historial;
  assert.throws(() => verificarMigraciones(consultar(''), [carpetaIA]), /requiere la migración 008/);
  assert.throws(() => verificarMigraciones(consultar('008\thash-distinto'), [carpetaIA]), /huella de la migración 008/);
});
