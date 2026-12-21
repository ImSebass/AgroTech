'use strict';

// La consulta se ejecuta por el socket de PostgreSQL dentro del contenedor local.
const SQL_CUENTAS = `SELECT coalesce(json_agg(u ORDER BY u.fecha_registro DESC, u.correo), '[]')
FROM (SELECT rol, nombres, apellidos, correo, estado, fecha_registro
      FROM usuario) u`;

const fechaBogota = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short',
});
const limpiar = (valor) => String(valor ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ');

function tablasCuentas(filas, semillas) {
  const conocidas = new Map(semillas.map((fila) => [fila.correo, fila]));
  const demostracion = [];
  const registradas = [];
  const totales = { ADMINISTRADOR: 0, PRODUCTOR: 0, CONSUMIDOR: 0 };
  for (const usuario of filas) {
    if (Object.hasOwn(totales, usuario.rol)) totales[usuario.rol] += 1;
    const base = { Rol: limpiar(usuario.rol), Nombre: limpiar(`${usuario.nombres} ${usuario.apellidos}`), Correo: limpiar(usuario.correo) };
    const semilla = conocidas.get(usuario.correo);
    if (semilla?.rol === usuario.rol) {
      demostracion.push({ ...base, 'Clave ficticia inicial': semilla.contrasena, Estado: limpiar(usuario.estado) });
    } else {
      registradas.push({ ...base, Estado: limpiar(usuario.estado), 'Fecha de registro': fechaBogota.format(new Date(usuario.fecha_registro)) });
    }
  }
  const conIndice = (lista) => lista.map((fila, i) => ({ Índice: i + 1, ...fila }));
  return { demostracion: conIndice(demostracion), registradas: conIndice(registradas), totales, total: filas.length };
}

function imprimirCuentas(datos, salida = console) {
  salida.log('\nCUENTAS DE DEMOSTRACIÓN (clave inicial de semilla)');
  salida.table(datos.demostracion);
  salida.log('\nCUENTAS REGISTRADAS (America/Bogota)');
  salida.table(datos.registradas);
  salida.log(`Total por rol · ${Object.entries(datos.totales).map(([rol, cuenta]) => `${rol} ${cuenta}`).join(' · ')} · Total general ${datos.total}\n`);
}

module.exports = { SQL_CUENTAS, tablasCuentas, imprimirCuentas };
