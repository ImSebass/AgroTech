'use strict';

// O-7 (AT-11-001): entorno de producción completo y ficticio para las pruebas de arranque. Ningún valor es real: llaves
// de Wompi con prefijo de Sandbox inventadas, un SMTP local que no se usa al arrancar y un bucket compatible con S3 al
// que no se conecta. Todas las variables que lee config/env.js se fijan aquí (vacías si no aplican): así el api/.env del
// equipo, que dotenv no sobrescribe, no altera el resultado.
const path = require('node:path');

const API = path.resolve(__dirname, '../..');

const VARIABLES = [
  'NODE_ENV', 'PORT', 'HOST', 'TRUST_PROXY', 'KEEPALIVE_MS', 'DATABASE_URL', 'DATABASE_URL_TEST', 'DB_POOL_MAX', 'CORS_ORIGINS',
  'JWT_SECRETO', 'JWT_EXPIRA_EN', 'BCRYPT_COSTO', 'AVISO_PRIVACIDAD_VERSION',
  'FOTOS_DRIVER', 'FOTOS_S3_BUCKET', 'FOTOS_S3_ENDPOINT', 'FOTOS_S3_REGION', 'AWS_REGION', 'FOTOS_DIR', 'FOTOS_URL_BASE',
  'WOMPI_LLAVE_PUBLICA', 'WOMPI_SECRETO_INTEGRIDAD', 'WOMPI_SECRETO_EVENTOS', 'WOMPI_AMBIENTE', 'WOMPI_URL_CHECKOUT',
  'WOMPI_URL_RETORNO', 'WOMPI_RETORNO_APP', 'WOMPI_SEGUNDOS_ENTRE_CONSULTAS', 'WOMPI_LLAVE_PRIVADA', 'WOMPI_URL_API',
  'WOMPI_MINUTOS_VIGENCIA', 'WOMPI_TOLERANCIA_EVENTO_SEG',
  'CORREO_DRIVER', 'CORREO_DIR', 'CORREO_REMITENTE', 'CORREO_SMTP_URL', 'CORREO_API_KEY', 'FCM_CREDENCIALES', 'FCM_CREDENCIALES_JSON',
  'HORAS_CANCELACION', 'MIGRATIONS_DIR', 'AUTO_MIGRAR', 'LIMITES_ACTIVOS', 'LIMITE_GENERAL', 'LIMITE_AUTENTICACION',
  'LIMITE_PAGOS_EVENTOS', 'LIMITE_PAGOS_VERIFICAR', 'LIMITE_DISPOSITIVOS_BAJA',
];

const COMPLETO = Object.freeze({
  NODE_ENV: 'production',
  HOST: '127.0.0.1',
  DATABASE_URL: 'postgres://ficticio:ficticio@127.0.0.1:1/agrotech_ficticia',
  JWT_SECRETO: 'secreto-ficticio-de-la-prueba-de-arranque-en-produccion',
  CORREO_DRIVER: 'smtp',
  CORREO_SMTP_URL: 'smtp://127.0.0.1:2525',
  CORREO_REMITENTE: 'AgroTech <avisos@ejemplo.org>',
  WOMPI_AMBIENTE: 'test',
  WOMPI_LLAVE_PUBLICA: 'pub_test_ficticia',
  WOMPI_LLAVE_PRIVADA: 'prv_test_ficticia',
  WOMPI_SECRETO_INTEGRIDAD: 'test_integrity_ficticio',
  WOMPI_SECRETO_EVENTOS: 'test_events_ficticio',
  WOMPI_URL_RETORNO: 'https://api.ejemplo.org/api/v1/pagos/retorno',
  FOTOS_DRIVER: 's3',
  FOTOS_S3_BUCKET: 'agrotech-fotos',
  FOTOS_S3_ENDPOINT: 'https://cuenta-ficticia.r2.cloudflarestorage.com',
  FOTOS_URL_BASE: 'https://fotos.ejemplo.org',
});

/** Entorno del proceso hijo: solo lo imprescindible del sistema (y NODE_OPTIONS, que aísla la red en las pruebas). */
function entornoProduccion(cambios = {}) {
  const sistema = Object.fromEntries(Object.entries(process.env)
    .filter(([k]) => /^(path|systemroot|windir|temp|tmp|comspec|node_options)$/i.test(k)));
  const vacias = Object.fromEntries(VARIABLES.map((v) => [v, '']));
  return { ...sistema, ...vacias, ...COMPLETO, ...cambios };
}

module.exports = { API, entornoProduccion };
