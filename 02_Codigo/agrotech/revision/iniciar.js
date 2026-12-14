#!/usr/bin/env node
'use strict';
/**
 * AT-08-001 · Revisión local de AgroTech con un solo comando.
 *
 *   node revision/iniciar.js                       arranca todo, siembra datos ficticios e imprime la URL y las cuentas.
 *                                                  Ctrl+C lo detiene y retira todo lo que creó.
 *   node revision/iniciar.js --comprobar <carpeta> arranca, verifica salud, sesión de los tres roles, web, fotos y pago
 *                                                  simulado, se detiene y escribe <carpeta>/comprobar.json.
 *   node revision/iniciar.js --detener             retira solo un contenedor propio que haya quedado de una ejecución
 *                                                  interrumpida (con la etiqueta agrotech.revision=1).
 *
 * Aislamiento:
 *   - base de datos en un contenedor efímero propio (agrotech-revision-pg): imagen local, --pull never, datos en tmpfs,
 *     --rm, etiqueta agrotech.revision=1, publicado solo en 127.0.0.1:5436 y contraseña aleatoria por ejecución.
 *     Nunca toca agrotech-pg, sus volúmenes ni las bases agrotech_dev, agrotech_test o agrotech_e2e;
 *   - API (127.0.0.1:4100), simulador de pago (127.0.0.1:4101) y web (127.0.0.1:8100) solo en este equipo;
 *   - la API se precarga con aislar-red.cjs y revision/proteccion.cjs: no escucha en la red y no puede conectarse a
 *     nada fuera de este equipo (ni a Wompi ni a Firebase). JWT y secretos son aleatorios y ficticios;
 *   - todo lo temporal (web exportada, fotos, correo, registros) vive en una carpeta temporal propia que se borra al salir.
 */
const { execFileSync, spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { crearSimulador } = require('./simulador-pago');
const { crearServidorWeb } = require('./servidor-web');
const { sembrarRevision } = require('./datos');

const RAIZ = path.resolve(__dirname, '..');
const API_DIR = path.join(RAIZ, 'api');
const APP_DIR = path.join(RAIZ, 'app');
const AISLAR_RED = path.resolve(RAIZ, '../../.orchestration/tasks/AT-02-007/aislar-red.cjs');
const PROTECCION = path.join(__dirname, 'proteccion.cjs');

const CONTENEDOR = 'agrotech-revision-pg';
const IMAGEN = 'postgis/postgis:17-3.5';
const ETIQUETA = 'agrotech.revision';
const BASE = 'agrotech_revision';
const PUERTOS = Object.freeze({ bd: 5436, api: 4100, simulador: 4101, web: 8100 });
const URL_API = `http://127.0.0.1:${PUERTOS.api}`;
const URL_WEB = `http://127.0.0.1:${PUERTOS.web}`;
const URL_SIM = `http://127.0.0.1:${PUERTOS.simulador}`;

// Cuentas ficticias. La contraseña de productores y consumidores es la de api/scripts/sembrar.js.
const CONTRASENA_DEMO = 'cosecha2026';
const ADMIN = { correo: 'admin@demo.agrotech.co', telefono: '3000000009', contrasena: 'moderar2026', nombres: 'Ana', apellidos: 'Vera' };

// Variables del sistema que los procesos hijos necesitan (como e2e/soporte/preparar.js): nada más del terminal pasa.
const DEL_SISTEMA = ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'SYSTEMROOT', 'ComSpec', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR',
  'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'ProgramData', 'ProgramFiles', 'LANG'];
function entornoLimpio(extra) {
  const env = {};
  for (const k of DEL_SISTEMA) if (process.env[k] !== undefined) env[k] = process.env[k];
  return { ...env, EXPO_NO_TELEMETRY: '1', ...extra };
}

const log = (m) => console.log(`[revisión] ${m}`);
const esperar = (ms) => new Promise((r) => { setTimeout(r, ms); });

// ───────────────────────── Docker (solo el contenedor propio) ─────────────────────────

function docker(args, { permitirFallo = false } = {}) {
  try {
    return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (err) {
    if (permitirFallo) return null;
    const detalle = String((err.stderr || err.message || '')).trim().split('\n')[0];
    throw new Error(`docker ${args[0]} falló: ${detalle}`);
  }
}

/** null si no existe; si existe, si tiene la etiqueta de la revisión. */
function contenedorPropio() {
  const etiqueta = docker(['inspect', '--format', `{{index .Config.Labels "${ETIQUETA}"}}`, CONTENEDOR], { permitirFallo: true });
  if (etiqueta === null) return null;
  return { propio: etiqueta === '1' };
}

/** Foto de Docker para comparar antes y después (sin secretos): contenedores y volúmenes. */
/** Lista de contenedores y volúmenes. `disponible` es falso si Docker no respondió: una lista vacía no prueba nada. */
function fotoDocker() {
  const ps = docker(['ps', '-a', '--format', '{{.Names}}\t{{.State}}\t{{.Image}}\t{{.ID}}'], { permitirFallo: true });
  const vol = docker(['volume', 'ls', '--format', '{{.Name}}'], { permitirFallo: true });
  return {
    disponible: ps !== null && vol !== null,
    contenedores: (ps || '').split('\n').filter(Boolean).sort(),
    volumenes: (vol || '').split('\n').filter(Boolean).sort(),
  };
}

async function iniciarBaseDeDatos(contrasena) {
  log(`contenedor ${CONTENEDOR} (${IMAGEN}, tmpfs, 127.0.0.1:${PUERTOS.bd})…`);
  docker(['run', '-d', '--rm', '--pull', 'never', '--name', CONTENEDOR, '--label', `${ETIQUETA}=1`,
    '-e', `POSTGRES_PASSWORD=${contrasena}`, '-p', `127.0.0.1:${PUERTOS.bd}:5432`,
    '--tmpfs', '/var/lib/postgresql/data:rw', IMAGEN]);
  // El servidor definitivo escucha por TCP solo cuando termina la inicialización (la temporal usa solo el socket).
  for (let i = 0; i < 90; i += 1) {
    if (docker(['exec', CONTENEDOR, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'], { permitirFallo: true }) !== null) return;
    await esperar(1000);
  }
  throw new Error('La base de datos de la revisión no respondió en 90 s.');
}

function retirarContenedor() {
  const c = contenedorPropio();
  if (!c) return 'no existía';
  if (!c.propio) return 'existe un contenedor con ese nombre que NO es de la revisión: no se toca';
  docker(['rm', '-f', CONTENEDOR], { permitirFallo: true });
  return contenedorPropio() ? 'no se pudo retirar' : 'retirado';
}

// ───────────────────────── Puertos ─────────────────────────

function alguienEscucha(puerto, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const s = net.connect({ port: puerto, host });
    s.setTimeout(800);
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('timeout', () => { s.destroy(); resolve(false); });
    s.once('error', () => resolve(false));
  });
}

async function puertosOcupados() {
  const ocupados = [];
  for (const [nombre, p] of Object.entries(PUERTOS)) if (await alguienEscucha(p)) ocupados.push(`${nombre} (${p})`);
  return ocupados;
}

async function esperarSalud(ctx, ms = 60_000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (ctx.apiTermino !== undefined) throw new Error(`La API de la revisión terminó al arrancar (código ${ctx.apiTermino}).`);
    try {
      const r = await fetch(`${URL_API}/api/v1/salud`);
      if (r.ok) { const s = await r.json(); if (s.baseDeDatos && s.baseDeDatos.migracion) return s; }
    } catch { /* aún no escucha */ }
    await esperar(1000);
  }
  throw new Error('La API de la revisión no respondió en 60 s.');
}

// ───────────────────────── Arranque y parada ─────────────────────────

async function arrancar() {
  if (!fs.existsSync(AISLAR_RED)) throw new Error(`No se encuentra aislar-red.cjs en ${AISLAR_RED}.`);
  const ocupados = await puertosOcupados();
  if (ocupados.length) throw Object.assign(new Error(`Puertos ocupados: ${ocupados.join(', ')}. Cierre lo que los use y vuelva a intentarlo.`), { sinLimpieza: true });
  const previo = contenedorPropio();
  if (previo && !previo.propio) throw Object.assign(new Error(`Existe un contenedor «${CONTENEDOR}» que no es de la revisión. No se toca: renómbrelo o retírelo usted.`), { sinLimpieza: true });
  if (previo) throw Object.assign(new Error(`Quedó el contenedor de una revisión anterior. Retírelo con: node revision/iniciar.js --detener`), { sinLimpieza: true });

  const ctx = { tmp: fs.mkdtempSync(path.join(os.tmpdir(), 'agrotech-revision-')), api: null, simulador: null, web: null };
  for (const d of ['correo', 'fotos', 'web']) fs.mkdirSync(path.join(ctx.tmp, d));
  const secretos = {
    bd: crypto.randomBytes(18).toString('hex'),
    jwt: crypto.randomBytes(32).toString('hex'),
    eventos: `revision_eventos_${crypto.randomBytes(12).toString('hex')}`,
    integridad: `revision_integridad_${crypto.randomBytes(12).toString('hex')}`,
    llavePublica: 'pub_test_revision_local',
    llavePrivada: `prv_test_revision_${crypto.randomBytes(8).toString('hex')}`,
  };
  ctx.creoContenedor = true;
  try {
    await iniciarBaseDeDatos(secretos.bd);
    const DATABASE_URL = `postgres://postgres:${secretos.bd}@127.0.0.1:${PUERTOS.bd}/${BASE}`;
    const nodo = (args, cwd, extra) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit', env: entornoLimpio(extra) });

    log('base de datos y migraciones…');
    nodo(['scripts/crear-base.js'], API_DIR, { DATABASE_URL });
    nodo(['src/db/migrate.js'], API_DIR, { DATABASE_URL, JWT_SECRETO: secretos.jwt });
    nodo(['scripts/crear-admin.js', '--correo', ADMIN.correo, '--telefono', ADMIN.telefono, '--nombres', ADMIN.nombres,
      '--apellidos', ADMIN.apellidos, '--municipio', 'Pamplona'], API_DIR,
    { DATABASE_URL, JWT_SECRETO: secretos.jwt, ADMIN_CONTRASENA: ADMIN.contrasena, BCRYPT_COSTO: '10' });

    log('exportando la app web contra la API local (tarda uno o dos minutos)…');
    const expoCli = require.resolve('expo/bin/cli', { paths: [APP_DIR] });
    nodo([expoCli, 'export', '--platform', 'web', '--output-dir', path.join(ctx.tmp, 'web')], APP_DIR,
      { EXPO_PUBLIC_API_URL: URL_API, EXPO_OFFLINE: '1' });

    const simulador = await crearSimulador({
      puerto: PUERTOS.simulador, apiUrl: URL_API, llavePublica: secretos.llavePublica, llavePrivada: secretos.llavePrivada,
      secretoIntegridad: secretos.integridad, secretoEventos: secretos.eventos, urlApp: `${URL_WEB}/`, log,
    });
    ctx.simulador = simulador.servidor;
    ctx.decidir = simulador.decidir;

    log('API local…');
    const registro = fs.openSync(path.join(ctx.tmp, 'api.log'), 'a');
    ctx.api = spawn(process.execPath, ['src/server.js'], {
      cwd: API_DIR,
      stdio: ['ignore', registro, registro],
      windowsHide: true,
      env: entornoLimpio({
        NODE_ENV: 'development', HOST: '127.0.0.1', PORT: String(PUERTOS.api), DATABASE_URL,
        // NODE_OPTIONS trata «\» como escape dentro de comillas: las rutas de Windows van con «/» (ERR-42).
        NODE_OPTIONS: `--require "${AISLAR_RED.replace(/\\/g, '/')}" --require "${PROTECCION.replace(/\\/g, '/')}"`, REVISION_PADRE: String(process.pid),
        JWT_SECRETO: secretos.jwt, CORS_ORIGINS: URL_WEB, BCRYPT_COSTO: '10',
        CORREO_DRIVER: 'archivo', CORREO_DIR: path.join(ctx.tmp, 'correo'),
        FOTOS_DRIVER: 'local', FOTOS_DIR: path.join(ctx.tmp, 'fotos'),
        WOMPI_AMBIENTE: 'test', WOMPI_LLAVE_PUBLICA: secretos.llavePublica, WOMPI_SECRETO_INTEGRIDAD: secretos.integridad,
        WOMPI_SECRETO_EVENTOS: secretos.eventos, WOMPI_LLAVE_PRIVADA: secretos.llavePrivada,
        WOMPI_URL_CHECKOUT: `${URL_SIM}/p/`, WOMPI_URL_API: `${URL_SIM}/v1`, WOMPI_URL_RETORNO: '',
        FCM_CREDENCIALES: '',
      }),
    });
    ctx.api.once('exit', (codigo) => { ctx.apiTermino = codigo; });
    await esperarSalud(ctx);

    log('datos ficticios…');
    const { sembrar } = require(path.join(API_DIR, 'scripts', 'sembrar.js'));
    const sembrado = await sembrar({ api: URL_API, log });
    ctx.sembrado = sembrado;
    ctx.extra = await sembrarRevision({ api: URL_API, cuentas: sembrado.cuentas, productos: sembrado.productos, admin: ADMIN, simulador, log });

    ctx.web = await crearServidorWeb({ raiz: path.join(ctx.tmp, 'web'), puerto: PUERTOS.web });
    return ctx;
  } catch (err) {
    mostrarFinalRegistroApi(ctx);
    await detener(ctx);
    throw err;
  }
}

/** Antes de borrar la carpeta temporal, muestra en la consola las últimas líneas del registro de la API (diagnóstico). */
function mostrarFinalRegistroApi(ctx) {
  const archivo = ctx.tmp && path.join(ctx.tmp, 'api.log');
  if (!archivo || !fs.existsSync(archivo)) return;
  const lineas = fs.readFileSync(archivo, 'utf8').split(/\r?\n/).filter(Boolean).slice(-25);
  if (!lineas.length) { log('el registro de la API está vacío'); return; }
  log('últimas líneas del registro de la API:');
  for (const l of lineas) console.log(`  | ${l}`);
}

function cerrarServidor(s) {
  return new Promise((resolve) => {
    if (!s) { resolve(); return; }
    if (typeof s.closeAllConnections === 'function') s.closeAllConnections();
    s.close(() => resolve());
    setTimeout(resolve, 3000).unref();
  });
}

async function detener(ctx) {
  const informe = {};
  await cerrarServidor(ctx.web);
  await cerrarServidor(ctx.simulador);
  if (ctx.api && ctx.apiTermino === undefined) {
    ctx.api.kill();
    for (let i = 0; i < 20 && ctx.apiTermino === undefined; i += 1) await esperar(250);
  }
  informe.api = ctx.api ? (ctx.apiTermino !== undefined ? 'detenida' : 'NO se detuvo') : 'no arrancó';
  informe.contenedor = ctx.creoContenedor ? retirarContenedor() : 'no se creó';
  if (ctx.tmp) {
    // Solo la carpeta temporal propia de esta ejecución (creada con mkdtemp bajo el directorio temporal del sistema).
    const propia = path.dirname(ctx.tmp) === path.resolve(os.tmpdir()) && path.basename(ctx.tmp).startsWith('agrotech-revision-');
    if (propia) fs.rmSync(ctx.tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    informe.temporal = propia && !fs.existsSync(ctx.tmp) ? 'borrada' : 'NO se borró';
  }
  informe.puertosOcupados = await puertosOcupados();
  return informe;
}

function imprimirCuentas() {
  const { PRODUCTORES, CONSUMIDORES } = require(path.join(API_DIR, 'scripts', 'sembrar.js'));
  const filas = [
    ...PRODUCTORES.map((c) => ({ rol: 'Productor', nombre: `${c.nombres} ${c.apellidos}`, correo: `${c.clave}@demo.agrotech.co`, contrasena: CONTRASENA_DEMO })),
    ...CONSUMIDORES.map((c) => ({ rol: 'Consumidor', nombre: `${c.nombres} ${c.apellidos}`, correo: `${c.clave}@demo.agrotech.co`, contrasena: CONTRASENA_DEMO })),
    { rol: 'Administrador', nombre: `${ADMIN.nombres} ${ADMIN.apellidos}`, correo: ADMIN.correo, contrasena: ADMIN.contrasena },
  ];
  console.log('\nCuentas ficticias de la revisión (solo existen en esta base temporal):');
  console.table(filas);
}

// ───────────────────────── Modo --comprobar ─────────────────────────

async function comprobar(carpeta) {
  fs.mkdirSync(carpeta, { recursive: true });
  const antes = fotoDocker();
  const resultado = { fecha: new Date().toISOString(), comprobaciones: [] };
  const anotar = (nombre, ok, detalle) => { resultado.comprobaciones.push({ nombre, ok: Boolean(ok), detalle }); log(`${ok ? 'PASA' : 'FALLA'} · ${nombre} · ${detalle}`); };
  let ctx = null;
  try {
    ctx = await arrancar();
    const json = async (r) => { const t = await r.text(); return t ? JSON.parse(t) : null; };
    const llamar = async (metodo, ruta, { token, cuerpo, cabeceras = {} } = {}) => {
      const r = await fetch(`${URL_API}/api/v1${ruta}`, {
        method: metodo, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...cabeceras },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      return { status: r.status, cuerpo: await json(r) };
    };

    const salud = await llamar('GET', '/salud');
    anotar('salud de la API', salud.status === 200, `HTTP ${salud.status}, migración ${salud.cuerpo && salud.cuerpo.baseDeDatos && salud.cuerpo.baseDeDatos.migracion}`);

    const sesiones = {};
    for (const [rol, correo, clave] of [['PRODUCTOR', 'rosa@demo.agrotech.co', CONTRASENA_DEMO], ['CONSUMIDOR', 'andres@demo.agrotech.co', CONTRASENA_DEMO], ['ADMINISTRADOR', ADMIN.correo, ADMIN.contrasena]]) {
      const r = await llamar('POST', '/auth/sesion', { cuerpo: { identificador: correo, contrasena: clave } });
      sesiones[rol] = r.cuerpo && r.cuerpo.token;
      anotar(`sesión ${rol.toLowerCase()}`, r.status === 200 && r.cuerpo.usuario.rol === rol, `HTTP ${r.status}, rol ${r.cuerpo && r.cuerpo.usuario && r.cuerpo.usuario.rol}`);
    }

    const inicio = await fetch(`${URL_WEB}/`);
    const html = await inicio.text();
    const ruta = await fetch(`${URL_WEB}/consumidor`);
    anotar('app web', inicio.status === 200 && /id="root"/.test(html) && ruta.status === 200 && inicio.headers.get('cross-origin-opener-policy') === 'same-origin',
      `inicio HTTP ${inicio.status}, ruta interna HTTP ${ruta.status}, COOP ${inicio.headers.get('cross-origin-opener-policy')}`);

    const catalogo = await llamar('GET', '/productos', { token: sesiones.CONSUMIDOR });
    const lista = (catalogo.cuerpo && catalogo.cuerpo.productos) || [];
    const conFoto = lista.find((p) => p.fotoUrl);
    const foto = conFoto ? await fetch(conFoto.fotoUrl) : null;
    anotar('catálogo y fotos', lista.length >= 5 && foto && foto.status === 200 && /^image\//.test(foto.headers.get('content-type') || ''),
      `${lista.length} publicaciones visibles; foto HTTP ${foto ? foto.status : 'sin foto'} ${foto ? foto.headers.get('content-type') : ''}`);

    const resumen = await llamar('GET', '/admin/resumen', { token: sesiones.ADMINISTRADOR });
    const r = resumen.cuerpo || {};
    anotar('datos para moderar', resumen.status === 200 && r.reportesAbiertos >= 2 && r.productoresPorVerificar >= 1,
      `reportes abiertos ${r.reportesAbiertos}, productores por verificar ${r.productoresPorVerificar}, pedidos en curso ${r.pedidosEnCurso}`);

    const pagos = (ctx.extra && ctx.extra.pagos) || [];
    anotar('pagos sembrados', ['APROBADO', 'RECHAZADO', 'PENDIENTE'].every((e) => pagos.some((p) => p.estadoPago === e)),
      pagos.map((p) => `${p.pedido}=${p.estadoPago}`).join(', '));

    // Pago simulado de punta a punta por HTTP: la API firma el checkout, el simulador lo valida y envía el evento firmado.
    const papa = lista.find((p) => /Papa/.test(p.nombre));
    for (const [decision, esperado] of [['APPROVED', 'APROBADO'], ['DECLINED', 'RECHAZADO'], ['PENDING', 'PENDIENTE']]) {
      const pedido = await llamar('POST', '/pedidos', {
        token: sesiones.CONSUMIDOR, cabeceras: { 'Idempotency-Key': crypto.randomUUID() },
        cuerpo: { items: [{ idProducto: papa.id, cantidad: 1 }], puntoEntrega: 'Parque principal', franjaEntrega: 'MANANA', metodoPago: 'EN_LINEA' },
      });
      const id = pedido.cuerpo.pedidos[0].id;
      const pago = await llamar('POST', `/pedidos/${id}/pago`, { token: sesiones.CONSUMIDOR });
      const checkout = new URL(pago.cuerpo.urlCheckout);
      const pagina = await fetch(checkout);
      const textoPagina = await pagina.text();
      const forma = new URLSearchParams({ reference: checkout.searchParams.get('reference'), amount: checkout.searchParams.get('amount-in-cents'), redirect: '', estado: decision });
      const decidido = await fetch(`${URL_SIM}/p/decidir`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: forma });
      const textoDecision = await decidido.text();
      // Volver es cerrar la pestaña del pago (botón); el enlace a la app es solo para quien ya la cerró (ERR-45).
      const vuelve = /id="volver"[^>]*>Cerrar y volver a AgroTech</.test(textoDecision) && textoDecision.includes(`href="${URL_WEB}/"`);
      const final = await llamar('GET', `/pedidos/${id}`, { token: sesiones.CONSUMIDOR });
      anotar(`pago simulado ${esperado.toLowerCase()}`,
        checkout.origin === URL_SIM && pagina.status === 200 && /Aprobar el pago/.test(textoPagina) && decidido.status === 200 && vuelve && final.cuerpo.pedido.estadoPago === esperado,
        `checkout en ${checkout.origin}, página HTTP ${pagina.status}, decisión HTTP ${decidido.status}, vuelta a la app (cerrar la pestaña): ${vuelve ? 'sí' : 'NO'}, estado del pago en la API: ${final.cuerpo.pedido.estadoPago}`);
    }

    // Aislamiento: la API no responde desde las direcciones de la red local.
    const lan = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
    const expuestos = [];
    for (const ip of lan) for (const p of [PUERTOS.api, PUERTOS.simulador, PUERTOS.web, PUERTOS.bd]) if (await alguienEscucha(p, ip)) expuestos.push(`${ip}:${p}`);
    anotar('solo en este equipo', expuestos.length === 0, lan.length ? `${lan.length} dirección(es) de red probadas; expuestos: ${expuestos.join(', ') || 'ninguno'}` : 'sin interfaces de red externas');
  } catch (err) {
    anotar('arranque', false, err.message);
  } finally {
    if (ctx) {
      const parada = await detener(ctx);
      anotar('parada limpia', parada.api === 'detenida' && parada.contenedor === 'retirado' && parada.temporal === 'borrada' && parada.puertosOcupados.length === 0,
        `API ${parada.api}; contenedor ${parada.contenedor}; temporal ${parada.temporal}; puertos ocupados: ${parada.puertosOcupados.join(', ') || 'ninguno'}`);
    }
  }
  const despues = fotoDocker();
  const ajenos = (f) => f.contenedores.filter((c) => !c.startsWith(`${CONTENEDOR}\t`));
  const igual = antes.disponible && despues.disponible
    && JSON.stringify(ajenos(antes)) === JSON.stringify(ajenos(despues)) && JSON.stringify(antes.volumenes) === JSON.stringify(despues.volumenes);
  anotar('Docker sin cambios ajenos', igual, !antes.disponible || !despues.disponible
    ? `Docker no respondió (${antes.disponible ? '' : 'antes '}${despues.disponible ? '' : 'después'}): no se puede comparar`
    : `${ajenos(antes).length} contenedores y ${antes.volumenes.length} volúmenes antes; ${ajenos(despues).length} y ${despues.volumenes.length} después`);
  resultado.resultado = resultado.comprobaciones.every((c) => c.ok) ? 'PASA' : 'FALLA';
  fs.writeFileSync(path.join(carpeta, 'comprobar.json'), `${JSON.stringify(resultado, null, 2)}\n`);
  fs.writeFileSync(path.join(carpeta, 'docker_antes_despues.txt'),
    `# Docker antes y después de la revisión local (nombre, estado, imagen, id; volúmenes)\n## ANTES\n${antes.contenedores.join('\n')}\n-- volúmenes: ${antes.volumenes.join(', ') || 'ninguno'}\n## DESPUÉS\n${despues.contenedores.join('\n')}\n-- volúmenes: ${despues.volumenes.join(', ') || 'ninguno'}\n`);
  log(`resultado: ${resultado.resultado} → ${path.join(carpeta, 'comprobar.json')}`);
  return resultado.resultado === 'PASA' ? 0 : 1;
}

/**
 * Si la revisión se cerró sin Ctrl+C (ventana cerrada, proceso terminado), su carpeta temporal queda. --detener retira solo
 * las carpetas «agrotech-revision-*» del directorio temporal del sistema, y solo si ninguna revisión está en marcha (ningún
 * puerto de la revisión escucha): nunca la carpeta de una revisión viva ni nada fuera de ese prefijo.
 */
async function retirarTemporalesHuerfanas() {
  const ocupados = await puertosOcupados();
  if (ocupados.length) return `no se tocan: hay una revisión en marcha (${ocupados.join(', ')})`;
  const base = path.resolve(os.tmpdir());
  const huerfanas = fs.readdirSync(base, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name.startsWith('agrotech-revision-'))
    .map((e) => path.join(base, e.name));
  for (const d of huerfanas) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  const quedan = huerfanas.filter((d) => fs.existsSync(d));
  if (!huerfanas.length) return 'ninguna';
  return quedan.length ? `no se pudieron borrar: ${quedan.join(', ')}` : `${huerfanas.length} retirada(s)`;
}

// ───────────────────────── Principal ─────────────────────────

async function principal(argv) {
  if (argv.includes('--detener')) {
    const estado = retirarContenedor();
    log(`contenedor ${CONTENEDOR}: ${estado}`);
    log(`carpetas temporales: ${await retirarTemporalesHuerfanas()}`);
    return estado.startsWith('existe') ? 2 : 0;
  }
  const i = argv.indexOf('--comprobar');
  if (i >= 0) {
    if (!argv[i + 1]) { console.error('Indique la carpeta: --comprobar <carpeta>'); return 2; }
    return comprobar(path.resolve(argv[i + 1]));
  }

  const ctx = await arrancar();
  let deteniendo = false;
  const salir = async (senal) => {
    if (deteniendo) return;
    deteniendo = true;
    log(`${senal}: deteniendo API, web, simulador y contenedor…`);
    const parada = await detener(ctx);
    log(`API ${parada.api}; contenedor ${parada.contenedor}; temporal ${parada.temporal}; puertos ocupados: ${parada.puertosOcupados.join(', ') || 'ninguno'}`);
    process.exit(parada.puertosOcupados.length ? 1 : 0);
  };
  for (const s of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(s, () => { salir(s); });
  ctx.api.once('exit', () => { if (!deteniendo) { log('la API se detuvo sola; se retira todo.'); salir('API detenida'); } });

  imprimirCuentas();
  console.log(`\nAbra ${URL_WEB} en el navegador (vista de teléfono: herramientas de desarrollo, 412 px).`);
  console.log(`Pago simulado en ${URL_SIM}: no es Wompi y no cobra dinero.`);
  console.log('Pulse Ctrl+C para detener y retirar todo.\n');
  return null;
}

if (require.main === module) {
  principal(process.argv.slice(2))
    .then((codigo) => { if (codigo !== null) process.exit(codigo); })
    .catch((err) => { console.error(`[revisión] ${err.message}`); process.exit(err.sinLimpieza ? 2 : 1); });
}

module.exports = { PUERTOS, CONTENEDOR, ADMIN, CONTRASENA_DEMO };
