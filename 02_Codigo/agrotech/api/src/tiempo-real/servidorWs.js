'use strict';

const { WebSocketServer } = require('ws');

const PLAZO_AUTENTICACION_MS = 5000;
const LATIDO_MS = 30000;
const REVALIDAR_MS = 60000;
// Tope del temporizador de vencimiento: setTimeout admite como máximo ~24,8 días.
const MAX_TEMPORIZADOR_MS = 2 ** 31 - 1;
const PLAZO_CONSULTA_SESION_MS = 10_000; // respaldo si la base no responde a la comprobación de la sesión

/** Códigos de cierre propios (rango 4000–4999 de la RFC 6455). */
const CIERRE = Object.freeze({ SIN_AUTENTICAR: 4001, TOKEN_INVALIDO: 4002, MENSAJE_INVALIDO: 4003, DEMASIADAS_CONEXIONES: 4008 });

/**
 * IP del cliente coherente con `trust proxy = <saltos>` de Express (O-6, TRUST_PROXY):
 * - 0 saltos: la dirección del socket (X-Forwarded-For se ignora: lo puede escribir cualquiera);
 * - n saltos: cada proxy de confianza añade un elemento al final de X-Forwarded-For, así que el cliente es el n-ésimo
 *   empezando por el final; si hay menos elementos, el primero (igual que proxy-addr, que usa Express).
 */
function ipDe(req, saltos = 1) {
  const socket = req.socket.remoteAddress || 'desconocida';
  if (!saltos) return socket;
  const xff = req.headers['x-forwarded-for'];
  const partes = typeof xff === 'string' ? xff.split(',').map((p) => p.trim()).filter(Boolean) : [];
  if (!partes.length) return socket;
  return partes[Math.max(partes.length - saltos, 0)];
}

/**
 * Servidor WebSocket de AgroTech (tiempo real separado, en el mismo proceso Node.js que la API).
 * - El cliente se conecta a /ws y en los primeros 5 s envía { tipo: 'autenticar', token } con su JWT
 *   (el token no viaja en la URL, que queda en registros de proxies).
 * - El servidor solo empuja eventos; los cambios siguen entrando por la API REST.
 * - Eventos del bus → mensajes a las partes del pedido:
 *     nuevo_pedido        → productor        { tipo: 'pedido_nuevo', idPedido }            (CU-04 paso 4, CA-06)
 *     estado_pedido       → ambas partes     { tipo: 'pedido_actualizado', idPedido, estado } (CA-08)
 *     pago_actualizado    → ambas partes     { tipo: 'pedido_actualizado', idPedido, estadoPago }
 *     mensaje_nuevo       → ambas partes     { tipo: 'mensaje', mensaje }                   (CU-05 paso 3, CA-09)
 *     mensajes_leidos     → ambas partes     { tipo: 'mensajes_leidos', idPedido, idLector, ids }
 *     calificacion_nueva  → productor        { tipo: 'calificacion', idPedido, reputacion }
 *     notificacion_nueva  → destinatario     { tipo: 'notificacion', notificacion }           (CU-16 A1, bandeja)
 *     cuenta_cerrada      → titular          cierra sus conexiones (suspensión CU-18, supresión CU-20, CU-08)
 *
 * SEG-01: la sesión se valida igual que en la API REST (tokens.vigencia: contraseña restablecida, cuenta suspendida
 * o anonimizada) al autenticar y cada `revalidarMs`; además la conexión se cierra (4002) cuando el JWT vence.
 * SEG-03: tope de conexiones por usuario y por IP (4008), y de conexiones sin autenticar por IP.
 */
function createServidorTiempoReal({
  server, pool, tokens, eventos, ruta = '/ws',
  plazoAutenticacionMs = PLAZO_AUTENTICACION_MS,
  revalidarMs = REVALIDAR_MS,
  limites = {},
  saltosProxy = 1,
}) {
  const maxPorUsuario = limites.maxPorUsuario ?? 5;
  const maxPorIp = limites.maxPorIp ?? 50;
  const wss = new WebSocketServer({ server, path: ruta, maxPayload: 4 * 1024 });
  const conexiones = new Map(); // idUsuario → Set<WebSocket>
  const porIp = new Map(); // ip → número de conexiones abiertas (autenticadas o no)

  const cerrarSesion = (ws, motivo = 'Sesión cerrada') => {
    if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) ws.close(CIERRE.TOKEN_INVALIDO, motivo);
  };

  async function sesionVigente(usuario) {
    if (!tokens.vigencia) return true;
    return (await tokens.vigencia(usuario)) === 'VIGENTE';
  }

  const enviarA = (idUsuario, datos) => {
    const destino = conexiones.get(idUsuario);
    if (!destino) return 0;
    const texto = JSON.stringify(datos);
    for (const ws of destino) if (ws.readyState === ws.OPEN) ws.send(texto);
    return destino.size;
  };
  const enviarAPartes = (partes, datos) => [...new Set(partes)].forEach((id) => enviarA(id, datos));

  async function partesDe(idPedido) {
    const { rows } = await pool.query('SELECT id_consumidor, id_productor FROM pedido WHERE id_pedido = $1', [idPedido]);
    return rows[0] ? [rows[0].id_consumidor, rows[0].id_productor] : [];
  }

  wss.on('connection', (ws, req) => {
    const ip = ipDe(req, saltosProxy);
    const abiertasIp = (porIp.get(ip) || 0) + 1;
    porIp.set(ip, abiertasIp);
    ws.on('close', () => {
      const n = (porIp.get(ip) || 1) - 1;
      if (n > 0) porIp.set(ip, n); else porIp.delete(ip);
    });
    if (abiertasIp > maxPorIp) {
      ws.close(CIERRE.DEMASIADAS_CONEXIONES, 'Demasiadas conexiones');
      return;
    }

    ws.vivo = true;
    ws.on('pong', () => { ws.vivo = true; });
    const sinAutenticar = () => ws.close(CIERRE.SIN_AUTENTICAR, 'Autenticación requerida');
    let plazo = setTimeout(sinAutenticar, plazoAutenticacionMs);
    let vencimiento = null;
    let autenticando = false;

    async function autenticar(token) {
      let usuario;
      try {
        usuario = tokens.verificar(token);
      } catch {
        return ws.close(CIERRE.TOKEN_INVALIDO, 'Token inválido o vencido');
      }
      // AT-05-002: el cliente cumplió el plazo. La comprobación de la sesión en la base puede tardar más (carga, red):
      // se cambia el plazo por uno de respaldo para esa consulta, en lugar de cerrar una conexión ya autenticada.
      clearTimeout(plazo);
      plazo = setTimeout(sinAutenticar, Math.max(plazoAutenticacionMs, PLAZO_CONSULTA_SESION_MS));
      autenticando = true;
      let vigente;
      try {
        vigente = await sesionVigente(usuario);
      } catch (err) {
        console.error('[ws] vigencia de sesión:', err.message);
        vigente = false;
      }
      autenticando = false;
      if (ws.readyState !== ws.OPEN) return undefined;
      if (!vigente) return cerrarSesion(ws, 'Sesión cerrada');
      const propias = conexiones.get(usuario.id);
      if (propias && propias.size >= maxPorUsuario) return ws.close(CIERRE.DEMASIADAS_CONEXIONES, 'Demasiadas conexiones');

      clearTimeout(plazo);
      ws.usuario = usuario;
      if (!conexiones.has(usuario.id)) conexiones.set(usuario.id, new Set());
      conexiones.get(usuario.id).add(ws);
      if (Number.isFinite(usuario.exp)) {
        const restante = Math.min(usuario.exp * 1000 - Date.now(), MAX_TEMPORIZADOR_MS);
        vencimiento = setTimeout(() => cerrarSesion(ws, 'Sesión vencida'), Math.max(restante, 0));
        vencimiento.unref();
      }
      ws.send(JSON.stringify({ tipo: 'listo', usuario: usuario.id }));
      return undefined;
    }

    ws.on('message', (bruto) => {
      let datos;
      try { datos = JSON.parse(bruto.toString()); } catch { return ws.close(CIERRE.MENSAJE_INVALIDO, 'JSON inválido'); }
      if (ws.usuario) {
        if (datos && datos.tipo === 'ping') ws.send(JSON.stringify({ tipo: 'pong' }));
        return undefined;
      }
      if (autenticando) return undefined; // un solo intento de autenticación a la vez
      if (!datos || datos.tipo !== 'autenticar' || typeof datos.token !== 'string') return ws.close(CIERRE.SIN_AUTENTICAR, 'Autenticación requerida');
      autenticar(datos.token);
      return undefined;
    });

    ws.on('close', () => {
      clearTimeout(plazo);
      clearTimeout(vencimiento);
      if (!ws.usuario) return;
      const set = conexiones.get(ws.usuario.id);
      if (set) {
        set.delete(ws);
        if (!set.size) conexiones.delete(ws.usuario.id);
      }
    });
    ws.on('error', () => {});
  });

  // SEG-01: revalidación periódica de las sesiones abiertas (una consulta por usuario conectado).
  async function revalidar() {
    for (const [idUsuario, set] of conexiones) {
      for (const ws of [...set]) {
        try {
          if (!(await sesionVigente(ws.usuario))) cerrarSesion(ws, 'Sesión cerrada');
        } catch (err) {
          console.error(`[ws] revalidación de ${idUsuario}:`, err.message);
        }
      }
    }
  }
  const revalidacion = setInterval(() => { revalidar(); }, revalidarMs);
  revalidacion.unref();

  // Conexiones caídas sin cierre (señal rural intermitente): latido cada 30 s.
  const latido = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.vivo) { ws.terminate(); continue; }
      ws.vivo = false;
      ws.ping();
    }
  }, LATIDO_MS);
  latido.unref();

  const manejadores = {
    nuevo_pedido: ({ idPedido, idProductor }) => enviarA(idProductor, { tipo: 'pedido_nuevo', idPedido }),
    estado_pedido: async ({ idPedido, estado }) => enviarAPartes(await partesDe(idPedido), { tipo: 'pedido_actualizado', idPedido, estado }),
    pago_actualizado: async ({ idPedido, estado }) => enviarAPartes(await partesDe(idPedido), { tipo: 'pedido_actualizado', idPedido, estadoPago: estado }),
    mensaje_nuevo: ({ mensaje, partes }) => enviarAPartes(partes, { tipo: 'mensaje', mensaje }),
    mensajes_leidos: ({ idPedido, idLector, ids, partes }) => enviarAPartes(partes, { tipo: 'mensajes_leidos', idPedido, idLector, ids }),
    calificacion_nueva: ({ idPedido, idProductor, reputacion }) => enviarA(idProductor, { tipo: 'calificacion', idPedido, reputacion }),
    notificacion_nueva: ({ idUsuario, notificacion }) => enviarA(idUsuario, { tipo: 'notificacion', notificacion }),
    cuenta_cerrada: ({ idUsuario }) => {
      const destino = conexiones.get(idUsuario);
      if (destino) for (const ws of destino) ws.close(CIERRE.TOKEN_INVALIDO, 'Sesión cerrada');
    },
  };
  const oyentes = Object.entries(manejadores).map(([evento, fn]) => {
    const oyente = (datos) => Promise.resolve(fn(datos)).catch((err) => console.error(`[ws] ${evento}:`, err.message));
    eventos.on(evento, oyente);
    return [evento, oyente];
  });

  return {
    conectados: () => [...conexiones.values()].reduce((n, s) => n + s.size, 0),
    revalidar,
    cerrar() {
      clearInterval(latido);
      clearInterval(revalidacion);
      oyentes.forEach(([evento, oyente]) => eventos.off(evento, oyente));
      for (const ws of wss.clients) ws.terminate();
      return new Promise((resolve) => { wss.close(() => resolve()); });
    },
  };
}

module.exports = { createServidorTiempoReal, CIERRE, ipDe };
