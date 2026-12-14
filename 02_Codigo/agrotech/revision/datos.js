'use strict';
/**
 * Datos ficticios adicionales de la revisión local (AT-08-001), sobre los de api/scripts/sembrar.js.
 * Todo pasa por la API pública, como la app: nada se escribe directo en la base.
 *
 * Añade, para poder revisar todos los estados de las pantallas:
 *   - productora verificada (Rosa) y productor sin verificar (Luis, para «Verificar productores»);
 *   - pagos en línea aprobado, rechazado y pendiente (el aprobado y el rechazado, con el simulador local);
 *   - publicaciones pausada (Yuca) y agotada (Tomate);
 *   - dos reportes abiertos para moderar.
 */
const crypto = require('node:crypto');

function cliente(api) {
  return async function llamar(metodo, ruta, { token, json, cabeceras = {} } = {}) {
    const r = await fetch(`${api}/api/v1${ruta}`, {
      method: metodo,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}), ...cabeceras },
      body: json ? JSON.stringify(json) : undefined,
    });
    const texto = await r.text();
    const cuerpo = texto ? JSON.parse(texto) : null;
    if (r.status >= 400) throw new Error(`${metodo} ${ruta} → HTTP ${r.status}: ${cuerpo && cuerpo.error ? cuerpo.error.codigo : ''}`);
    return cuerpo;
  };
}

async function sesion(llamar, correo, contrasena) {
  return (await llamar('POST', '/auth/sesion', { json: { identificador: correo, contrasena } })).token;
}

/**
 * @param {{ api:string, cuentas:object, productos:object, admin:{correo:string, contrasena:string},
 *           simulador:{ decidir:Function }, log?:Function }} op
 */
async function sembrarRevision({ api, cuentas, productos, admin, simulador, log = console.log }) {
  const llamar = cliente(api);
  const tokenAdmin = await sesion(llamar, admin.correo, admin.contrasena);

  // 1) Rosa queda verificada; Luis, Marta y Jorge esperan la verificación.
  await llamar('POST', `/admin/usuarios/${cuentas.rosa.id}/verificar`, { token: tokenAdmin, json: { verificado: true } });

  // 2) Pagos en línea: uno aprobado, uno rechazado y uno pendiente (sin decidir).
  const pagos = [];
  for (const p of [
    { clave: 'pago-aprobado', de: 'andres', producto: 'cafe', cantidad: 2, decision: 'APPROVED' },
    { clave: 'pago-rechazado', de: 'maria', producto: 'mora', cantidad: 1, decision: 'DECLINED' },
    { clave: 'pago-pendiente', de: 'andres', producto: 'platano', cantidad: 5, decision: null },
  ]) {
    const consumidor = cuentas[p.de];
    const { pedidos: [pedido] } = await llamar('POST', '/pedidos', {
      token: consumidor.token,
      cabeceras: { 'Idempotency-Key': crypto.randomUUID() },
      json: { items: [{ idProducto: productos[p.producto].id, cantidad: p.cantidad }], puntoEntrega: 'Plaza de mercado', franjaEntrega: 'TARDE', metodoPago: 'EN_LINEA' },
    });
    const inicio = await llamar('POST', `/pedidos/${pedido.id}/pago`, { token: consumidor.token });
    if (p.decision) await simulador.decidir({ referencia: inicio.pago.referencia, montoCentavos: inicio.pago.montoCentavos, estado: p.decision });
    const despues = (await llamar('GET', `/pedidos/${pedido.id}`, { token: consumidor.token })).pedido;
    pagos.push({ pedido: p.clave, consumidor: consumidor.nombre, estadoPago: despues.estadoPago });
  }

  // 3) Estados de publicación: Yuca pausada (Jorge) y Tomate agotado (Marta).
  const mios = async (clave) => (await llamar('GET', '/productos/mios', { token: cuentas[clave].token })).productos;
  const yuca = (await mios('jorge')).find((x) => x.id === productos.yuca.id);
  await llamar('PATCH', `/productos/${yuca.id}/estado`, { token: cuentas.jorge.token, json: { accion: 'PAUSAR', version: yuca.version } });
  const tomate = (await mios('marta')).find((x) => x.id === productos.tomate.id);
  await llamar('PATCH', `/productos/${tomate.id}`, { token: cuentas.marta.token, json: { stock: 0, version: tomate.version } });

  // 4) Reportes abiertos para la moderación.
  await llamar('POST', '/reportes', {
    token: cuentas.maria.token,
    json: { tipoContenido: 'PRODUCTO', idContenido: productos.tomate.id, motivo: 'PRECIO_ABUSIVO', descripcion: 'La canastilla cuesta casi el doble que en la plaza de Pamplona.' },
  });
  await llamar('POST', '/reportes', {
    token: cuentas.andres.token,
    json: { tipoContenido: 'PRODUCTO', idContenido: productos.cebolla.id, motivo: 'PUBLICACION_ENGANOSA', descripcion: 'La foto no se parece a la cebolla que llegó.' },
  });

  log(`[datos] verificada: ${cuentas.rosa.nombre}; pagos: ${pagos.map((x) => `${x.pedido}=${x.estadoPago}`).join(', ')}; reportes abiertos: 2`);
  return { pagos, tokenAdmin };
}

module.exports = { sembrarRevision };
