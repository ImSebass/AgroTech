'use strict';

const { Router } = require('express');
const { autenticar, autorizar } = require('../../middleware/autenticacion');

function asistenciaRoutes({ tokens, asistencia }) {
  const router = Router();
  router.use(autenticar(tokens), autorizar('PRODUCTOR'));
  router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
  router.get('/', (_req, res) => res.json({ activa: asistencia.activada }));
  router.get('/borrador', async (req, res) => res.json(await asistencia.restaurar(req.usuario)));
  router.get('/biblioteca', async (req, res) => res.json(await asistencia.biblioteca(req.usuario, Number(req.query.pagina ?? 0))));
  router.post('/biblioteca', async (req, res) => res.json(await asistencia.cargarImagenGuardada(req.usuario, req.body)));
  router.post('/imagen', async (req, res) => {
    const resultado = await asistencia.sugerir(req.usuario, req.body, 'imagen');
    asistencia.limpiar().catch(() => {});
    res.json(resultado);
  });
  router.post('/texto', async (req, res) => res.json(await asistencia.sugerir(req.usuario, req.body, 'texto')));
  router.put('/borrador', async (req, res) => res.json(await asistencia.aceptar(req.usuario, req.body)));
  return router;
}

module.exports = { asistenciaRoutes };
