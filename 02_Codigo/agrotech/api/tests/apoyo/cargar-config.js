'use strict';

// O-7: carga la configuración en un proceso aparte e informa el resultado (sin valores de las variables).
try {
  const c = require('../../src/config/env');
  process.stdout.write(JSON.stringify({ ok: true, env: c.env, fotos: c.fotos.driver, trustProxy: c.trustProxy, hsts: c.hsts }));
} catch (err) {
  process.stdout.write(JSON.stringify({ ok: false, error: err.message }));
}
