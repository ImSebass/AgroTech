#!/usr/bin/env node
'use strict';

/**
 * npm run pagos:conciliar [-- --minutos 5]
 *
 * AT-05-001 · Conciliación de pagos con Wompi. Revisa los intentos PENDIENTE con más de N minutos:
 *   - con transacción registrada, consulta su estado en Wompi (GET /transactions/{id}, llave privada);
 *   - sin transacción y pasada la vigencia del checkout, los marca vencidos.
 * Aplica la misma máquina de estados que el evento. Pensado para una tarea programada del despliegue (Bloque P).
 * No imprime secretos ni datos personales: solo recuentos.
 */
const config = require('../src/config/env');
const { pool } = require('../src/db/pool');
const { createPagosService } = require('../src/modules/pagos/pagos.service');
const { createPagosRepository } = require('../src/modules/pagos/pagos.repository');

function argumento(nombre, porDefecto) {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : porDefecto;
}

async function principal() {
  const minutos = Number.parseInt(argumento('minutos', '5'), 10);
  if (!Number.isInteger(minutos) || minutos < 1) throw new Error('--minutos debe ser un entero positivo.');
  const servicio = createPagosService({ pool, pagosRepository: createPagosRepository(), wompi: config.wompi });
  if (!config.wompi.llavePrivada) console.warn('[conciliar-pagos] Sin WOMPI_LLAVE_PRIVADA: solo se vencen los intentos abandonados.');
  const r = await servicio.conciliar({ minutosMinimos: minutos });
  console.log(`[conciliar-pagos] revisados=${r.revisados} actualizados=${r.actualizados} vencidos=${r.vencidos} sin_cambio=${r.sinCambio} errores=${r.errores}`);
  if (r.errores) process.exitCode = 2;
}

principal()
  .catch((err) => { console.error(`[conciliar-pagos] ${err.message}`); process.exitCode = 1; })
  .finally(() => pool.end());
