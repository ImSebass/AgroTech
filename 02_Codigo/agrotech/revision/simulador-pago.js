'use strict';
/**
 * Simulador local de la pasarela de pago para la revisión local (AT-08-001). NO es Wompi y no mueve dinero.
 *
 *   GET  /p/?public-key&amount-in-cents&reference&signature:integrity&redirect-url&expiration-time
 *        Página donde el revisor elige: aprobar, rechazar o dejar pendiente. Comprueba la llave pública y la firma de
 *        integridad que generó la API (el mismo cálculo que hace Wompi), para que la revisión pruebe el flujo real.
 *   POST /p/decidir
 *        Registra la transacción ficticia y envía a la API local un evento «transaction.updated» firmado con el secreto
 *        de eventos local (mismo mecanismo que la E2E). La API verifica la firma y decide; el simulador no cambia nada
 *        en la base. Con redirect-url vuelve a la app (redirect-url?id=<transacción>); sin ella, la página ofrece cerrar
 *        la pestaña del pago y volver a la de AgroTech, que sigue abierta.
 *   GET  /v1/transactions/:id
 *        Consulta activa que hace la API (WOMPI_URL_API apunta aquí), con la llave privada ficticia.
 *
 * Escucha en 127.0.0.1. En la demostración con Expo Go (AT-15-002) escucha en la IP privada del equipo (`host`) para que
 * el teléfono abra la página, y solo vuelve al retorno de la API local (`origenesRetorno`), que redirige a Expo Go.
 */
const crypto = require('node:crypto');
const http = require('node:http');

const sha256 = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos = (centavos) => `$ ${String(Math.round(Number(centavos) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
const DECISIONES = { APPROVED: 'Pago aprobado', DECLINED: 'Pago rechazado', PENDING: 'Pago pendiente' };

/** Evento firmado: SHA256(transaction.id + transaction.status + transaction.amount_in_cents + timestamp + secreto). */
function eventoFirmado({ tx, secretoEventos }) {
  const timestamp = Math.floor(Date.now() / 1000);
  const checksum = sha256(`${tx.id}${tx.status}${tx.amount_in_cents}${timestamp}${secretoEventos}`);
  return {
    event: 'transaction.updated', environment: 'test', timestamp, sent_at: new Date().toISOString(),
    data: { transaction: { ...tx } },
    signature: { properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'], checksum },
  };
}

function pagina(titulo, cuerpo) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapar(titulo)}</title>
<style>
  :root { --tinta:#2B2118; --verde:#2F6B3A; --verde-claro:#E6F0E2; --maiz:#E8B931; --maiz-claro:#FBF1D3; --achiote:#A33A22; --fondo:#FFFDF8; --borde:#8A7A6A; }
  * { box-sizing: border-box; }
  body { margin:0; font: 18px/1.5 system-ui, sans-serif; color:var(--tinta); background:var(--fondo); }
  main { max-width: 480px; margin: 0 auto; padding: 24px 16px 48px; }
  .franja { background:var(--maiz-claro); border-left:6px solid var(--maiz); border-radius:12px; padding:12px 16px; font-size:16px; }
  h1 { font-size: 26px; line-height:1.2; margin: 24px 0 8px; }
  .monto { font-size: 40px; font-weight: 800; margin: 8px 0 4px; }
  .ref { font-size: 15px; color:#5C4A3B; word-break: break-all; }
  form { display:grid; gap:12px; margin-top:24px; }
  .boton { display:flex; align-items:center; justify-content:center; min-height:56px; border-radius:12px; font: 700 18px system-ui, sans-serif; text-decoration:none; }
  .boton:focus-visible { outline: 3px solid var(--maiz); outline-offset: 2px; }
  button { min-height:56px; border-radius:12px; font: 700 18px system-ui, sans-serif; cursor:pointer; border:2px solid transparent; }
  button:focus-visible { outline: 3px solid var(--maiz); outline-offset: 2px; }
  .aprobar { background:var(--verde); color:#FFFDF8; }
  .rechazar { background:#FFFDF8; color:var(--achiote); border-color:var(--achiote); }
  .pendiente { background:#FFFDF8; color:var(--tinta); border-color:var(--borde); }
  .error { background:#F9E3DE; border-left:6px solid var(--achiote); border-radius:12px; padding:12px 16px; }
  .ok { background:var(--verde-claro); border-left:6px solid var(--verde); border-radius:12px; padding:12px 16px; }
  .ancho { width:100%; }
  .nota { font-size:16px; }
  .nota a { color:var(--verde); font-weight:700; }
</style></head><body><main>
<p class="franja"><strong>Simulador local de pago.</strong> No es Wompi y no se cobra dinero: solo existe en este computador para la revisión de AgroTech.</p>
${cuerpo}
</main></body></html>`;
}

function leerCuerpo(req, limite = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let datos = '';
    req.on('data', (c) => { datos += c; if (datos.length > limite) { reject(new Error('cuerpo demasiado grande')); req.destroy(); } });
    req.on('end', () => resolve(datos));
    req.on('error', reject);
  });
}

/**
 * @param {{ puerto:number, apiUrl:string, llavePublica:string, llavePrivada:string, secretoIntegridad:string,
 *           secretoEventos:string, urlApp?:string, log?:Function, host?:string, origenesRetorno?:string[] }} op
 */
function crearSimulador(op) {
  const transacciones = new Map();
  const log = op.log || (() => {});
  const host = op.host || '127.0.0.1';
  const origenes = new Set(op.origenesRetorno || []);
  /** Solo se vuelve a la app web local (127.0.0.1) o a un origen de retorno declarado (la API local); nunca a otro sitio. */
  const retornoPermitido = (url) => {
    if (/^http:\/\/127\.0\.0\.1:\d+\//.test(url)) return true;
    try { return origenes.has(new URL(url).origin); } catch { return false; }
  };

  /** Decide un pago: registra la transacción y envía el evento firmado a la API. Lo usan la página y la siembra. */
  async function decidir({ referencia, montoCentavos, estado }) {
    if (!DECISIONES[estado]) throw new Error('Decisión no válida.');
    const tx = {
      id: `sim-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`, status: estado, reference: referencia,
      amount_in_cents: Number(montoCentavos), payment_method_type: 'CARD', currency: 'COP',
    };
    transacciones.set(tx.id, tx);
    const r = await fetch(`${op.apiUrl}/api/v1/pagos/wompi/eventos`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(eventoFirmado({ tx, secretoEventos: op.secretoEventos })),
    });
    const cuerpo = await r.json().catch(() => ({}));
    log(`[simulador] ${referencia} → ${estado}: la API respondió ${r.status} ${cuerpo.resultado || ''}`.trim());
    if (r.status !== 200) throw new Error(`La API rechazó el evento (${r.status}).`);
    return { tx, resultado: cuerpo.resultado };
  }

  function validarCheckout(q) {
    const referencia = q.get('reference') || '';
    const monto = q.get('amount-in-cents') || '';
    const expiracion = q.get('expiration-time') || '';
    if (q.get('public-key') !== op.llavePublica) return { error: 'La llave pública no corresponde a la revisión local.' };
    if (!/^AGRO-[0-9a-f]{32}$/.test(referencia) || !/^\d{1,12}$/.test(monto) || q.get('currency') !== 'COP') {
      return { error: 'Faltan datos del pago o no son válidos.' };
    }
    const firma = sha256(`${referencia}${monto}COP${expiracion}${op.secretoIntegridad}`);
    if (q.get('signature:integrity') !== firma) return { error: 'La firma de integridad no es válida: el pago no lo generó la API local.' };
    if (expiracion && Date.now() > Date.parse(expiracion)) return { error: 'Este enlace de pago ya venció. Vuelva a la app e intente de nuevo.' };
    return { referencia, monto, redirect: q.get('redirect-url') || '' };
  }

  const servidor = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${host}`);
    const html = (codigo, titulo, cuerpo) => {
      res.writeHead(codigo, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(pagina(titulo, cuerpo));
    };
    try {
      if (req.method === 'GET' && (url.pathname === '/p/' || url.pathname === '/p')) {
        const v = validarCheckout(url.searchParams);
        if (v.error) return html(400, 'Pago no válido', `<h1>No se puede mostrar el pago</h1><p class="error">${escapar(v.error)}</p>`);
        return html(200, 'Pagar pedido', `
<h1>Pagar pedido de AgroTech</h1>
<p class="monto">${escapar(pesos(v.monto))}</p>
<p class="ref">Referencia ${escapar(v.referencia)}</p>
<form method="post" action="/p/decidir">
  <input type="hidden" name="reference" value="${escapar(v.referencia)}">
  <input type="hidden" name="amount" value="${escapar(v.monto)}">
  <input type="hidden" name="redirect" value="${escapar(v.redirect)}">
  <button class="aprobar" name="estado" value="APPROVED">Aprobar el pago</button>
  <button class="rechazar" name="estado" value="DECLINED">Rechazar el pago</button>
  <button class="pendiente" name="estado" value="PENDING">Dejarlo pendiente</button>
</form>`);
      }
      if (req.method === 'POST' && url.pathname === '/p/decidir') {
        const f = new URLSearchParams(await leerCuerpo(req));
        const { tx } = await decidir({ referencia: f.get('reference'), montoCentavos: f.get('amount'), estado: f.get('estado') });
        const redirect = f.get('redirect') || '';
        if (retornoPermitido(redirect)) {
          const destino = new URL(redirect);
          destino.searchParams.set('id', tx.id);
          destino.searchParams.set('env', 'test');
          res.writeHead(302, { Location: destino.toString() });
          return res.end();
        }
        // En la web la app abre el pago en una pestaña aparte y la suya sigue abierta (expo-web-browser). Volver es cerrar
        // esta pestaña: abrir la app aquí crearía una segunda copia que no puede usar la base local, ocupada por la
        // primera (ERR-31), y la dejaría sin sesión (ERR-45). El enlace a la app queda solo para quien ya la cerró.
        const enlaceApp = /^http:\/\/127\.0\.0\.1:\d+\/?$/.test(op.urlApp || '')
          ? `<p class="nota">¿Ya cerró la pestaña de AgroTech? <a href="${escapar(op.urlApp)}">Abrir AgroTech de nuevo</a>.</p>`
          : '';
        return html(200, DECISIONES[tx.status], `<h1>${escapar(DECISIONES[tx.status])}</h1>
<p class="ok">La API local recibió el resultado y es ella quien lo decide. AgroTech sigue abierta en la pestaña anterior y muestra el estado del pago en el pedido.</p>
<p><button type="button" class="aprobar ancho" id="volver">Cerrar y volver a AgroTech</button></p>
<p class="nota" id="sin-cerrar" hidden>El navegador no dejó cerrar esta pestaña. Ciérrela y vuelva a la pestaña de AgroTech.</p>
${enlaceApp}
<script>
  document.getElementById('volver').addEventListener('click', function () {
    window.close();
    setTimeout(function () { document.getElementById('sin-cerrar').hidden = false; }, 400);
  });
</script>`);
      }
      const m = url.pathname.match(/^\/v1\/transactions\/([A-Za-z0-9_-]{1,64})$/);
      if (req.method === 'GET' && m) {
        if (req.headers.authorization !== `Bearer ${op.llavePrivada}`) { res.writeHead(401).end(); return undefined; }
        const tx = transacciones.get(m[1]);
        res.writeHead(tx ? 200 : 404, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(tx ? { data: tx } : { error: { type: 'NOT_FOUND_ERROR' } }));
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('No encontrado');
    } catch (err) {
      log(`[simulador] error: ${err.message}`);
      html(500, 'Error', `<h1>No se pudo registrar el pago</h1><p class="error">${escapar(err.message)}</p>`);
    }
    return undefined;
  });

  return new Promise((resolve, reject) => {
    servidor.once('error', reject);
    servidor.listen(op.puerto, host, () => resolve({ servidor, decidir }));
  });
}

module.exports = { crearSimulador, eventoFirmado };
