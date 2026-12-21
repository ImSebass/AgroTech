'use strict';

const http = require('node:http');
const os = require('node:os');
const config = require('./config/env');
const { pool } = require('./db/pool');
const { migrate, pendientes } = require('./db/migrate');
const { createApp } = require('./app');
const { createServidorTiempoReal } = require('./tiempo-real/servidorWs');

const iaDemo = config.env === 'development' && process.env.AGROTECH_REVISION_LOCAL === '1'
  && process.env.AGROTECH_REVISION_IA_REAL === '1' && process.env.AGROTECH_AI_ENABLED === 'true'
  && process.env.AGROTECH_AI_MODE === 'cloudflare';
let opcionesIA;
if (iaDemo) {
  const { credencialesDemo } = require('./config/ia-demo');
  const { configuracionIA } = require('./modules/asistencia/proveedores');
  const { solicitarWorkersAI } = require('../../revision/proteccion.cjs');
  const credenciales = credencialesDemo();
  if (!credenciales.CLOUDFLARE_API_TOKEN) {
    console.warn('[ia] Configure api/.env.ia.local. Continúan disponibles las opciones de publicación manual.');
  }
  opcionesIA = {
    configIA: configuracionIA({ ...process.env, ...credenciales }, { revisionAutorizada: true }),
    transporteIA: solicitarWorkersAI,
  };
}
const app = createApp({ pool, ...opcionesIA });
// Servidor HTTP propio: el servidor WebSocket (chat y eventos de pedido) se monta sobre él, en /ws.
const server = http.createServer(app);
// O-5: las conexiones inactivas duran más en la API que en el proxy, para que sea el proxy quien las cierre.
server.keepAliveTimeout = config.keepAliveMs;
server.headersTimeout = config.keepAliveMs + 1000;
const { eventos, tokens } = app.locals.servicios;
const tiempoReal = createServidorTiempoReal({ server, pool, tokens, eventos, saltosProxy: config.trustProxy });

/** Direcciones IPv4 de la red local: las que debe usar el teléfono (localhost solo sirve en el mismo computador). */
function direccionesLan() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
}

/**
 * Al arrancar: comprueba la base de datos y aplica las migraciones pendientes.
 * Sin esto, una base de datos de una versión anterior (p. ej. sin la 006) hace fallar el inicio de sesión.
 * R-03: activo por defecto fuera de producción; en producción solo con AUTO_MIGRAR=true (migra en el despliegue, RUNBOOK).
 */
async function prepararBaseDeDatos() {
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    const destino = (() => { try { const u = new URL(config.databaseUrl); return `${u.hostname}:${u.port || 5432}/${u.pathname.slice(1)}`; } catch { return 'DATABASE_URL'; } })();
    console.error(`[db] NO se pudo conectar a PostgreSQL en ${destino}: ${err.message}`);
    console.error('[db] Encienda PostgreSQL (o el contenedor de Docker) y revise DATABASE_URL en api/.env. Reintento en 10 s…');
    setTimeout(prepararBaseDeDatos, 10_000).unref();
    return;
  }
  try {
    const faltan = await pendientes();
    if (!faltan.length) return console.log('[db] conectada y al día');
    if (!config.autoMigrar) {
      return console.error(`[db] Faltan migraciones (${faltan.join(', ')}). Ejecute: npm run migrate`);
    }
    await migrate({ log: (m) => console.log(m) });
  } catch (err) {
    console.error(`[db] Error al migrar: ${err.message}`);
  }
}

server.listen(config.port, config.host, () => {
  console.log(`[api] AgroTech escuchando en http://${config.host || 'localhost'}:${config.port}/api/v1 (${config.env})`);
  if (process.send && process.env.AGROTECH_REVISION_LOCAL === '1') {
    process.send({ tipo: 'estado-ia', ...app.locals.servicios.estadoIA });
  }
  if (!config.host) for (const ip of direccionesLan()) console.log(`[api] desde el teléfono (misma red Wi-Fi): http://${ip}:${config.port}`);
  prepararBaseDeDatos();
});

// Tarea programada (CU-13 A3): cada hora cancela los pedidos pendientes sin respuesta y restituye el inventario.
// Además depura los registros de operaciones de sincronización con más de 30 días (CU-17).
const { pedidosService, syncService, notificacionesService, privacidadService } = app.locals.servicios;
async function tareasHorarias() {
  try {
    const ids = await pedidosService.cancelarVencidos({ horas: config.horasCancelacionAutomatica });
    if (ids.length) console.log(`[tareas] ${ids.length} pedido(s) cancelado(s) por falta de respuesta`);
  } catch (err) {
    console.error('[tareas] error al cancelar pedidos vencidos:', err.message);
  }
  try {
    // CU-20 A1: supresiones aplazadas cuyos pedidos ya terminaron.
    const completadas = await privacidadService.procesarAplazadas();
    if (completadas.length) console.log(`[tareas] ${completadas.length} solicitud(es) de supresión completada(s)`);
  } catch (err) {
    console.error('[tareas] error al procesar supresiones aplazadas:', err.message);
  }
  try {
    await syncService.depurar({ dias: 30 });
  } catch (err) {
    console.error('[tareas] error al depurar operaciones de sincronización:', err.message);
  }
}
const tarea = setInterval(tareasHorarias, 60 * 60 * 1000);
tarea.unref();
setTimeout(tareasHorarias, 60 * 1000).unref();

// RF-16a / CU-04 A4: cada minuto se reintentan los avisos push que no salieron.
const tareaPush = setInterval(() => {
  notificacionesService.procesarPendientes().catch((err) => console.error('[push] reintentos:', err.message));
}, 60 * 1000);
tareaPush.unref();

function shutdown(signal) {
  console.log(`[api] ${signal} recibido: cerrando conexiones…`);
  clearInterval(tarea);
  clearInterval(tareaPush);
  tiempoReal.cerrar();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
