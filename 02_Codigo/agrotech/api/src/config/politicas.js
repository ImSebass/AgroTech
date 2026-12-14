'use strict';

/**
 * Reglas de configuración que dependen del entorno, como funciones puras (se prueban sin arrancar la API).
 * Las usa config/env.js.
 */

/**
 * SEG-07: en producción el correo debe salir de verdad (CU-08 recuperación, CU-18 y CU-20 avisos).
 * Los drivers de desarrollo (consola, archivo, memoria) o un SMTP sin URL hacen fallar el arranque.
 */
function validarCorreo({ entorno, driver, smtpUrl }) {
  if (entorno !== 'production') return;
  if (driver !== 'smtp') {
    throw new Error(`En producción CORREO_DRIVER debe ser "smtp" (es "${driver}"): los usuarios no recibirían los códigos de recuperación.`);
  }
  if (!smtpUrl) throw new Error('En producción CORREO_SMTP_URL es obligatoria con CORREO_DRIVER=smtp.');
}

/**
 * R-03: migrar al arrancar es cómodo en desarrollo, pero en producción las migraciones se aplican en el despliegue.
 * AUTO_MIGRAR=true|false manda; sin valor: activo fuera de producción e inactivo en producción.
 */
function autoMigrar({ entorno, valor }) {
  if (valor === 'true') return true;
  if (valor === 'false') return false;
  if (valor !== undefined && valor !== '') throw new Error('La variable AUTO_MIGRAR debe ser "true" o "false".');
  return entorno !== 'production';
}

/**
 * SEG-03: límites de peticiones por IP (ventana fija en memoria, AI-ARQ-02: una sola instancia).
 * Valores de producción por defecto; fuera de producción se multiplican por 50 para no estorbar al E2E y al banco
 * (todas sus peticiones salen de 127.0.0.1). Cada valor se puede fijar con su variable. En pruebas automáticas
 * quedan desactivados salvo que la prueba los inyecte.
 */
const LIMITES_PRODUCCION = Object.freeze({
  general: { ventanaMs: 60_000, maximo: 300 },            // toda la API, por IP
  autenticacion: { ventanaMs: 15 * 60_000, maximo: 30 },  // registro, sesión, recuperar, restablecer
  pagosEventos: { ventanaMs: 60_000, maximo: 120 },       // webhook de Wompi
  pagosVerificar: { ventanaMs: 60_000, maximo: 20 },      // AT-05-002: consulta activa a Wompi (además de la pausa por pedido)
  dispositivosBaja: { ventanaMs: 60_000, maximo: 30 },    // AT-05-002 (O-1): baja de un teléfono sin sesión
});

function enteroPositivo(nombre, valor, porDefecto) {
  if (valor === undefined || valor === '') return porDefecto;
  const n = Number.parseInt(valor, 10);
  if (!Number.isInteger(n) || n <= 0 || String(n) !== String(valor).trim()) throw new Error(`La variable ${nombre} debe ser un entero positivo.`);
  return n;
}

function limitesDesdeEntorno({ entorno, variables = {} }) {
  if (entorno === 'test') return null;
  if (variables.LIMITES_ACTIVOS === 'false') {
    if (entorno === 'production') throw new Error('LIMITES_ACTIVOS=false no se permite en producción (SEG-03).');
    return null;
  }
  const factor = entorno === 'production' ? 1 : 50;
  const un = (clave, variable) => ({
    ventanaMs: LIMITES_PRODUCCION[clave].ventanaMs,
    maximo: enteroPositivo(variable, variables[variable], LIMITES_PRODUCCION[clave].maximo * factor),
  });
  return Object.freeze({
    general: un('general', 'LIMITE_GENERAL'),
    autenticacion: un('autenticacion', 'LIMITE_AUTENTICACION'),
    pagosEventos: un('pagosEventos', 'LIMITE_PAGOS_EVENTOS'),
    pagosVerificar: un('pagosVerificar', 'LIMITE_PAGOS_VERIFICAR'),
    dispositivosBaja: un('dispositivosBaja', 'LIMITE_DISPOSITIVOS_BAJA'),
  });
}

/**
 * AT-05-002: en producción (también el backend de pruebas desplegado, con el Sandbox) los pagos en línea necesitan su
 * configuración completa y coherente con el ambiente: llaves del mismo ambiente que WOMPI_AMBIENTE y URL con https.
 * Los mensajes nombran la variable, nunca su valor.
 */
const PREFIJOS_WOMPI = Object.freeze({
  test: { llavePublica: 'pub_test_', llavePrivada: 'prv_test_', secretoIntegridad: 'test_integrity_', secretoEventos: 'test_events_' },
  prod: { llavePublica: 'pub_prod_', llavePrivada: 'prv_prod_', secretoIntegridad: 'prod_integrity_', secretoEventos: 'prod_events_' },
});
const VARIABLES_WOMPI = Object.freeze({
  llavePublica: 'WOMPI_LLAVE_PUBLICA',
  llavePrivada: 'WOMPI_LLAVE_PRIVADA',
  secretoIntegridad: 'WOMPI_SECRETO_INTEGRIDAD',
  secretoEventos: 'WOMPI_SECRETO_EVENTOS',
  urlRetorno: 'WOMPI_URL_RETORNO',
  urlApi: 'WOMPI_URL_API',
});

function validarWompi({ entorno, wompi }) {
  if (entorno !== 'production') return;
  const prefijos = PREFIJOS_WOMPI[wompi.ambiente];
  if (!prefijos) throw new Error('En producción WOMPI_AMBIENTE debe ser "test" (Sandbox) o "prod".');
  for (const campo of Object.keys(VARIABLES_WOMPI)) {
    if (!wompi[campo]) throw new Error(`En producción ${VARIABLES_WOMPI[campo]} es obligatoria para los pagos en línea.`);
  }
  for (const [campo, prefijo] of Object.entries(prefijos)) {
    if (!String(wompi[campo]).startsWith(prefijo)) {
      throw new Error(`${VARIABLES_WOMPI[campo]} no corresponde al ambiente WOMPI_AMBIENTE=${wompi.ambiente} (debe empezar por ${prefijo}).`);
    }
  }
  for (const campo of ['urlRetorno', 'urlApi']) {
    if (!/^https:\/\/[^\s/]+/.test(wompi[campo])) throw new Error(`En producción ${VARIABLES_WOMPI[campo]} debe usar https.`);
  }
}

module.exports = { validarCorreo, autoMigrar, limitesDesdeEntorno, LIMITES_PRODUCCION, validarWompi };
