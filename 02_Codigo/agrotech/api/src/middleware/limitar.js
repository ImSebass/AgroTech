'use strict';

const { errores } = require('../utils/http-error');

/**
 * SEG-03: límite de peticiones por clave (por defecto, la IP que calcula Express con `trust proxy`).
 * Ventana fija en memoria: suficiente para una sola instancia (AI-ARQ-02). Con varias instancias habría que
 * moverlo a un almacén compartido.
 * - Sin `limite` (null) no limita: pruebas automáticas.
 * - Al superar el máximo responde 429 DEMASIADAS_PETICIONES con la cabecera Retry-After.
 * - Las entradas vencidas se depuran periódicamente para que la memoria no crezca con IPs de paso.
 *
 * @param {{ ventanaMs: number, maximo: number } | null} limite
 * @param {{ nombre?: string, clave?: (req) => string, ahora?: () => number }} [opciones]
 */
function limitar(limite, { nombre = 'general', clave = (req) => req.ip || 'desconocida', ahora = Date.now } = {}) {
  if (!limite) {
    const libre = (req, res, next) => next();
    libre.reiniciar = () => {};
    return libre;
  }
  const { ventanaMs, maximo } = limite;
  const cubetas = new Map(); // clave → { inicio, cuenta }

  const depuracion = setInterval(() => {
    const t = ahora();
    for (const [k, c] of cubetas) if (t - c.inicio >= ventanaMs) cubetas.delete(k);
  }, Math.max(ventanaMs, 1000));
  depuracion.unref();

  function limitarPeticion(req, res, next) {
    const t = ahora();
    const k = `${nombre}:${clave(req)}`;
    let c = cubetas.get(k);
    if (!c || t - c.inicio >= ventanaMs) {
      c = { inicio: t, cuenta: 0 };
      cubetas.set(k, c);
    }
    c.cuenta += 1;
    if (c.cuenta > maximo) {
      const segundos = Math.max(1, Math.ceil((c.inicio + ventanaMs - t) / 1000));
      res.set('Retry-After', String(segundos));
      return next(errores.demasiadasPeticiones(segundos));
    }
    return next();
  }
  limitarPeticion.reiniciar = () => cubetas.clear();
  return limitarPeticion;
}

module.exports = { limitar };
