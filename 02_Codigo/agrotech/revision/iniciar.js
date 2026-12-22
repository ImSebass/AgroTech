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
 *
 * AT-15-002 · Demostración con Expo Go en el teléfono (misma red Wi-Fi):
 *   node revision/iniciar.js --expo-go [--ip <IP privada>]              arranca Expo Go con datos guardados.
 *   node revision/iniciar.js --expo-go --comprobar <carpeta>            comprueba todo desde la IP de la red y se detiene.
 *   - la IP privada del equipo se detecta en cada arranque (10/8, 172.16/12, 192.168/16; sin adaptadores virtuales);
 *   - API y simulador escuchan SOLO en esa IP (no en todas las interfaces); la base sigue en 127.0.0.1 y no se expone;
 *   - la API conserva proteccion.cjs (sin salida a Internet) y deja de usar aislar-red.cjs, que la obligaría a 127.0.0.1;
 *   - Expo (Metro) en el puerto 8081 con --go --lan y EXPO_PUBLIC_API_URL apuntando a la API en esa IP;
 *   - el pago simulado vuelve a la API (/pagos/retorno), que redirige a exp://<IP>:8081/--/consumidor/pago.
 */
const { execFileSync, spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { crearSimulador } = require('./simulador-pago');
const { crearServidorWeb } = require('./servidor-web');
const { sembrarRevision } = require('./datos');
const { prepararDatos, borrarDatos } = require('./datos-demo.cjs');
const { SQL_CUENTAS, tablasCuentas, imprimirCuentas } = require('./cuentas-locales.cjs');
const { verificarMigraciones } = require('./esquema-demo.cjs');

const RAIZ = path.resolve(__dirname, '..');
const API_DIR = path.join(RAIZ, 'api');
const APP_DIR = path.join(RAIZ, 'app');
const AISLAR_RED = path.join(__dirname, 'aislar-red.cjs');
const PROTECCION = path.join(__dirname, 'proteccion.cjs');

/**
 * Construye NODE_OPTIONS para precargar la protección de la API.
 * - Revisión web: aislar-red.cjs (fuerza 127.0.0.1) + proteccion.cjs (bloquea salidas a red externa).
 * - Modo --expo-go: solo proteccion.cjs (la API escucha únicamente en la IP privada elegida y sigue sin salida a Internet).
 * Las rutas de Windows usan «/» porque NODE_OPTIONS interpreta «\» como escape dentro de comillas (ERR-42).
 */
function nodeOptionsApi({ expoGo = false } = {}) {
  const proteccion = PROTECCION.replace(/\\/g, '/');
  if (expoGo) return `--require "${proteccion}"`;
  const aislar = AISLAR_RED.replace(/\\/g, '/');
  return `--require "${aislar}" --require "${proteccion}"`;
}

const CONTENEDOR = 'agrotech-revision-pg';
const DATOS_HISTORICOS = { directorio: path.join(__dirname, '.datos-demo'), volumen: 'agrotech-revision-datos' };
const DATOS_PRINCIPALES = {
  directorio: path.join(DATOS_HISTORICOS.directorio, 'principal'),
  volumen: 'agrotech-principal-datos',
  origen: DATOS_HISTORICOS,
  requiereActivacion: true,
};
let contenedor = CONTENEDOR;
let persistencia = null;
let modoComprobacion = false;
const IMAGEN = 'postgis/postgis:17-3.5';
const ETIQUETA = 'agrotech.revision';
const BASE = 'agrotech_revision';
const PUERTOS = { bd: 5436, api: 4100, simulador: 4101, web: 8100 };
let PUERTO_METRO = 8081;
// Con --expo-go, API y simulador pasan a la IP privada (usarRed); la web y la base siguen en 127.0.0.1.
let HOST_SERVICIOS = '127.0.0.1';
let EXPO_GO = false;
let IA_SIMULADA = false;
let IA_REAL = false;
let PRUEBA_UNA_IMAGEN = false;
const PREFIJO_TEMPORAL = 'agrotech-revision-';
const PREFIJO_TEMPORAL_IA = 'agrotech-revision-ia-';
let URL_API = `http://127.0.0.1:${PUERTOS.api}`;
let URL_WEB = `http://127.0.0.1:${PUERTOS.web}`;
let URL_SIM = `http://127.0.0.1:${PUERTOS.simulador}`;

// ───────────────────────── Red local (Expo Go) ─────────────────────────

// Los nombres anclados con ^ son los de Linux: puentes y pares de Docker, máquinas virtuales y túneles.
const VIRTUALES = /vEthernet|WSL|Hyper-V|VirtualBox|VMware|Docker|Loopback|Bluetooth|Tailscale|ZeroTier|Hamachi|VPN|TAP-|Npcap|^(br-|veth|virbr|vboxnet|vmnet|lxc|cni|podman|tun|tap|wg|zt)/i;
const PREFERIDAS = /Wi-?Fi|WLAN|Wireless|Inal[aá]mbrica|^wl/i;

function esIpPrivada(ip) {
  const p = String(ip).split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return p[0] === 10 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168);
}

/** IPv4 privadas de este equipo, sin adaptadores virtuales; primero la Wi-Fi. */
function ipsPrivadas(interfaces = os.networkInterfaces()) {
  const lista = [];
  for (const [nombre, dirs] of Object.entries(interfaces)) {
    for (const d of dirs || []) {
      if (d.family !== 'IPv4' && d.family !== 4) continue;
      if (d.internal || !esIpPrivada(d.address)) continue;
      lista.push({ nombre, ip: d.address, virtual: VIRTUALES.test(nombre), wifi: PREFERIDAS.test(nombre) });
    }
  }
  return lista.filter((c) => !c.virtual).sort((a, b) => Number(b.wifi) - Number(a.wifi));
}

/** IP para el teléfono: la indicada con --ip (debe ser privada y de este equipo) o la detectada. */
function elegirIp(pedida, interfaces) {
  const candidatas = ipsPrivadas(interfaces);
  if (pedida) {
    if (!esIpPrivada(pedida)) throw Object.assign(new Error(`--ip ${pedida} no es una dirección privada (10.x, 172.16-31.x o 192.168.x).`), { sinLimpieza: true });
    const todas = Object.values(interfaces || os.networkInterfaces()).flat().filter(Boolean).map((d) => d.address);
    if (!todas.includes(pedida)) throw Object.assign(new Error(`--ip ${pedida} no pertenece a este equipo.`), { sinLimpieza: true });
    return { ip: pedida, nombre: 'indicada con --ip', candidatas };
  }
  if (!candidatas.length) {
    throw Object.assign(new Error('No hay una red privada activa (Wi-Fi o cable). Conecte el equipo a la misma Wi-Fi que el teléfono.'), { sinLimpieza: true });
  }
  return { ...candidatas[0], candidatas };
}

function usarRed(ip) {
  EXPO_GO = true;
  HOST_SERVICIOS = ip;
  URL_API = `http://${ip}:${PUERTOS.api}`;
  URL_SIM = `http://${ip}:${PUERTOS.simulador}`;
}

const urlExpo = () => `exp://${HOST_SERVICIOS}:${PUERTO_METRO}`;

// Cuentas ficticias. La contraseña de productores y consumidores es la de api/scripts/sembrar.js.
const CONTRASENA_DEMO = 'cosecha2026';
const ADMIN = { correo: 'admin@agrotech-demo.test', telefono: '3000000009', contrasena: 'moderar2026', nombres: 'Ana', apellidos: 'Vera' };

// Variables del sistema que los procesos hijos necesitan (como e2e/soporte/preparar.js): nada más del terminal pasa.
const DEL_SISTEMA = ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'SYSTEMROOT', 'ComSpec', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR',
  'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'ProgramData', 'ProgramFiles', 'LANG'];
function entornoLimpio(extra) {
  const env = {};
  for (const k of DEL_SISTEMA) if (process.env[k] !== undefined) env[k] = process.env[k];
  return { ...env, EXPO_NO_TELEMETRY: '1', EXPO_NO_DOTENV: '1', AGROTECH_REVISION_LOCAL: '1', ...extra };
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
  const etiqueta = docker(['inspect', '--format', `{{index .Config.Labels "${ETIQUETA}"}}`, contenedor], { permitirFallo: true });
  if (etiqueta === null) return null;
  const persistent = docker(['inspect', '--format', '{{index .Config.Labels "agrotech.revision.persistente"}}', contenedor], { permitirFallo: true });
  return { propio: etiqueta === '1', persistente: persistent === '1' };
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

function consultarBase(sql) {
  return docker(['exec', contenedor, 'psql', '-X', '-tA', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', BASE, '-c', sql]);
}
function contarDatos() {
  return consultarBase('SELECT (SELECT count(*) FROM usuario), (SELECT count(*) FROM producto), (SELECT count(*) FROM pedido)');
}

async function iniciarBaseDeDatos(ctx, contrasena, montaje = ['--tmpfs', '/var/lib/postgresql/data:rw']) {
  log('contenedor ' + contenedor + ' (' + IMAGEN + ', PostgreSQL en 127.0.0.1:' + PUERTOS.bd + ')…');
  docker(['run', '-d', '--rm', '--pull', 'never', '--name', contenedor, '--label', ETIQUETA + '=1',
    ...(persistencia ? ['--label', 'agrotech.revision.persistente=1'] : []),
    '-e', 'POSTGRES_PASSWORD=' + contrasena, '-p', '127.0.0.1:' + PUERTOS.bd + ':5432', ...montaje, IMAGEN]);
  ctx.creoContenedor = true;
  // El servidor definitivo escucha por TCP solo cuando termina la inicialización (la temporal usa solo el socket).
  for (let i = 0; i < 90; i += 1) {
    if (docker(['exec', contenedor, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'], { permitirFallo: true }) !== null) return;
    await esperar(1000);
  }
  throw new Error('La base de datos de la revisión no respondió en 90 s.');
}

function retirarContenedor() {
  const c = contenedorPropio();
  if (!c) return 'no existía';
  if (!c.propio) return 'existe un contenedor con ese nombre que NO es de la revisión: no se toca';
  const activo = docker(['inspect', '--format', '{{.State.Running}}', contenedor], { permitirFallo: true });
  if (activo === 'true') {
    if (c.persistente) {
      docker(['exec', '-u', 'postgres', contenedor, 'pg_ctl', '-D', '/var/lib/postgresql/data', '-m', 'fast', '-t', '40', '-w', 'stop'],
        { permitirFallo: true });
    } else {
      docker(['stop', '--timeout', '60', contenedor], { permitirFallo: true });
    }
  }
  if (docker(['inspect', '--format', '{{.State.Running}}', contenedor], { permitirFallo: true }) === 'false') {
    docker(['rm', contenedor], { permitirFallo: true });
  }
  return contenedorPropio() ? 'no se pudo retirar' : 'retirado';
}

function comprobarCierrePostgres(volumen) {
  const control = docker(['run', '--pull', 'never', '--rm', '--network', 'none',
    '--mount', 'type=volume,src=' + volumen + ',dst=/origen,readonly,volume-nocopy',
    '--entrypoint', 'pg_controldata', IMAGEN, '/origen']);
  return /^Database cluster state:\s+shut down\s*$/m.test(control);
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
  const lista = EXPO_GO ? { bd: PUERTOS.bd, api: PUERTOS.api, simulador: PUERTOS.simulador, metro: PUERTO_METRO } : PUERTOS;
  for (const [nombre, p] of Object.entries(lista)) {
    const hosts = nombre === 'bd' ? ['127.0.0.1'] : [...new Set(['127.0.0.1', HOST_SERVICIOS])];
    for (const h of hosts) if (await alguienEscucha(p, h)) { ocupados.push(`${nombre} (${p})`); break; }
  }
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

/**
 * AT-15-002 (ERR-61): si la ventana se cerró sin Ctrl+C, quedan el contenedor y la carpeta temporal, y el siguiente arranque
 * fallaba con «Puertos ocupados: bd». Se retiran solos, pero solo si el contenedor es el de la revisión (etiqueta) y
 * ninguna revisión está viva: ni la API, ni el simulador, ni la web, ni Metro escuchan, en 127.0.0.1 ni en las IP privadas.
 */
async function retirarRestosAnteriores() {
  const previo = contenedorPropio();
  if (!previo || !previo.propio || previo.persistente) return false;
  const vivos = (await puertosOcupados()).filter((p) => !p.startsWith('bd '));
  for (const { ip } of ipsPrivadas()) {
    for (const [nombre, p] of [['api', PUERTOS.api], ['simulador', PUERTOS.simulador], ['metro', PUERTO_METRO]]) {
      if (await alguienEscucha(p, ip)) vivos.push(`${nombre} (${ip}:${p})`);
    }
  }
  if (vivos.length) return false;
  log(`quedaron restos de una ejecución anterior cerrada sin Ctrl+C: contenedor ${retirarContenedor()}; carpetas temporales: ${await retirarTemporalesHuerfanas()}`);
  return true;
}

async function arrancar() {
  if (!EXPO_GO && !fs.existsSync(AISLAR_RED)) throw new Error(`No se encuentra aislar-red.cjs en ${AISLAR_RED}.`);
  if (!persistencia && !modoComprobacion) await retirarRestosAnteriores();
  const ocupados = await puertosOcupados();
  if (ocupados.length) throw Object.assign(new Error(`Puertos ocupados: ${ocupados.join(', ')}. Cierre lo que los use y vuelva a intentarlo.`), { sinLimpieza: true });
  const previo = contenedorPropio();
  if (previo && !previo.propio) throw Object.assign(new Error(`Existe un contenedor «${contenedor}» que no es de la revisión. No se toca: renómbrelo o retírelo usted.`), { sinLimpieza: true });
  if (previo) throw Object.assign(new Error(`Quedó el contenedor de una revisión anterior. Retírelo con: node revision/iniciar.js --detener`), { sinLimpieza: true });

  const ctx = {
    tmp: fs.mkdtempSync(path.join(os.tmpdir(), IA_REAL ? PREFIJO_TEMPORAL_IA : PREFIJO_TEMPORAL)),
    api: null, simulador: null, web: null,
  };
  for (const d of ['correo', 'fotos', 'web']) fs.mkdirSync(path.join(ctx.tmp, d));
  const secretos = {
    bd: crypto.randomBytes(18).toString('hex'),
    jwt: crypto.randomBytes(32).toString('hex'),
    eventos: `revision_eventos_${crypto.randomBytes(12).toString('hex')}`,
    integridad: `revision_integridad_${crypto.randomBytes(12).toString('hex')}`,
    llavePublica: 'pub_test_revision_local',
    llavePrivada: `prv_test_revision_${crypto.randomBytes(8).toString('hex')}`,
  };
  try {
    if (persistencia && docker(['ps', '--filter', 'volume=' + persistencia.volumen, '--format', '{{.Names}}'])) {
      throw new Error('El volumen persistente ya está en uso por otro contenedor.');
    }
    const estado = persistencia ? prepararDatos(persistencia, docker) : null;
    if (estado) Object.assign(secretos, { bd: estado.bd, jwt: estado.jwt });
    if (estado?.existeVolumen && !comprobarCierrePostgres(persistencia.volumen)) {
      throw new Error('PostgreSQL requiere recuperación tras un cierre no limpio. No inicie el volumen sin antes hacer una copia (docs/desarrollo/ENTORNO_LOCAL.md).');
    }
    ctx.fotos = estado ? estado.fotos : path.join(ctx.tmp, 'fotos');
    await iniciarBaseDeDatos(ctx, secretos.bd, estado?.montaje);
    const DATABASE_URL = `postgres://postgres:${secretos.bd}@127.0.0.1:${PUERTOS.bd}/${BASE}`;
    const nodo = (args, cwd, extra) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit', env: entornoLimpio(extra) });

    log('base de datos y migraciones…');
    const migracionesBase = path.join(RAIZ, 'db', 'migrations');
    const migracionesIA = path.join(RAIZ, 'db', 'asistencia');
    if (estado?.existeVolumen) {
      verificarMigraciones(consultarBase, [migracionesBase, ...(persistencia?.origen || IA_SIMULADA || IA_REAL ? [migracionesIA] : [])]);
    } else {
      nodo(['scripts/crear-base.js'], API_DIR, { DATABASE_URL });
      const directorios = [migracionesBase, ...(persistencia || IA_SIMULADA || IA_REAL ? [migracionesIA] : [])];
      for (const directorio of directorios) {
        nodo(['src/db/migrate.js'], API_DIR, {
          DATABASE_URL, JWT_SECRETO: secretos.jwt, MIGRATIONS_DIR: directorio,
        });
      }
    }
    const baseVacia = !estado?.existeVolumen;
    if (baseVacia) nodo(['scripts/crear-admin.js', '--correo', ADMIN.correo, '--telefono', ADMIN.telefono, '--nombres', ADMIN.nombres,
      '--apellidos', ADMIN.apellidos, '--municipio', 'Pamplona'], API_DIR,
    { DATABASE_URL, JWT_SECRETO: secretos.jwt, ADMIN_CONTRASENA: ADMIN.contrasena, BCRYPT_COSTO: '10' });

    if (!EXPO_GO) {
      log('exportando la app web contra la API local (tarda uno o dos minutos)…');
      const expoCli = require.resolve('expo/bin/cli', { paths: [APP_DIR] });
      nodo([expoCli, 'export', '--platform', 'web', '--output-dir', path.join(ctx.tmp, 'web')], APP_DIR,
        { EXPO_PUBLIC_API_URL: URL_API, EXPO_OFFLINE: '1' });
    }

    const simulador = await crearSimulador({
      puerto: PUERTOS.simulador, apiUrl: URL_API, llavePublica: secretos.llavePublica, llavePrivada: secretos.llavePrivada,
      secretoIntegridad: secretos.integridad, secretoEventos: secretos.eventos, urlApp: EXPO_GO ? '' : `${URL_WEB}/`, log,
      host: HOST_SERVICIOS, origenesRetorno: EXPO_GO ? [URL_API] : [],
    });
    ctx.simulador = simulador.servidor;
    ctx.decidir = simulador.decidir;

    log('API local…');
    const registro = fs.openSync(path.join(ctx.tmp, 'api.log'), 'a');
    ctx.api = spawn(process.execPath, ['src/server.js'], {
      cwd: API_DIR,
      stdio: ['ignore', registro, registro, 'ipc'],
      windowsHide: true,
      env: entornoLimpio({
        NODE_ENV: 'development', HOST: HOST_SERVICIOS, PORT: String(PUERTOS.api), DATABASE_URL, AUTO_MIGRAR: 'false',
        // NODE_OPTIONS trata «\» como escape dentro de comillas: las rutas de Windows van con «/» (ERR-42).
        // Expo Go escucha solo en la IP privada. El filtro de salida se precarga en todos los modos.
        NODE_OPTIONS: nodeOptionsApi({ expoGo: EXPO_GO }),
        REVISION_PADRE: String(process.pid), REVISION_IPS_PROPIAS: EXPO_GO ? HOST_SERVICIOS : '',
        JWT_SECRETO: secretos.jwt, CORS_ORIGINS: EXPO_GO ? `http://${HOST_SERVICIOS}:${PUERTO_METRO}` : URL_WEB, BCRYPT_COSTO: '10',
        CORREO_DRIVER: 'archivo', CORREO_DIR: path.join(ctx.tmp, 'correo'),
        FOTOS_DRIVER: 'local', FOTOS_DIR: ctx.fotos,
        ...(IA_SIMULADA ? { AGROTECH_AI_ENABLED: 'true', AGROTECH_AI_MODE: 'simulado' } : {}),
        ...(IA_REAL ? {
          AGROTECH_AI_ENABLED: 'true', AGROTECH_AI_MODE: 'cloudflare', AGROTECH_REVISION_IA_REAL: '1',
          AGROTECH_REVISION_IA_PRUEBA: PRUEBA_UNA_IMAGEN ? '1' : '0',
        } : {}),
        WOMPI_AMBIENTE: 'test', WOMPI_LLAVE_PUBLICA: secretos.llavePublica, WOMPI_SECRETO_INTEGRIDAD: secretos.integridad,
        WOMPI_SECRETO_EVENTOS: secretos.eventos, WOMPI_LLAVE_PRIVADA: secretos.llavePrivada,
        WOMPI_URL_CHECKOUT: `${URL_SIM}/p/`, WOMPI_URL_API: `${URL_SIM}/v1`,
        // Expo Go: el simulador vuelve a /pagos/retorno, que redirige a la app dentro de Expo Go.
        WOMPI_URL_RETORNO: EXPO_GO ? `${URL_API}/api/v1/pagos/retorno` : '',
        ...(EXPO_GO ? { WOMPI_RETORNO_APP: `${urlExpo()}/--/consumidor/pago` } : {}),
        FCM_CREDENCIALES: '',
      }),
    });
    fs.closeSync(registro);
    ctx.api.on('message', (mensaje) => { if (mensaje?.tipo === 'estado-ia') ctx.estadoIA = mensaje; });
    ctx.api.once('exit', (codigo) => { ctx.apiTermino = codigo; });
    await esperarSalud(ctx);

    if (baseVacia) {
      log('datos ficticios…');
      const { sembrar } = require(path.join(API_DIR, 'scripts', 'sembrar.js'));
      const sembrado = await sembrar({ api: URL_API, log });
      ctx.sembrado = sembrado;
      ctx.extra = await sembrarRevision({ api: URL_API, cuentas: sembrado.cuentas, productos: sembrado.productos, admin: ADMIN, simulador, log });
    } else {
      log('datos guardados recuperados; se omite la siembra.');
    }

    if (!EXPO_GO) ctx.web = await crearServidorWeb({ raiz: path.join(ctx.tmp, 'web'), puerto: PUERTOS.web });
    return ctx;
  } catch (err) {
    mostrarFinalRegistroApi(ctx);
    await detener(ctx);
    throw err;
  }
}

/**
 * Expo (Metro) para Expo Go: `expo start --go --lan` en el puerto 8081, con la API en la IP privada horneada en el paquete
 * (EXPO_PUBLIC_API_URL) y REACT_NATIVE_PACKAGER_HOSTNAME para que el código QR lleve esa IP. Interactivo: el terminal
 * muestra el código QR. En --comprobar corre sin terminal (CI=1) y su salida va al registro temporal.
 */
function iniciarExpo(ctx, { interactivo }) {
  const expoCli = require.resolve('expo/bin/cli', { paths: [APP_DIR] });
  const salida = interactivo ? 'inherit' : fs.openSync(path.join(ctx.tmp, 'expo.log'), 'a');
  ctx.expo = spawn(process.execPath, [expoCli, 'start', '--go', '--lan', '--port', String(PUERTO_METRO)], {
    cwd: APP_DIR,
    stdio: interactivo ? 'inherit' : ['ignore', salida, salida],
    windowsHide: !interactivo,
    env: entornoLimpio({
      EXPO_PUBLIC_API_URL: URL_API, REACT_NATIVE_PACKAGER_HOSTNAME: HOST_SERVICIOS, EXPO_OFFLINE: '1',
      ...(interactivo ? {} : { CI: '1' }),
    }),
  });
  if (!interactivo) fs.closeSync(salida);
  ctx.expo.once('exit', (codigo) => { ctx.expoTermino = codigo === null ? 'señal' : codigo; });
}

/** Espera a que Metro sirva el manifiesto de Expo Go (lo que pide el teléfono al escanear el QR). */
async function esperarManifiesto(ctx, ms = 180_000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (ctx.expoTermino !== undefined) throw new Error(`Expo terminó al arrancar (código ${ctx.expoTermino}).`);
    try {
      const r = await fetch(`http://${HOST_SERVICIOS}:${PUERTO_METRO}/`, { headers: { 'expo-platform': 'android', accept: 'application/expo+json,application/json' } });
      if (r.ok) { const m = await r.json().catch(() => null); if (m && m.launchAsset) return m; }
    } catch { /* aún no escucha */ }
    await esperar(1500);
  }
  throw new Error('Expo no sirvió el manifiesto en 3 minutos.');
}

/**
 * Descarga un texto por HTTP con un plazo total propio. fetch corta a los 5 minutos si aún no llegan las cabeceras, y la
 * primera compilación de Metro puede tardar más en un equipo con poca memoria.
 */
function descargar(url, ms) {
  return new Promise((resolve, reject) => {
    const peticion = http.get(url, (res) => {
      const partes = [];
      res.on('data', (parte) => partes.push(parte));
      res.on('end', () => { clearTimeout(plazo); resolve({ status: res.statusCode, texto: Buffer.concat(partes).toString('utf8') }); });
      res.on('error', (err) => { clearTimeout(plazo); reject(err); });
    });
    const plazo = setTimeout(() => peticion.destroy(new Error(`${url.host} no respondió en ${ms / 1000} s.`)), ms);
    peticion.on('error', (err) => { clearTimeout(plazo); reject(err); });
  });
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
  if (ctx.expo && ctx.expoTermino === undefined) {
    ctx.expo.kill();
    for (let i = 0; i < 40 && ctx.expoTermino === undefined; i += 1) await esperar(250);
  }
  if (ctx.expo) informe.expo = ctx.expoTermino !== undefined ? 'detenido' : 'NO se detuvo';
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

function leerCuentasLocales() {
  const { PRODUCTORES, CONSUMIDORES, correoDemo } = require(path.join(API_DIR, 'scripts', 'sembrar.js'));
  const semillas = [
    ...PRODUCTORES.map((c) => ({ rol: 'PRODUCTOR', correo: correoDemo(c.clave), contrasena: CONTRASENA_DEMO })),
    ...CONSUMIDORES.map((c) => ({ rol: 'CONSUMIDOR', correo: correoDemo(c.clave), contrasena: CONTRASENA_DEMO })),
    { rol: 'ADMINISTRADOR', correo: ADMIN.correo, contrasena: ADMIN.contrasena },
  ];
  return tablasCuentas(JSON.parse(consultarBase(SQL_CUENTAS)), semillas);
}

function actualizarCuentas() {
  if (!process.stdout.isTTY) throw new Error('Consulte las cuentas en una terminal local interactiva.');
  const activos = docker(['ps', '--filter', 'label=' + ETIQUETA + '=1', '--format', '{{.Names}}'])
    .split(/\r?\n/).filter((nombre) => [CONTENEDOR, CONTENEDOR + '-ia'].includes(nombre));
  if (activos.length !== 1) throw new Error('La consulta requiere una sola demostración local activa.');
  [contenedor] = activos;
  imprimirCuentas(leerCuentasLocales());
  return 0;
}

function resumirInicio(ctx) {
  console.log(persistencia
    ? `Almacenamiento persistente · PostgreSQL/PostGIS · volumen ${persistencia.volumen} · fotografías e imágenes locales.`
    : 'Almacenamiento temporal · PostgreSQL/PostGIS y archivos de esta sesión.');
  const ia = ctx.estadoIA;
  if (ia && ia.modo !== 'apagado') {
    console.log(`IA ${ia.activa ? 'activa' : 'desactivada por la configuración local'} · proveedor ${ia.modo === 'cloudflare' ? 'Cloudflare Workers AI' : 'simulado'} · imagen ${ia.imagen} · texto ${ia.texto}.`);
    const cuotas = ia.pruebaUnaImagen ? 'diagnóstico de una imagen; texto por reglas locales'
      : ia.sinCuotasDiarias ? 'sin cuotas internas diarias; consumo sujeto a Cloudflare'
        : 'límites internos habilitados';
    console.log(`Consumo de IA · ${cuotas}.`);
  } else {
    console.log('IA desactivada · proveedor, modelos y cuotas internas sin uso · publicación manual disponible.');
  }
  try {
    if (process.stdout.isTTY) imprimirCuentas(leerCuentasLocales());
    else console.log(`Total general de usuarios · ${consultarBase('SELECT count(*) FROM usuario')}.`);
  } catch {
    log('No se pudieron consultar las cuentas. Vuelva a consultar con -Cuentas en una terminal local.');
  }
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
    for (const [rol, correo, clave] of [['PRODUCTOR', 'rosa@agrotech-demo.test', CONTRASENA_DEMO], ['CONSUMIDOR', 'andres@agrotech-demo.test', CONTRASENA_DEMO], ['ADMINISTRADOR', ADMIN.correo, ADMIN.contrasena]]) {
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
  const ajenos = (f) => f.contenedores.filter((c) => !c.startsWith(`${contenedor}\t`));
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

// ───────────────────────── Modo --expo-go --comprobar (AT-15-002) ─────────────────────────

/** Canal de tiempo real autenticado, como lo abre la app (TiempoRealContext). */
function abrirCanal(token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${URL_API.replace(/^http/, 'ws')}/ws`);
    const eventos = [];
    const limite = setTimeout(() => { ws.close(); reject(new Error('el WebSocket no respondió en 10 s')); }, 10_000);
    ws.onopen = () => ws.send(JSON.stringify({ tipo: 'autenticar', token }));
    ws.onmessage = (e) => {
      let d;
      try { d = JSON.parse(e.data); } catch { return; }
      eventos.push(d);
      if (d.tipo === 'listo') { clearTimeout(limite); resolve({ ws, eventos }); }
    };
    ws.onerror = () => { clearTimeout(limite); reject(new Error('error en el WebSocket')); };
  });
}

async function esperarEvento(canal, cumple, ms = 8000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    const e = canal.eventos.find(cumple);
    if (e) return e;
    await esperar(150);
  }
  return null;
}

async function comprobarExpoGo(carpeta) {
  fs.mkdirSync(carpeta, { recursive: true });
  const antes = fotoDocker();
  const resultado = { fecha: new Date().toISOString(), modo: 'expo-go', red: { ip: HOST_SERVICIOS, api: URL_API, simulador: URL_SIM, expo: urlExpo() }, comprobaciones: [] };
  const anotar = (nombre, ok, detalle) => { resultado.comprobaciones.push({ nombre, ok: Boolean(ok), detalle }); log(`${ok ? 'PASA' : 'FALLA'} · ${nombre} · ${detalle}`); };
  let ctx = null;
  const canales = [];
  try {
    ctx = await arrancar();
    iniciarExpo(ctx, { interactivo: false });
    const json = async (r) => { const t = await r.text(); return t ? JSON.parse(t) : null; };
    const llamar = async (metodo, ruta, { token, cuerpo, cabeceras = {} } = {}) => {
      const r = await fetch(`${URL_API}/api/v1${ruta}`, {
        method: metodo, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...cabeceras },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      return { status: r.status, cuerpo: await json(r) };
    };

    const salud = await llamar('GET', '/salud');
    anotar('API en la IP de la red', salud.status === 200, `${URL_API}/api/v1/salud → HTTP ${salud.status}`);

    const sesiones = {};
    for (const [rol, correo, clave] of [['PRODUCTOR', 'rosa@agrotech-demo.test', CONTRASENA_DEMO], ['CONSUMIDOR', 'andres@agrotech-demo.test', CONTRASENA_DEMO], ['ADMINISTRADOR', ADMIN.correo, ADMIN.contrasena]]) {
      const r = await llamar('POST', '/auth/sesion', { cuerpo: { identificador: correo, contrasena: clave } });
      sesiones[rol] = { token: r.cuerpo && r.cuerpo.token, id: r.cuerpo && r.cuerpo.usuario && r.cuerpo.usuario.id };
      anotar(`sesión ${rol.toLowerCase()}`, r.status === 200 && r.cuerpo.usuario.rol === rol, `HTTP ${r.status}, rol ${r.cuerpo && r.cuerpo.usuario && r.cuerpo.usuario.rol}`);
    }

    const catalogo = await llamar('GET', '/productos', { token: sesiones.CONSUMIDOR.token });
    const lista = (catalogo.cuerpo && catalogo.cuerpo.productos) || [];
    const conFoto = lista.filter((p) => p.fotoUrl);
    const foto = conFoto[0] ? await fetch(conFoto[0].fotoUrl) : null;
    const enLaRed = conFoto.length > 0 && conFoto.every((p) => p.fotoUrl.startsWith(`${URL_API}/fotos/`));
    anotar('catálogo y fotos desde el teléfono', lista.length >= 5 && enLaRed && foto && foto.status === 200 && /^image\//.test(foto.headers.get('content-type') || ''),
      `${lista.length} publicaciones; ${conFoto.length} con foto servida en ${URL_API}/fotos: ${enLaRed ? 'sí' : 'NO'}; foto HTTP ${foto ? foto.status : '-'} ${foto ? foto.headers.get('content-type') : ''}`);

    const resumen = await llamar('GET', '/admin/resumen', { token: sesiones.ADMINISTRADOR.token });
    const r = resumen.cuerpo || {};
    anotar('administración: datos para moderar', resumen.status === 200 && r.reportesAbiertos >= 2 && r.productoresPorVerificar >= 1,
      `reportes abiertos ${r.reportesAbiertos}, productores por verificar ${r.productoresPorVerificar}`);

    // Tiempo real: productor y consumidor conectados como en el teléfono.
    const prod = await abrirCanal(sesiones.PRODUCTOR.token);
    const cons = await abrirCanal(sesiones.CONSUMIDOR.token);
    canales.push(prod, cons);
    anotar('WebSocket en la IP de la red', true, `${URL_API.replace(/^http/, 'ws')}/ws: productor y consumidor autenticados`);

    // Pedido con pago en línea a un producto de Rosa → pago simulado con retorno a Expo Go → aceptación → chat.
    const deRosa = lista.find((p) => p.productor && p.productor.id === sesiones.PRODUCTOR.id && p.stock >= 3);
    const crearPedido = async () => {
      const p = await llamar('POST', '/pedidos', {
        token: sesiones.CONSUMIDOR.token, cabeceras: { 'Idempotency-Key': crypto.randomUUID() },
        cuerpo: { items: [{ idProducto: deRosa.id, cantidad: 1 }], puntoEntrega: 'Parque principal', franjaEntrega: 'MANANA', metodoPago: 'EN_LINEA' },
      });
      return p.cuerpo.pedidos[0].id;
    };
    const idPedido = await crearPedido();
    const nuevo = await esperarEvento(prod, (e) => e.tipo === 'pedido_nuevo' && e.idPedido === idPedido);
    anotar('pedido nuevo en tiempo real', Boolean(nuevo), `pedido ${idPedido.slice(0, 8)}… de ${deRosa.nombre}; aviso al productor: ${nuevo ? 'sí' : 'NO'}`);

    const retornoEsperado = `${urlExpo()}/--/consumidor/pago`;
    for (const [decision, esperado] of [['APPROVED', 'APROBADO'], ['DECLINED', 'RECHAZADO'], ['PENDING', 'PENDIENTE']]) {
      const id = decision === 'APPROVED' ? idPedido : await crearPedido();
      const pago = await llamar('POST', `/pedidos/${id}/pago`, { token: sesiones.CONSUMIDOR.token });
      const checkout = new URL(pago.cuerpo.urlCheckout);
      const redirect = checkout.searchParams.get('redirect-url');
      const pagina = await fetch(checkout);
      const forma = new URLSearchParams({ reference: checkout.searchParams.get('reference'), amount: checkout.searchParams.get('amount-in-cents'), redirect, estado: decision });
      const decidido = await fetch(`${URL_SIM}/p/decidir`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: forma, redirect: 'manual' });
      const aApi = decidido.headers.get('location') || '';
      const retorno = aApi.startsWith(`${URL_API}/api/v1/pagos/retorno?`) ? await fetch(aApi, { redirect: 'manual' }) : null;
      const aApp = retorno ? retorno.headers.get('location') || '' : '';
      const final = await llamar('GET', `/pedidos/${id}`, { token: sesiones.CONSUMIDOR.token });
      const ok = checkout.origin === URL_SIM && redirect === `${URL_API}/api/v1/pagos/retorno` && pagina.status === 200
        && decidido.status === 302 && retorno && retorno.status === 302 && /^exp:\/\/[^?]+\?id=sim-[a-f0-9]+$/.test(aApp) && aApp.startsWith(`${retornoEsperado}?id=`)
        && final.cuerpo.pedido.estadoPago === esperado;
      anotar(`pago simulado ${esperado.toLowerCase()} con retorno a Expo Go`, ok,
        `checkout ${checkout.origin}; simulador → ${aApi ? 'retorno de la API' : 'sin redirección'}; API → ${aApp.replace(/\?id=.*/, '?id=…') || 'nada'}; estado ${final.cuerpo.pedido.estadoPago}`);
    }
    // El evento lleva el estado del intento de pago (APROBADA); la app solo recarga el pedido, que dice APROBADO.
    const pagado = await esperarEvento(cons, (e) => e.tipo === 'pedido_actualizado' && e.idPedido === idPedido && e.estadoPago === 'APROBADA');
    anotar('pago aprobado en tiempo real', Boolean(pagado), `evento al consumidor (la app recarga el pedido): ${pagado ? 'sí' : 'NO'}`);

    const aceptado = await llamar('PATCH', `/pedidos/${idPedido}/estado`, { token: sesiones.PRODUCTOR.token, cuerpo: { estado: 'ACEPTADO' } });
    const avisoAceptado = await esperarEvento(cons, (e) => e.tipo === 'notificacion' && e.notificacion && e.notificacion.tipo === 'PEDIDO_ACEPTADO');
    anotar('productor acepta y el consumidor recibe el aviso', aceptado.status === 200 && Boolean(avisoAceptado),
      `HTTP ${aceptado.status}; aviso PEDIDO_ACEPTADO por el canal (notificación local en Expo Go): ${avisoAceptado ? 'sí' : 'NO'}`);

    const mensaje = await llamar('POST', `/pedidos/${idPedido}/mensajes`, { token: sesiones.CONSUMIDOR.token, cuerpo: { id: crypto.randomUUID(), contenido: '¿A qué hora pasa por el parque?' } });
    const llego = await esperarEvento(prod, (e) => e.tipo === 'mensaje' && e.mensaje && e.mensaje.idPedido === idPedido);
    anotar('chat en tiempo real', mensaje.status === 201 && Boolean(llego), `envío HTTP ${mensaje.status}; recibido por el productor: ${llego ? 'sí' : 'NO'}`);

    // Lo que pide Expo Go al escanear el código QR: manifiesto y paquete JavaScript de Android.
    const manifiesto = await esperarManifiesto(ctx);
    const paquete = new URL(manifiesto.launchAsset.url);
    anotar('Expo Go: manifiesto en la IP de la red', paquete.hostname === HOST_SERVICIOS && paquete.port === String(PUERTO_METRO),
      `${urlExpo()} → paquete en ${paquete.host}; SDK ${manifiesto.extra && manifiesto.extra.expoClient && manifiesto.extra.expoClient.sdkVersion}`);
    const inicioPaquete = Date.now();
    const { status, texto: codigo } = await descargar(paquete, 480_000);
    anotar('Expo Go: paquete de Android compilado', status === 200 && codigo.length > 1_000_000 && codigo.includes(URL_API),
      `HTTP ${status}, ${(codigo.length / 1e6).toFixed(1)} MB en ${Math.round((Date.now() - inicioPaquete) / 1000)} s; URL de la API dentro del paquete: ${codigo.includes(URL_API) ? 'sí' : 'NO'}`);

    // Exposición: la base de datos no se ve desde la red; API y simulador solo en la IP elegida.
    const lan = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
    const bdExpuesta = [];
    const deMas = [];
    for (const ip of lan) {
      if (await alguienEscucha(PUERTOS.bd, ip)) bdExpuesta.push(`${ip}:${PUERTOS.bd}`);
      if (ip !== HOST_SERVICIOS) for (const p of [PUERTOS.api, PUERTOS.simulador]) if (await alguienEscucha(p, ip)) deMas.push(`${ip}:${p}`);
    }
    anotar('base de datos no expuesta', bdExpuesta.length === 0 && await alguienEscucha(PUERTOS.bd, '127.0.0.1'),
      `${lan.length} dirección(es) de red probadas; PostgreSQL solo en 127.0.0.1:${PUERTOS.bd}; expuesta en: ${bdExpuesta.join(', ') || 'ninguna'}`);
    anotar('API y simulador solo en la IP elegida', deMas.length === 0, `otras interfaces con la API o el simulador: ${deMas.join(', ') || 'ninguna'}`);
  } catch (err) {
    anotar('arranque', false, err.message);
  } finally {
    for (const c of canales) c.ws.close();
    if (ctx) {
      const parada = await detener(ctx);
      anotar('parada limpia', parada.api === 'detenida' && parada.expo !== 'NO se detuvo' && parada.contenedor === 'retirado' && parada.temporal === 'borrada' && parada.puertosOcupados.length === 0,
        `Expo ${parada.expo || 'no arrancó'}; API ${parada.api}; contenedor ${parada.contenedor}; temporal ${parada.temporal}; puertos ocupados: ${parada.puertosOcupados.join(', ') || 'ninguno'}`);
    }
  }
  const despues = fotoDocker();
  const ajenos = (f) => f.contenedores.filter((c) => !c.startsWith(`${contenedor}\t`));
  const igual = antes.disponible && despues.disponible
    && JSON.stringify(ajenos(antes)) === JSON.stringify(ajenos(despues)) && JSON.stringify(antes.volumenes) === JSON.stringify(despues.volumenes);
  anotar('Docker sin cambios ajenos', igual, `${ajenos(antes).length} contenedores y ${antes.volumenes.length} volúmenes antes; ${ajenos(despues).length} y ${despues.volumenes.length} después`);
  resultado.resultado = resultado.comprobaciones.every((c) => c.ok) ? 'PASA' : 'FALLA';
  fs.writeFileSync(path.join(carpeta, 'comprobar.json'), `${JSON.stringify(resultado, null, 2)}\n`);
  fs.writeFileSync(path.join(carpeta, 'docker_antes_despues.txt'),
    `# Docker antes y después (nombre, estado, imagen, id; volúmenes)\n## ANTES\n${antes.contenedores.join('\n')}\n-- volúmenes: ${antes.volumenes.join(', ') || 'ninguno'}\n## DESPUÉS\n${despues.contenedores.join('\n')}\n-- volúmenes: ${despues.volumenes.join(', ') || 'ninguno'}\n`);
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
  // AT-15-002: una demostración con Expo Go escucha en la IP privada, no en 127.0.0.1.
  for (const { ip } of ipsPrivadas()) {
    for (const [nombre, p] of [['api', PUERTOS.api], ['simulador', PUERTOS.simulador], ['metro', PUERTO_METRO]]) {
      if (await alguienEscucha(p, ip)) ocupados.push(`${nombre} (${ip}:${p})`);
    }
  }
  if (ocupados.length) return `no se tocan: hay una revisión en marcha (${ocupados.join(', ')})`;
  const base = path.resolve(os.tmpdir());
  const huerfanas = fs.readdirSync(base, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name.startsWith(PREFIJO_TEMPORAL)
      && e.name.startsWith(PREFIJO_TEMPORAL_IA) === IA_REAL)
    .map((e) => path.join(base, e.name));
  for (const d of huerfanas) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  const quedan = huerfanas.filter((d) => fs.existsSync(d));
  if (!huerfanas.length) return 'ninguna';
  return quedan.length ? `no se pudieron borrar: ${quedan.join(', ')}` : `${huerfanas.length} retirada(s)`;
}

// ───────────────────────── Principal ─────────────────────────

async function comprobarPersistencia(carpeta, clon) {
  fs.mkdirSync(carpeta, { recursive: true });
  const antes = fotoDocker();
  if (!antes.disponible) throw new Error('Docker no está disponible para verificar la persistencia.');
  const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'agrotech-persistencia-'));
  const id = crypto.randomBytes(8).toString('hex');
  contenedor = 'agrotech-revision-verificacion-' + id;
  persistencia = clon || { directorio: path.join(temporal, 'datos'), volumen: contenedor };
  modoComprobacion = true;
  // Mantiene reservados los puertos hasta obtenerlos todos, aunque haya una demo activa.
  const reservas = [];
  try {
    const puertos = { ...PUERTOS, metro: PUERTO_METRO };
    for (const nombre of Object.keys(puertos)) {
      const servidor = net.createServer();
      reservas.push(servidor);
      await new Promise((resolve, reject) => servidor.once('error', reject).listen(0, '127.0.0.1', resolve));
      puertos[nombre] = servidor.address().port;
    }
    const { metro, ...servicios } = puertos;
    PUERTO_METRO = metro;
    Object.assign(PUERTOS, servicios);
  } finally {
    await Promise.all(reservas.map(cerrarServidor));
  }
  URL_WEB = `http://127.0.0.1:${PUERTOS.web}`;
  usarRed('127.0.0.1');
  let ctx;
  const resultados = [];
  function verificar(nombre, ok) {
    resultados.push({ nombre, ok: Boolean(ok) });
    if (!ok) throw new Error(nombre);
  }
  async function llamar(metodo, ruta, { json, form, token, extra, esperado = 200 } = {}) {
    const headers = { ...extra, ...(token ? { Authorization: 'Bearer ' + token } : {}) };
    if (json) headers['Content-Type'] = 'application/json';
    const res = await fetch(URL_API + '/api/v1' + ruta, {
      method: metodo, headers, body: json ? JSON.stringify(json) : form, signal: AbortSignal.timeout(15_000),
    });
    if (res.status !== esperado) {
      const error = await res.json().catch(() => ({}));
      throw new Error(metodo + ' ' + ruta + ' → HTTP ' + res.status + ' ' + (error.error?.codigo || ''));
    }
    return res.json();
  }
  const cuenta = 'persistencia-' + id + '@agrotech-demo.test';
  const clave = 'AgroTech-' + crypto.randomBytes(12).toString('hex');
  const iniciarSesion = (correo, contrasena) => llamar('POST', '/auth/sesion', { json: { identificador: correo, contrasena } });
  const detenerCiclo = async (ciclo) => {
    const parada = await detener(ctx);
    ctx = null;
    verificar(`Ciclo ${ciclo}: cierre limpio de PostgreSQL y servicios`, parada.contenedor === 'retirado'
      && parada.api === 'detenida' && parada.puertosOcupados.length === 0 && comprobarCierrePostgres(persistencia.volumen));
  };
  try {
    ctx = await arrancar();
    const inicial = leerCuentasLocales();
    verificar(clon ? 'El clon contiene las cuentas de B sin repetir la siembra' : 'Primera ejecución siembra la base aislada vacía',
      clon ? !ctx.sembrado && inicial.total === 8 && inicial.registradas.length === 1 && contarDatos() === '8|8|10' : ctx.sembrado);
    const nueva = await llamar('POST', '/auth/registro', {
      json: {
        correo: cuenta, contrasena: clave, rol: 'PRODUCTOR', nombres: 'Prueba', apellidos: 'Persistencia',
        municipio: 'Pamplona', telefono: '31' + [...crypto.randomBytes(8)].map((n) => n % 10).join(''),
        aceptaTratamientoDatos: true,
      },
      esperado: 201,
    });
    const admin = await iniciarSesion(ADMIN.correo, ADMIN.contrasena);
    const cuentas = leerCuentasLocales();
    verificar('Las cuentas se consultan en vivo y se separan de la siembra sin datos sensibles',
      cuentas.total === inicial.total + 1 && cuentas.registradas.length === inicial.registradas.length + 1
      && cuentas.registradas[0].Correo === cuenta && !JSON.stringify(cuentas.registradas).includes(clave)
      && inicial.registradas.every((fila) => cuentas.registradas.some((actual) => actual.Correo === fila.Correo)));
    await llamar('POST', '/admin/usuarios/' + nueva.usuario.id + '/verificar', { json: { verificado: true }, token: admin.token });
    const idProducto = crypto.randomUUID();
    const [muestra] = require(path.join(API_DIR, 'scripts', 'sembrar.js')).PRODUCTOS;
    const origen = path.join(API_DIR, 'scripts', 'semilla');
    const foto = fs.readFileSync(path.join(origen, muestra.foto + '.jpg'));
    const miniatura = fs.readFileSync(path.join(origen, muestra.foto + '_min.jpg'));
    const form = new FormData();
    form.append('datos', JSON.stringify({
      id: idProducto, nombre: 'Producto de persistencia', categoria: muestra.categoria, unidad: muestra.unidad,
      precio: 3500, stock: 4, descripcion: 'Publicación de prueba de la demostración', municipio: 'Pamplona',
    }));
    form.append('foto', new Blob([foto], { type: 'image/jpeg' }), 'foto.jpg');
    form.append('miniatura', new Blob([miniatura], { type: 'image/jpeg' }), 'miniatura.jpg');
    const publicado = await llamar('POST', '/productos', { form, token: nueva.token, esperado: 201 });
    verificar('La cuenta nueva publica un producto con foto', publicado.producto.id === idProducto);
    const consumidor = await iniciarSesion('andres@agrotech-demo.test', CONTRASENA_DEMO);
    const { pedidos: [pedido] } = await llamar('POST', '/pedidos', {
      json: { items: [{ idProducto, cantidad: 1 }], puntoEntrega: 'Parque principal', franjaEntrega: 'MANANA' },
      token: consumidor.token, extra: { 'Idempotency-Key': crypto.randomUUID() }, esperado: 201,
    });
    await llamar('PATCH', '/pedidos/' + pedido.id + '/estado', { json: { estado: 'ACEPTADO' }, token: nueva.token });
    const mensaje = { id: crypto.randomUUID(), contenido: '¿Puede confirmar la entrega?' };
    const rutaChat = '/pedidos/' + pedido.id + '/mensajes';
    await llamar('POST', rutaChat, { json: mensaje, token: consumidor.token, esperado: 201 });
    await llamar('POST', rutaChat, { json: mensaje, token: consumidor.token });
    const eventoRegistro = () => consultarBase(`SELECT count(*) FROM bitacora WHERE id_usuario = '${nueva.usuario.id}' AND accion = 'REGISTRO' AND resultado = 'EXITOSO'`);
    verificar('El registro queda auditado una sola vez', eventoRegistro() === '1');
    let ilustracion;
    let datosIA;
    if (IA_SIMULADA) {
      datosIA = { borrador: crypto.randomUUID(), solicitud: crypto.randomUUID(), nombre: 'Tomate chonto' };
      ilustracion = await llamar('POST', '/asistencia/imagen', { json: datosIA, token: nueva.token });
      await llamar('PUT', '/asistencia/borrador', {
        json: { borrador: datosIA.borrador, portada: ilustracion.id, reutilizar: true }, token: nueva.token,
      });
    }
    const totales = contarDatos();
    await detenerCiclo(1);

    ctx = await arrancar();
    verificar('Al reiniciar no se repite la siembra ni se duplican datos', !ctx.sembrado && contarDatos() === totales);
    verificar('El listado recargado conserva cuentas, estados y totales', JSON.stringify(leerCuentasLocales()) === JSON.stringify(cuentas));
    const sesion = await iniciarSesion(cuenta, clave);
    verificar('La cuenta nueva vuelve a iniciar sesión', sesion.usuario.id === nueva.usuario.id);
    const anterior = await llamar('GET', '/auth/yo', { token: nueva.token });
    verificar('El token anterior sigue asociado a su cuenta', anterior.usuario.id === nueva.usuario.id);
    const { producto } = await llamar('GET', '/productos/' + idProducto, { token: sesion.token });
    verificar('El producto se conserva con el stock actualizado', producto.id === idProducto && Number(producto.stock) === 3);
    const fotoUrl = new URL(producto.fotoUrl, URL_API);
    verificar('La foto se sirve desde el backend local', fotoUrl.origin === URL_API && fotoUrl.pathname.startsWith('/fotos/'));
    const recuperada = await fetch(fotoUrl, { signal: AbortSignal.timeout(15_000) });
    verificar('El JPEG recuperado conserva sus bytes', recuperada.ok && Buffer.from(await recuperada.arrayBuffer()).equals(foto));
    if (ilustracion) {
      const borrador = await llamar('GET', '/asistencia/borrador', { token: sesion.token });
      verificar('La portada de IA conserva su aprobación y bytes después de reiniciar',
        borrador.portada?.id === ilustracion.id && borrador.portada.uri === ilustracion.uri);
      const reutilizada = await llamar('POST', '/asistencia/imagen', {
        json: { borrador: crypto.randomUUID(), solicitud: crypto.randomUUID(), nombre: 'Tomate chonto' }, token: sesion.token,
      });
      verificar('La biblioteca reutiliza la portada en otro borrador', reutilizada.reutilizada && reutilizada.uri === ilustracion.uri);
      const asistida = new FormData();
      asistida.append('datos', JSON.stringify({
        id: datosIA.borrador, nombre: datosIA.nombre, categoria: 'HORTALIZAS', unidad: 'kg', precio: 4200, stock: 5,
        descripcion: 'Portada asistida de prueba', municipio: 'Pamplona', portadaIA: ilustracion.id,
      }));
      await llamar('POST', '/productos', { form: asistida, token: sesion.token, esperado: 201 });
    }
    const r = await llamar('GET', '/pedidos/' + pedido.id, { token: consumidor.token });
    verificar('El pedido sigue accesible a su propietario', r.pedido.id === pedido.id);
    const otraSesion = await iniciarSesion('maria@agrotech-demo.test', CONTRASENA_DEMO);
    const ajeno = await fetch(URL_API + '/api/v1/pedidos/' + pedido.id, {
      headers: { Authorization: 'Bearer ' + otraSesion.token }, signal: AbortSignal.timeout(15_000),
    });
    verificar('Otra cuenta consumidora no puede ver el pedido', [403, 404].includes(ajeno.status));
    const totalesFinales = contarDatos();
    await detenerCiclo(2);

    ctx = await arrancar();
    const chat = await llamar('GET', rutaChat, { token: nueva.token });
    verificar('Tercer arranque: pedido, mensaje idempotente y bitácora conservan sus relaciones',
      chat.mensajes.length === 1 && chat.mensajes[0].id === mensaje.id && eventoRegistro() === '1');
    verificar('Tercer arranque: sin duplicados, sin siembra y con datos históricos', !ctx.sembrado && contarDatos() === totalesFinales
      && JSON.stringify(leerCuentasLocales()) === JSON.stringify(cuentas));
    const miniaturaRecuperada = await fetch(new URL(producto.miniaturaUrl, URL_API), { signal: AbortSignal.timeout(15_000) });
    verificar('La miniatura conserva sus bytes', miniaturaRecuperada.ok && Buffer.from(await miniaturaRecuperada.arrayBuffer()).equals(miniatura));
    if (ilustracion) {
      const { producto: ia } = await llamar('GET', '/productos/' + datosIA.borrador, { token: nueva.token });
      const imagen = await fetch(new URL(ia.fotoUrl, URL_API), { signal: AbortSignal.timeout(15_000) });
      const bytes = Buffer.from(ilustracion.uri.split(',')[1], 'base64');
      verificar('La imagen IA publicada conserva procedencia y bytes', ia.origenFoto === 'IA_SIMULADA'
        && imagen.ok && Buffer.from(await imagen.arrayBuffer()).equals(bytes));
      const biblioteca = await llamar('POST', '/asistencia/imagen', {
        json: { borrador: crypto.randomUUID(), solicitud: crypto.randomUUID(), nombre: 'Tomate chonto' }, token: nueva.token,
      });
      verificar('La biblioteca sigue reutilizando la imagen publicada en el tercer ciclo', biblioteca.reutilizada && biblioteca.uri === ilustracion.uri);
    }
    if (clon) {
      iniciarExpo(ctx, { interactivo: false });
      const manifiesto = await esperarManifiesto(ctx);
      const paquete = await fetch(manifiesto.launchAsset.url, { signal: AbortSignal.timeout(120_000) });
      verificar('Expo Go Android: manifiesto y paquete del clon aislado', paquete.ok && (await paquete.arrayBuffer()).byteLength > 0);
    }
    await detenerCiclo(3);
  } catch (err) {
    resultados.push({ nombre: 'Ejecución', ok: false, detalle: err.message });
  } finally {
    try {
      if (ctx) await detener(ctx);
      if (!clon) borrarDatos(persistencia, docker);
      if (path.dirname(fs.realpathSync.native(temporal)) === fs.realpathSync.native(os.tmpdir())) fs.rmdirSync(temporal);
      verificar('La comprobación no modifica el inventario de contenedores y volúmenes ajenos', JSON.stringify(antes) === JSON.stringify(fotoDocker()));
    } catch (err) {
      resultados.push({ nombre: 'Limpieza aislada', ok: false, detalle: err.message });
    }
  }
  const ok = resultados.every((r) => r.ok);
  fs.writeFileSync(path.join(carpeta, 'persistencia.json'), JSON.stringify({ resultado: ok ? 'PASA' : 'FALLA', comprobaciones: resultados }, null, 2) + '\n');
  for (const r of resultados) log((r.ok ? 'PASA: ' : 'FALLA: ') + r.nombre + (r.detalle ? ' (' + r.detalle + ')' : ''));
  return ok ? 0 : 1;
}

async function principal(argv) {
  if (argv.includes('--cuentas')) return actualizarCuentas();
  IA_SIMULADA = argv.includes('--ia-simulada');
  IA_REAL = argv.includes('--ia-real');
  PRUEBA_UNA_IMAGEN = argv.includes('--prueba-una-imagen');
  if (PRUEBA_UNA_IMAGEN && !IA_REAL) throw new Error('La prueba de una imagen requiere --ia-real.');
  if (IA_REAL) {
    if (IA_SIMULADA || argv.includes('--borrar-datos') || argv.includes('--comprobar') || argv.includes('--comprobar-persistencia')) {
      throw new Error('La IA real se usa desde Expo Go o con --detener.');
    }
    contenedor = CONTENEDOR + '-ia';
    if (!argv.includes('--detener') && !argv.includes('--expo-go')) {
      throw new Error('La IA real requiere --expo-go.');
    }
  }
  const verificaPersistencia = argv.indexOf('--comprobar-persistencia');
  if (verificaPersistencia >= 0) {
    if (!argv[verificaPersistencia + 1] || argv.includes('--datos-temporales') || argv.includes('--borrar-datos')) {
      throw new Error('Use --comprobar-persistencia <carpeta> sin combinarlo con opciones de borrado o datos temporales.');
    }
    const indiceClon = argv.indexOf('--clon-prueba');
    let clon;
    if (indiceClon >= 0) {
      const volumen = argv[indiceClon + 1];
      if (!IA_SIMULADA || !/^agrotech-m09c-prueba-[0-9a-f]{8}$/.test(volumen || '')
          || docker(['volume', 'inspect', '--format', '{{index .Labels "agrotech.m09c"}}', volumen]) !== 'prueba') {
        throw new Error('La verificación exige un volumen desechable etiquetado y el modo simulado.');
      }
      clon = { volumen, directorio: path.join(DATOS_HISTORICOS.directorio, 'pruebas-m09c', volumen), origen: DATOS_HISTORICOS };
    }
    return comprobarPersistencia(path.resolve(argv[verificaPersistencia + 1]), clon);
  }
  if (argv.includes('--borrar-datos')) throw new Error('El lanzador protege el almacenamiento persistente de AgroTech.');
  if (argv.includes('--detener')) {
    const activos = (await puertosOcupados()).filter((nombre) => !nombre.startsWith('bd '));
    for (const { ip } of ipsPrivadas()) {
      for (const [nombre, puerto] of [['api', PUERTOS.api], ['simulador', PUERTOS.simulador], ['metro', PUERTO_METRO]]) {
        if (await alguienEscucha(puerto, ip)) activos.push(nombre);
      }
    }
    if (activos.length && contenedorPropio()?.propio) {
      throw new Error('Hay servicios activos. Detenga la demo con Ctrl+C en el terminal de arranque.');
    }
    const estado = retirarContenedor();
    log(`contenedor ${contenedor}: ${estado}`);
    log(`carpetas temporales: ${await retirarTemporalesHuerfanas()}`);
    if (estado.startsWith('existe') || estado === 'no se pudo retirar') return 2;
    return 0;
  }
  if (argv.includes('--expo-go')) {
    const j = argv.indexOf('--ip');
    const red = elegirIp(j >= 0 ? argv[j + 1] : null);
    usarRed(red.ip);
    log(`red local: ${red.ip} (${red.nombre})${red.candidatas.length > 1 ? `; otras: ${red.candidatas.filter((c) => c.ip !== red.ip).map((c) => `${c.ip} (${c.nombre})`).join(', ')}` : ''}`);
  }
  const i = argv.indexOf('--comprobar');
  if (i >= 0) {
    if (!argv[i + 1]) { console.error('Indique la carpeta: --comprobar <carpeta>'); return 2; }
    modoComprobacion = true;
    contenedor = CONTENEDOR + '-prueba-' + crypto.randomBytes(8).toString('hex');
    return EXPO_GO ? comprobarExpoGo(path.resolve(argv[i + 1])) : comprobar(path.resolve(argv[i + 1]));
  }

  if (EXPO_GO && !PRUEBA_UNA_IMAGEN && !argv.includes('--datos-temporales')) persistencia = DATOS_PRINCIPALES;
  const ctx = await arrancar();
  let deteniendo = false;
  const salir = async (senal) => {
    if (deteniendo) return;
    deteniendo = true;
    log(`${senal}: deteniendo API, web, simulador y contenedor…`);
    const parada = await detener(ctx);
    log(`API ${parada.api}; contenedor ${parada.contenedor}; temporal ${parada.temporal}; puertos ocupados: ${parada.puertosOcupados.join(', ') || 'ninguno'}`);
    process.exit(parada.puertosOcupados.length || parada.contenedor === 'no se pudo retirar' ? 1 : 0);
  };
  for (const s of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(s, () => { salir(s); });
  // ERR-61: en Windows, cerrar la ventana llega como SIGHUP y el sistema termina el proceso a los pocos segundos. Primero lo
  // imprescindible (procesos y contenedor, de forma síncrona); lo que no alcance lo retira el siguiente arranque.
  process.on('SIGHUP', () => {
    if (deteniendo) return;
    deteniendo = true;
    for (const p of [ctx.expo, ctx.api]) { try { if (p) p.kill(); } catch { /* ya terminó */ } }
    if (ctx.creoContenedor) retirarContenedor();
    try { fs.rmSync(ctx.tmp, { recursive: true, force: true }); } catch { /* la retira el siguiente arranque */ }
    process.exit(0);
  });
  ctx.api.once('exit', () => { if (!deteniendo) { log('la API se detuvo sola; se retira todo.'); salir('API detenida'); } });

  resumirInicio(ctx);
  if (EXPO_GO) {
    console.log(`\nAPI y fotos: ${URL_API} · pago simulado: ${URL_SIM} (no es Wompi y no cobra dinero).`);
    console.log('En el teléfono (misma Wi-Fi): abra Expo Go y escanee el código QR que aparece abajo.');
    console.log(`Si el QR no se lee: en Expo Go, «Enter URL manually» → ${urlExpo()}`);
    console.log('Pulse Ctrl+C para detener la demo. ' + (persistencia ? 'Los datos y fotos se conservan.' : 'En este modo los datos son temporales.') + '\n');
    iniciarExpo(ctx, { interactivo: true });
    ctx.expo.once('exit', () => { if (!deteniendo) { log('Expo se cerró; se retira todo.'); salir('Expo detenido'); } });
    return null;
  }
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

module.exports = { PUERTOS, CONTENEDOR, ADMIN, CONTRASENA_DEMO, AISLAR_RED, PROTECCION, nodeOptionsApi, esIpPrivada, ipsPrivadas, elegirIp, descargar };
