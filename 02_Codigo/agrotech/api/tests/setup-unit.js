'use strict';

// Pruebas unitarias: no se conectan a PostgreSQL (usan dobles del pool). config/env.js exige DATABASE_URL_TEST al cargarse,
// así que, si no está definida, se apunta a un nombre reservado que nunca resuelve (RFC 2606, .invalid): una conexión
// accidental fallaría con un error visible. Con la variable definida (CI o BD local aislada) se respeta su valor.
if (!process.env.DATABASE_URL_TEST) {
  process.env.DATABASE_URL_TEST = 'postgres://sin-bd@pruebas-unitarias.invalid:5432/sin_bd';
}
