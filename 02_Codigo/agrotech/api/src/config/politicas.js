'use strict';

/**
 * Reglas de configuración que dependen del entorno, como funciones puras (se prueban sin arrancar la API).
 * Las usa config/env.js.
 */

/**
 * SEG-07: en producción el correo debe salir de verdad (CU-08 recuperación, CU-18 y CU-20 avisos).
 * Los drivers de desarrollo (consola, archivo, memoria), un SMTP sin URL o Resend sin llave hacen fallar el arranque.
 * AT-11-001: "resend" (API HTTPS) para los alojamientos que bloquean la salida SMTP, como Render Free.
 */
function validarCorreo({ entorno, driver, smtpUrl, apiKey }) {
  if (entorno !== 'production') return;
  if (driver !== 'smtp' && driver !== 'resend') {
    throw new Error(`En producción CORREO_DRIVER debe ser "smtp" o "resend" (es "${driver}"): los usuarios no recibirían los códigos de recuperación.`);
  }
  if (driver === 'smtp' && !smtpUrl) throw new Error('En producción CORREO_SMTP_URL es obligatoria con CORREO_DRIVER=smtp.');
  if (driver === 'resend' && !apiKey) throw new Error('En producción CORREO_API_KEY es obligatoria con el correo por API HTTPS.');
}

/**
 * AT-11-001: el remitente por defecto (no-responder@agrotech.co) es de un dominio que AgroTech no controla. En producción
 * hay que declarar CORREO_REMITENTE con una dirección de un dominio o buzón propio; si no, los avisos fallarían SPF/DKIM o
 * suplantarían a un tercero. Se exige una dirección con @ (con o sin nombre visible: «AgroTech <x@dominio>»).
 */
function validarRemitente({ entorno, remitente }) {
  if (entorno !== 'production') return;
  if (!remitente || !/@[^@\s<>]+\.[^@\s<>]+>?\s*$/.test(remitente.trim())) {
    throw new Error('En producción CORREO_REMITENTE es obligatoria: una dirección de un dominio o buzón propio (p. ej. «AgroTech <avisos@dominio-propio>»).');
  }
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

/**
 * AT-11-001 (O-6): número de proxies de confianza delante de la API (TRUST_PROXY). Lo usan Express (`trust proxy`) y el
 * WebSocket (`ipDe`) para calcular la IP del cliente, que es la clave de los límites por IP (SEG-03).
 * 0 = la API recibe las conexiones directamente; 1 = un proxy (balanceador del alojamiento), el valor por defecto.
 * Un valor mayor que los proxies reales permitiría falsificar la IP con X-Forwarded-For: se fija a la topología real.
 */
function saltosProxy(valor) {
  if (valor === undefined || valor === '') return 1;
  const n = Number.parseInt(valor, 10);
  if (!Number.isInteger(n) || n < 0 || n > 5 || String(n) !== String(valor).trim()) {
    throw new Error('La variable TRUST_PROXY debe ser un entero entre 0 y 5 (número de proxies delante de la API).');
  }
  return n;
}

const HTTPS = /^https:\/\/[^\s/]+/;

/**
 * AT-11-001: fotos en producción. El disco de los contenedores gratuitos suele ser efímero (se borra en cada despliegue o
 * reinicio): con el driver local hace falta declarar un disco persistente (FOTOS_DIR). Con S3 o un servicio compatible
 * (FOTOS_S3_ENDPOINT, p. ej. Cloudflare R2) hacen falta el bucket y la URL pública por https.
 */
function validarFotos({ entorno, fotos, dirDeclarado }) {
  if (entorno !== 'production') return;
  if (fotos.driver === 'local') {
    if (!dirDeclarado) {
      throw new Error('En producción FOTOS_DRIVER=local exige FOTOS_DIR en un disco persistente. Sin disco persistente, use FOTOS_DRIVER=s3 (S3 o compatible).');
    }
    return;
  }
  if (!fotos.s3Bucket) throw new Error('En producción FOTOS_DRIVER=s3 exige FOTOS_S3_BUCKET.');
  if (fotos.s3Endpoint && !HTTPS.test(fotos.s3Endpoint)) throw new Error('En producción FOTOS_S3_ENDPOINT debe usar https.');
  if (fotos.s3Endpoint && !fotos.urlBase) {
    throw new Error('Con FOTOS_S3_ENDPOINT es obligatoria FOTOS_URL_BASE (URL pública de lectura del bucket).');
  }
  if (fotos.urlBase && !HTTPS.test(fotos.urlBase)) throw new Error('En producción FOTOS_URL_BASE debe usar https.');
}

/**
 * AT-11-001 (B-8): credenciales de FCM. FCM_CREDENCIALES es la ruta a un archivo secreto; FCM_CREDENCIALES_JSON, el
 * contenido (JSON o JSON en base64) para los alojamientos que solo ofrecen variables de entorno. Solo una de las dos.
 * Los mensajes nunca incluyen el valor.
 */
function credencialesFcm({ ruta, contenido, leerArchivo }) {
  if (ruta && contenido) throw new Error('Defina FCM_CREDENCIALES o FCM_CREDENCIALES_JSON, no las dos.');
  if (!ruta && !contenido) return null;
  let texto = ruta ? leerArchivo(ruta) : contenido.trim();
  if (!ruta && !texto.startsWith('{')) texto = Buffer.from(texto, 'base64').toString('utf8');
  let cuenta;
  try {
    cuenta = JSON.parse(texto);
  } catch {
    throw new Error(`${ruta ? 'El archivo de FCM_CREDENCIALES' : 'FCM_CREDENCIALES_JSON'} no contiene un JSON válido.`);
  }
  if (!cuenta || typeof cuenta !== 'object' || !cuenta.client_email || !cuenta.private_key || !cuenta.project_id) {
    throw new Error('Las credenciales de FCM no son una cuenta de servicio (faltan client_email, private_key o project_id).');
  }
  return cuenta;
}

module.exports = {
  validarCorreo, validarRemitente, autoMigrar, limitesDesdeEntorno, LIMITES_PRODUCCION, validarWompi, saltosProxy, validarFotos,
  credencialesFcm,
};
