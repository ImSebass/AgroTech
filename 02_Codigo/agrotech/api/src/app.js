'use strict';

const express = require('express');
const { apiRoutes } = require('./routes');
const { notFound, errorHandler } = require('./middleware/error-handler');
const { cors } = require('./middleware/cors');
const config = require('./config/env');
const { crearAlmacenFotos } = require('./almacenamiento');
const { limitar } = require('./middleware/limitar');

// B-10: 180 días. Sin includeSubDomains: el dominio puede ser un subdominio compartido del alojamiento.
const HSTS = 'max-age=15552000';

/**
 * Crea la aplicación Express sin abrir el puerto, para poder probarla con supertest.
 * @param {{ pool: import('pg').Pool, almacenFotos?: object, trustProxy?: number, hsts?: boolean }} deps dependencias
 *   inyectadas; trustProxy y hsts sustituyen a los de la configuración en las pruebas.
 */
function createApp(deps) {
  const almacenFotos = deps.almacenFotos || crearAlmacenFotos(config.fotos);
  const app = express();
  app.disable('x-powered-by');
  // O-6: número de proxies de confianza (TRUST_PROXY, por defecto 1: el balanceador del alojamiento).
  app.set('trust proxy', deps.trustProxy !== undefined ? deps.trustProxy : config.trustProxy);
  const hsts = deps.hsts !== undefined ? deps.hsts : config.hsts;

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      ...(hsts ? { 'Strict-Transport-Security': HSTS } : {}),
    });
    next();
  });
  app.use(cors(config.corsOrigins, { redLocal: config.env === 'development' }));
  app.use(express.json({ limit: '1mb' }));

  // Fotos del driver local: nombres únicos por publicación, se pueden guardar en caché mucho tiempo.
  // Con S3 la app las descarga directo del bucket y la API no las sirve.
  if (almacenFotos.tipo === 'local') {
    app.use('/fotos', express.static(almacenFotos.dir, { immutable: true, maxAge: '30d', index: false }));
  }
  // SEG-03: límites por IP. Las pruebas pueden inyectar los suyos (deps.limites); null los desactiva.
  const limites = deps.limites !== undefined ? deps.limites : config.limites;
  const api = apiRoutes({ ...deps, almacenFotos, limites });
  app.use('/api/v1', limitar(limites && limites.general, { nombre: 'general' }), api);
  app.locals.servicios = api.servicios;   // la tarea programada de server.js usa pedidosService

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
