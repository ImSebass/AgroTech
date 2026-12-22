'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { SQL_CUENTAS, tablasCuentas, imprimirCuentas } = require('./cuentas-locales.cjs');

test('lista las cuentas una vez, conserva el orden de la consulta y protege las contraseñas registradas', () => {
  const datos = { nombres: 'Persona', apellidos: 'Prueba', fecha_registro: '2026-12-16T03:00:00Z' };
  const filas = [
    { ...datos, rol: 'ADMINISTRADOR', correo: 'admin@prueba.test', estado: 'SUSPENDIDA', telefono: 'dato-privado' },
    { ...datos, rol: 'PRODUCTOR', correo: 'nueva@prueba.test', estado: 'ACTIVA', hash_contrasena: 'hash-privado' },
    { ...datos, rol: 'CONSUMIDOR', correo: 'demo@prueba.test', estado: 'ACTIVA' },
    { ...datos, rol: 'CONSUMIDOR', correo: 'otra@prueba.test', estado: 'ACTIVA' },
  ];
  const semillas = [{ rol: 'CONSUMIDOR', correo: 'demo@prueba.test', contrasena: 'solo-demo' }];
  const tablas = tablasCuentas(filas, semillas);
  assert.deepEqual(tablas.totales, { ADMINISTRADOR: 1, PRODUCTOR: 1, CONSUMIDOR: 2 });
  assert.equal(tablas.total, 4);
  assert.deepEqual(tablas.registradas.map((fila) => fila.Correo), ['admin@prueba.test', 'nueva@prueba.test', 'otra@prueba.test']);
  assert.deepEqual(tablas.registradas.map((fila) => fila.Índice), [1, 2, 3]);
  assert.match(tablas.registradas[0]['Fecha de registro'], /15/);
  assert.equal(tablas.registradas[0].Estado, 'SUSPENDIDA');
  assert.equal(tablas.demostracion[0]['Clave ficticia inicial'], 'solo-demo');
  assert.doesNotMatch(JSON.stringify(tablas.registradas), /privado|solo-demo/);
  assert.doesNotMatch(SQL_CUENTAS, /contrasena|hash|token|telefono|direccion/i);
  assert.match(SQL_CUENTAS, /ORDER BY u.fecha_registro DESC, u.correo/);
  const vistas = [];
  imprimirCuentas(tablas, { log() {}, table: (filas) => vistas.push(filas) });
  assert.deepEqual(vistas, [tablas.demostracion, tablas.registradas]);
});
