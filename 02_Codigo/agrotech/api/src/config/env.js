'use strict';

const path = require('node:path');
const {
  validarCorreo, validarRemitente, autoMigrar, limitesDesdeEntorno, validarWompi, saltosProxy, validarFotos,
} = require('./politicas');
const { urlApiPorAmbiente } = require('../modules/pagos/wompi');

if (process.env.AGROTECH_REVISION_LOCAL !== '1' && process.env.AGROTECH_NO_DOTENV !== '1') {
  require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const isTest = NODE_ENV === 'test';

function required(name, value) {
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name}. Revise api/.env (ver .env.example).`);
  }
  return value;
}

function secreto(name, value) {
  required(name, value);
  if (value.length < 32) throw new Error(`La variable ${name} debe tener al menos 32 caracteres.`);
  return value;
}

function toInt(name, value, fallback) {
  if (value === undefined || value === '') return fallback;
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n) || n <= 0) throw new Error(`La variable ${name} debe ser un entero positivo.`);
  return n;
}

function unoDe(name, value, permitidos) {
  if (!permitidos.includes(value)) throw new Error(`La variable ${name} debe ser una de: ${permitidos.join(', ')}.`);
  return value;
}

const WOMPI_AMBIENTE = unoDe('WOMPI_AMBIENTE', process.env.WOMPI_AMBIENTE || 'test', ['test', 'prod']);

const config = Object.freeze({
  env: NODE_ENV,
  isTest,
  port: toInt('PORT', process.env.PORT, 3000),
  // Interfaz de escucha. Sin valor, todas (el teléfono de desarrollo entra por la Wi-Fi; en AWS, el balanceador).
  // Las pruebas de sistema usan 127.0.0.1: su secreto JWT es público y no deben quedar a la vista de la red local.
  host: process.env.HOST || undefined,
  // O-6: proxies de confianza delante de la API (0 = ninguno, 1 = el balanceador del alojamiento).
  trustProxy: saltosProxy(process.env.TRUST_PROXY),
  // O-5: el servidor mantiene las conexiones inactivas más que el proxy (60 s en la mayoría), para evitar ECONNRESET.
  keepAliveMs: toInt('KEEPALIVE_MS', process.env.KEEPALIVE_MS, 65_000),
  // B-10: HSTS solo en producción (el HTTPS lo termina el proxy del alojamiento).
  hsts: NODE_ENV === 'production',
  databaseUrl: isTest
    ? required('DATABASE_URL_TEST', process.env.DATABASE_URL_TEST)
    : required('DATABASE_URL', process.env.DATABASE_URL),
  dbPoolMax: toInt('DB_POOL_MAX', process.env.DB_POOL_MAX, 10),
  // Orígenes permitidos para la vista web de desarrollo (la app Android no usa CORS).
  corsOrigins: (process.env.CORS_ORIGINS || (NODE_ENV === 'development' ? 'http://localhost:8081' : ''))
    .split(',').map((o) => o.trim()).filter(Boolean),
  auth: Object.freeze({
    // En pruebas se usa un secreto fijo; en desarrollo y producción es obligatorio (≥ 32 caracteres).
    jwtSecreto: isTest
      ? (process.env.JWT_SECRETO || 'secreto-exclusivo-de-pruebas-automaticas-agrotech')
      : secreto('JWT_SECRETO', process.env.JWT_SECRETO),
    jwtExpiraEn: process.env.JWT_EXPIRA_EN || '7d',
    bcryptCosto: toInt('BCRYPT_COSTO', process.env.BCRYPT_COSTO, isTest ? 4 : 12),
    intentosMaximos: 5, // CU-21 A1
    minutosBloqueo: 15, // CU-21 A1
    versionAvisoPrivacidad: process.env.AVISO_PRIVACIDAD_VERSION || '1.0',
  }),
  fotos: Object.freeze({
    // "local" (desarrollo y pruebas) o "s3" (Amazon S3 o compatible, AGRO-16). Misma interfaz en ambos drivers.
    driver: unoDe('FOTOS_DRIVER', process.env.FOTOS_DRIVER || 'local', ['local', 's3']),
    s3Bucket: process.env.FOTOS_S3_BUCKET || '',
    // AT-11-001: servicio compatible con S3 (p. ej. Cloudflare R2: https://<cuenta>.r2.cloudflarestorage.com, región "auto").
    // Vacío = Amazon S3. Las credenciales las lee el SDK de AWS_ACCESS_KEY_ID y AWS_SECRET_ACCESS_KEY (o del rol en EC2).
    s3Endpoint: (process.env.FOTOS_S3_ENDPOINT || '').replace(/\/$/, ''),
    s3Region: process.env.FOTOS_S3_REGION || process.env.AWS_REGION || (process.env.FOTOS_S3_ENDPOINT ? 'auto' : 'us-east-1'),
    dir: process.env.FOTOS_DIR
      ? path.resolve(process.env.FOTOS_DIR)
      : path.resolve(__dirname, isTest ? '../../tmp/fotos-pruebas' : '../../uploads'),
    // URL pública base; si está vacía se arma con el host de la petición (útil con la IP de la LAN).
    urlBase: (process.env.FOTOS_URL_BASE || '').replace(/\/$/, ''),
    maxBytes: 300 * 1024, // RNF-09: foto comprimida ≤ 300 KB
    maxBytesMiniatura: 40 * 1024, // 20 miniaturas ≈ 400 KB → primera página ≤ 500 KB (RNF-09)
  }),
  wompi: Object.freeze({
    // ADR-001. En pruebas automáticas se usan valores ficticios; en desarrollo y AWS van en api/.env.
    llavePublica: process.env.WOMPI_LLAVE_PUBLICA || (isTest ? 'pub_test_agrotech_pruebas' : ''),
    secretoIntegridad: process.env.WOMPI_SECRETO_INTEGRIDAD || (isTest ? 'test_integrity_agrotech_pruebas' : ''),
    secretoEventos: process.env.WOMPI_SECRETO_EVENTOS || (isTest ? 'test_events_agrotech_pruebas' : ''),
    ambiente: WOMPI_AMBIENTE,                                         // "test" = sandbox, "prod" = producción
    urlCheckout: process.env.WOMPI_URL_CHECKOUT || 'https://checkout.wompi.co/p/',
    urlRetorno: process.env.WOMPI_URL_RETORNO || '',                 // p. ej. https://api.agrotech.co/api/v1/pagos/retorno
    // A dónde redirige /pagos/retorno: la ruta de la app src/app/consumidor/pago.js (AT-05-001).
    retornoApp: process.env.WOMPI_RETORNO_APP || 'agrotech://consumidor/pago',
    // Pausa mínima entre consultas activas a Wompi del mismo pedido (AT-05-001).
    segundosEntreConsultas: Number(process.env.WOMPI_SEGUNDOS_ENTRE_CONSULTAS || 10),
    // AT-05-001: consulta activa (GET /transactions/{id}) con la llave privada, solo desde el backend. Vacía = sin consulta.
    llavePrivada: process.env.WOMPI_LLAVE_PRIVADA || '',
    urlApi: process.env.WOMPI_URL_API || urlApiPorAmbiente(WOMPI_AMBIENTE),
    // Vigencia del checkout (expiration-time) y tolerancia de antigüedad de los eventos (Wompi reintenta hasta 24 h).
    minutosVigencia: toInt('WOMPI_MINUTOS_VIGENCIA', process.env.WOMPI_MINUTOS_VIGENCIA, 30),
    toleranciaEventoSeg: toInt('WOMPI_TOLERANCIA_EVENTO_SEG', process.env.WOMPI_TOLERANCIA_EVENTO_SEG, 26 * 3600),
  }),
  // CU-08, CU-18, CU-20: correo saliente. "memoria" en pruebas automáticas; "consola" en desarrollo.
  correo: Object.freeze({
    driver: unoDe('CORREO_DRIVER', process.env.CORREO_DRIVER || (isTest ? 'memoria' : 'consola'), ['consola', 'archivo', 'memoria', 'smtp', 'resend']),
    dir: process.env.CORREO_DIR ? path.resolve(process.env.CORREO_DIR) : '',
    remitente: process.env.CORREO_REMITENTE || 'AgroTech <no-responder@agrotech.co>',
    smtpUrl: process.env.CORREO_SMTP_URL || '',
    // AT-11-001: llave de la API HTTPS de Resend (CORREO_DRIVER=resend). Secreta: solo en el alojamiento.
    apiKey: process.env.CORREO_API_KEY || '',
  }),
  // CU-08: vigencia del código de recuperación y número de intentos.
  recuperacion: Object.freeze({ minutosVigencia: 15, intentosMaximos: 3, segundosEntreEnvios: 60 }),
  // RF-16a: cuenta de servicio de Firebase (FCM HTTP v1): ruta a un archivo secreto o su contenido (JSON o base64).
  // Sin ninguna, los avisos push quedan desactivados.
  fcmCredenciales: process.env.FCM_CREDENCIALES || '',
  fcmCredencialesJson: process.env.FCM_CREDENCIALES_JSON || '',
  horasCancelacionAutomatica: toInt('HORAS_CANCELACION', process.env.HORAS_CANCELACION, 48),
  migrationsDir: process.env.MIGRATIONS_DIR
    ? path.resolve(process.env.MIGRATIONS_DIR)
    : path.resolve(__dirname, '../../../db/migrations'),
  // R-03: migraciones al arrancar (por defecto, no en producción).
  autoMigrar: autoMigrar({ entorno: NODE_ENV, valor: process.env.AUTO_MIGRAR }),
  // SEG-03: límites de peticiones por IP; null = desactivados (pruebas automáticas).
  limites: limitesDesdeEntorno({ entorno: NODE_ENV, variables: process.env }),
});

// SEG-07: en producción el arranque falla si el correo no puede salir.
validarCorreo({
  entorno: NODE_ENV, driver: config.correo.driver, smtpUrl: config.correo.smtpUrl, apiKey: config.correo.apiKey,
});
// AT-11-001: en producción el remitente se declara (el valor por defecto es de un dominio ajeno).
validarRemitente({ entorno: NODE_ENV, remitente: process.env.CORREO_REMITENTE });
// AT-05-002: en producción los pagos en línea necesitan su configuración completa y del mismo ambiente.
validarWompi({ entorno: NODE_ENV, wompi: config.wompi });
// AT-11-001: en producción, fotos en un disco persistente declarado o en S3 o compatible con URL pública https.
validarFotos({ entorno: NODE_ENV, fotos: config.fotos, dirDeclarado: Boolean(process.env.FOTOS_DIR) });

module.exports = config;
