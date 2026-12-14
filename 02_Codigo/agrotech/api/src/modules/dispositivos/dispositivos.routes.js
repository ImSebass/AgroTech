'use strict';

const { Router } = require('express');
const { errores } = require('../../utils/http-error');
const { autenticar } = require('../../middleware/autenticacion');
const { registrarBitacora } = require('../../utils/bitacora');
const { limitar } = require('../../middleware/limitar');

/**
 * Dispositivos para notificaciones push (CU-16 paso 1 · RF-16a):
 *   POST   /dispositivos           JWT   { token, plataforma: 'ANDROID' } registra o reasigna el token FCM
 *   DELETE /dispositivos/{token}   JWT   al cerrar sesión: el teléfono deja de recibir avisos de esa cuenta
 *   POST   /dispositivos/baja      —     { token } O-1 (AT-05-002): baja diferida del teléfono que cerró sesión sin señal
 * Un token pertenece a un solo usuario: si otra cuenta inicia sesión en el mismo teléfono, se reasigna.
 */
function dispositivosRoutes({ pool, tokens, limites }) {
  const router = Router();
  const auth = autenticar(tokens);
  const tokenValido = (t) => typeof t === 'string' && t.length >= 20 && t.length <= 255 && /^[\w:.\-[\]]+$/.test(t);

  // O-1: tras cerrar sesión sin señal ya no hay JWT. Quien conoce el token es el propio teléfono (la API nunca lo
  // devuelve, AI-SEG-08), así que basta para darlo de baja. La respuesta es la misma exista o no (no revela tokens)
  // y el límite por IP acota los intentos.
  const limiteBaja = limitar(limites && limites.dispositivosBaja, { nombre: 'dispositivos-baja' });
  router.post('/baja', limiteBaja, async (req, res) => {
    const { token } = req.body || {};
    if (!tokenValido(token)) throw errores.datosInvalidos('Token de notificaciones inválido.', { campos: { token: 'Token FCM' } });
    await pool.query("UPDATE dispositivo SET estado = 'INVALIDO' WHERE token = $1", [token]);
    res.status(204).end();
  });

  router.post('/', auth, async (req, res) => {
    const { token, plataforma = 'ANDROID' } = req.body || {};
    if (!tokenValido(token)) throw errores.datosInvalidos('Token de notificaciones inválido.', { campos: { token: 'Token FCM' } });
    if (plataforma !== 'ANDROID') throw errores.datosInvalidos('Solo se admite Android.', { campos: { plataforma: 'ANDROID' } });
    // AI-SEG-08: el token lo genera el teléfono (FCM) y la API nunca lo devuelve; quien lo presenta es ese teléfono.
    // Se conserva la reasignación (otra cuenta en el mismo teléfono), pero si el token seguía vigente para otra
    // cuenta queda en la bitácora, con el dueño anterior, para poder investigar un uso indebido.
    const { rows } = await pool.query(
      `WITH previo AS (SELECT id_usuario, estado FROM dispositivo WHERE token = $2)
       INSERT INTO dispositivo (id_usuario, token, plataforma) VALUES ($1, $2, $3)
       ON CONFLICT (token) DO UPDATE SET id_usuario = EXCLUDED.id_usuario, estado = 'VIGENTE'
       RETURNING id_dispositivo, estado, (xmax = 0) AS nuevo,
         (SELECT id_usuario FROM previo WHERE previo.estado = 'VIGENTE' AND previo.id_usuario <> $1) AS reasignado_de`,
      [req.usuario.id, token, plataforma],
    );
    if (rows[0].reasignado_de) {
      await registrarBitacora(pool, {
        idUsuario: req.usuario.id, accion: 'DISPOSITIVO_REASIGNADO', entidad: 'DISPOSITIVO', idEntidad: rows[0].reasignado_de, resultado: 'EXITOSO',
      }).catch(() => {});
    }
    res.status(rows[0].nuevo ? 201 : 200).json({ dispositivo: { id: rows[0].id_dispositivo, estado: rows[0].estado } });
  });

  router.delete('/:token', auth, async (req, res) => {
    await pool.query("UPDATE dispositivo SET estado = 'INVALIDO' WHERE token = $1 AND id_usuario = $2", [req.params.token, req.usuario.id]);
    res.status(204).end();
  });

  return router;
}

module.exports = { dispositivosRoutes };
