'use strict';

const { Router } = require('express');
const { limitar } = require('../../middleware/limitar');
const { autenticar, autorizar } = require('../../middleware/autenticacion');

/**
 * Rutas de pagos (el inicio y el cambio de método viven bajo /pedidos/{id}/pago):
 *   POST /pagos/wompi/eventos              público    evento firmado de la pasarela (checksum SHA-256)
 *   GET  /pagos/retorno                    público    redirect-url de Wompi: devuelve al usuario a la app (informativo)
 *   POST /pagos/pedidos/{id}/verificar     JWT · consumidor   AT-05-001: consulta activa del estado en Wompi
 */
function pagosRoutes({ pagosService, wompi, limites, tokens }) {
  const router = Router();
  // SEG-03: el endpoint es público; el límite por IP acota el abuso (la firma sigue siendo la defensa principal).
  const eventos = limitar(limites && limites.pagosEventos, { nombre: 'pagos-eventos' });
  router.post('/wompi/eventos', eventos, async (req, res) => {
    res.status(200).json(await pagosService.procesarEvento(req.body));
  });
  router.get('/retorno', (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.replace(/[^\w-]/g, '').slice(0, 64) : '';
    res.redirect(302, `${wompi.retornoApp}${id ? `?id=${encodeURIComponent(id)}` : ''}`);
  });
  // AT-05-002: límite propio (antes de autenticar, para acotar también los intentos sin sesión), además de la pausa por pedido.
  const verificar = limitar(limites && limites.pagosVerificar, { nombre: 'pagos-verificar' });
  router.post('/pedidos/:id/verificar', verificar, autenticar(tokens), autorizar('CONSUMIDOR'), async (req, res) => {
    res.json(await pagosService.verificar({ usuario: req.usuario, idPedido: req.params.id, body: req.body || {} }));
  });
  return router;
}

module.exports = { pagosRoutes };
