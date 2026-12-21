'use strict';

const { esUuid } = require('../productos/productos.validacion');
const { CATEGORIAS } = require('../../datos/catalogo');
const { HttpError, errores } = require('../../utils/http-error');
const { ESTILO, ErrorProveedor, FALLAS, validarSugerencias, reglaLocal } = require('./proveedores');
const { normalizar } = require('./imagenes');

const noExiste = () => errores.noEncontrado('La sugerencia no está disponible para este borrador.');
const normalizarNombre = (nombre) => nombre.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-CO');
const BLOQUEO_CUOTA = { imagen: 83121, texto: 83122 };
const PENDIENTE = "creada > now() - interval '2 minutes'";
const codigosPublicos = {
  configuracion: 'IA_CONFIGURACION', cuota: 'IA_CUOTA_PROVEEDOR', autenticacion: 'IA_AUTENTICACION_PROVEEDOR',
  conexion: 'IA_CONEXION_PROVEEDOR', proveedor: 'IA_PROVEEDOR_NO_DISPONIBLE', invalida: 'IA_RESPUESTA_INVALIDA',
};
const errorProveedor = (codigo = 'proveedor') => new HttpError(codigo === 'cuota' ? 429 : 503, codigosPublicos[codigo], FALLAS[codigo]);

function validar(body, tipo) {
  const nombre = typeof body?.nombre === 'string' ? body.nombre.normalize('NFC').trim().replace(/\s+/g, ' ') : '';
  if (!body || !esUuid(body.borrador) || !esUuid(body.solicitud) || typeof body.nombre !== 'string' || body.nombre.length > 80
    || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '’-]{1,79}$/u.test(nombre)
    || !/\p{L}/u.test(nombre) || /(?:\p{N}[ '’-]*){7}/u.test(nombre)
    || (body.categoria !== undefined && body.categoria !== null && !CATEGORIAS.includes(body.categoria))
    || (body.variante !== undefined && (tipo !== 'imagen' || typeof body.variante !== 'boolean'))) {
    throw errores.datosInvalidos('Escriba un nombre agrícola de 2 a 80 caracteres y revise la categoría.');
  }
  const normalizado = normalizarNombre(nombre);
  const categoria = body.categoria || reglaLocal(normalizado).categoria || '';
  return { ...body, nombre, normalizado, variante: body.variante === true, clave: JSON.stringify([ESTILO[tipo], normalizado, categoria]) };
}

function crearAsistencia({ pool, proveedor, config, almacen, limitesFotos }) {
  const activada = !!proveedor;
  const trabajos = new Map();

  async function transaccion(operacion) {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      const r = await operacion(db);
      await db.query('COMMIT');
      return r;
    } catch (err) {
      await db.query('ROLLBACK');
      throw err;
    } finally { db.release(); }
  }

  async function reservar({ d, id, tipo }) {
    return transaccion(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock($1)', [BLOQUEO_CUOTA[tipo]]);
      await db.query('INSERT INTO asistencia_borrador (id, productor) VALUES ($1, $2) ON CONFLICT DO NOTHING', [d.borrador, id]);
      const { rowCount: propio } = await db.query('SELECT id FROM asistencia_borrador WHERE id = $1 AND productor = $2', [d.borrador, id]);
      if (!propio) throw noExiste();
      const { rows: [existente] } = await db.query(
        `SELECT *, (${PENDIENTE}) AS vigente FROM asistencia_solicitud WHERE id = $1`, [d.solicitud],
      );
      if (existente) {
        if (existente.productor !== id || existente.borrador !== d.borrador || existente.clave !== d.clave
          || existente.tipo !== tipo || existente.variante !== d.variante || existente.proveedor !== config.modo) throw noExiste();
        return existente;
      }
      if (!d.variante) {
        const text = tipo === 'texto' ? 'borrador = $4 AND texto IS NOT NULL' : '(borrador = $4 OR reutilizable) AND imagen = asistencia_solicitud.id';
        const { rows: [reuso] } = await db.query(
          `SELECT * FROM asistencia_solicitud WHERE productor = $1 AND clave = $2 AND tipo = $3
           AND ${text} AND proveedor = $5 AND estado = 'lista' ORDER BY creada DESC LIMIT 1`,
          [id, d.clave, tipo, d.borrador, config.modo],
        );
        if (reuso) {
          const { rows: [fila] } = await db.query(
            `INSERT INTO asistencia_solicitud (id, borrador, productor, tipo, nombre, clave, proveedor, estado, imagen, texto)
             VALUES ($1,$2,$3,$4,$5,$6,$7,'lista',$8,$9) RETURNING *`,
            [d.solicitud, d.borrador, id, tipo, d.nombre, d.clave, config.modo, reuso.imagen, reuso.texto],
          );
          return fila;
        }
      }
      const enCurso = await db.query(
        `SELECT id FROM asistencia_solicitud WHERE productor = $1 AND tipo = $2 AND proveedor = $3
         AND estado = 'pendiente' AND ${PENDIENTE} LIMIT 1`, [id, tipo, config.modo],
      );
      if (enCurso.rowCount) throw errores.conflicto('IA_EN_CURSO', 'Una sugerencia todavía se está preparando. Espere un momento.');
      if (!config.sinCuotasDiarias || config.pruebaUnaImagen) {
        const { rows: [usos] } = await db.query(
          `SELECT count(*)::int AS total, count(*) FILTER (WHERE productor = $1)::int AS cuenta
           FROM asistencia_solicitud WHERE consumo AND tipo = $2 AND proveedor = $3
           AND ($4::boolean OR creada >= (date_trunc('day', now() AT TIME ZONE 'America/Bogota') AT TIME ZONE 'America/Bogota'))`,
          [id, tipo, config.modo, config.pruebaUnaImagen === true],
        );
        const [cuenta, global] = config.limites[tipo];
        if (usos.cuenta >= cuenta || usos.total >= global) {
          const limite = config.pruebaUnaImagen ? 'de una imagen en esta prueba' : 'diario de sugerencias';
          throw new HttpError(429, 'IA_LIMITE', `Se alcanzó el límite ${limite}. Puede continuar manualmente.`);
        }
      }
      await db.query(
        `INSERT INTO asistencia_solicitud (id,borrador,productor,tipo,nombre,clave,proveedor,estado,consumo,variante)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'pendiente',true,$8)`,
        [d.solicitud, d.borrador, id, tipo, d.nombre, d.clave, config.modo, d.variante],
      );
      return null;
    });
  }

  async function previa(fila) {
    const { foto } = await almacen.leer(fila.imagen, true).catch(() => { throw noExiste(); });
    return {
      id: fila.id, nombre: fila.nombre, uri: `data:image/jpeg;base64,${foto.buffer.toString('base64')}`,
      origen: fila.proveedor === 'simulado' ? 'IA_SIMULADA' : 'IA',
      reutilizada: fila.imagen !== fila.id,
    };
  }

  async function generar(d, id, tipo) {
    const { estado, categoria, unidad, descripcion } = tipo === 'texto' ? reglaLocal(d.normalizado) : {};
    const fallback = (codigo) => ({
      estado, local: true, fuente: 'local',
      ...(estado === 'reconocido' ? { categoria, unidad, descripcion } : {}),
      ...(estado === 'ambiguo' ? { ambiguo: true } : {}),
      ...(codigo ? { aviso: FALLAS[codigo], codigoAviso: codigosPublicos[codigo] } : {}),
    });
    if (tipo === 'texto' && config.pruebaUnaImagen) return fallback();
    if (!activada) {
      if (tipo === 'texto') return fallback('configuracion');
      throw errorProveedor('configuracion');
    }
    const anterior = await reservar({ d, id, tipo });
    if (anterior?.estado === 'lista') return tipo === 'texto' ? anterior.texto : previa(anterior);
    if (anterior) {
      if (anterior.estado === 'pendiente' && anterior.vigente) throw errores.conflicto('IA_EN_CURSO', 'La sugerencia todavía se está preparando.');
      const codigo = Object.hasOwn(codigosPublicos, anterior.error) ? anterior.error : 'proveedor';
      if (tipo === 'texto') return fallback(codigo);
      throw errorProveedor(codigo);
    }
    try {
      if (tipo === 'texto') {
        const candidata = validarSugerencias(await proveedor.texto(d));
        const texto = estado === 'reconocido' && (candidata.estado !== 'reconocido' || candidata.categoria !== categoria)
          ? fallback()
          : { ...candidata, fuente: config.modo === 'simulado' ? 'simulada' : 'ia' };
        await pool.query("UPDATE asistencia_solicitud SET estado = 'lista', texto = $2 WHERE id = $1", [d.solicitud, texto]);
        return texto;
      }
      let alternativa = 0;
      if (d.variante) {
        const { rows: [variantes] } = await pool.query(
          `SELECT count(*)::int AS total FROM asistencia_solicitud
           WHERE productor = $1 AND borrador = $2 AND clave = $3 AND proveedor = $4 AND variante AND consumo`,
          [id, d.borrador, d.clave, config.modo],
        );
        alternativa = Math.max(0, variantes.total - 1);
      }
      const recorte = config.modo === 'simulado' && d.variante ? 0.08 + (alternativa % 3) * 0.04 : 0;
      const fotos = await normalizar(await proveedor.imagen({ ...d, alternativa }), limitesFotos, recorte);
      await almacen.guardar(d.solicitud, fotos);
      const { rows: [lista] } = await pool.query(
        "UPDATE asistencia_solicitud SET estado = 'lista', imagen = id WHERE id = $1 RETURNING *", [d.solicitud],
      );
      return previa(lista);
    } catch (err) {
      const codigo = err instanceof ErrorProveedor ? err.codigo : 'proveedor';
      await pool.query("UPDATE asistencia_solicitud SET estado = 'fallida', error = $2 WHERE id = $1", [d.solicitud, codigo]);
      if (tipo === 'texto') return fallback(codigo);
      await almacen.eliminar(d.solicitud).catch(() => {});
      throw errorProveedor(codigo);
    }
  }

  return {
    activada,
    sugerir(usuario, body, tipo) {
      const d = validar(body, tipo);
      const clave = JSON.stringify([usuario.id, d.borrador, d.solicitud, d.clave, tipo, d.variante]);
      if (trabajos.has(clave)) return trabajos.get(clave);
      const promesa = generar(d, usuario.id, tipo).finally(() => trabajos.delete(clave));
      trabajos.set(clave, promesa);
      return promesa;
    },
    async biblioteca(usuario, pagina) {
      if (!Number.isSafeInteger(pagina) || pagina < 0 || pagina > 1000) throw errores.datosInvalidos('Página inválida.');
      const { rows } = await pool.query(
        `SELECT id, nombre, proveedor FROM asistencia_solicitud WHERE productor = $1
         AND reutilizable AND estado = 'lista' AND imagen = id ORDER BY creada DESC, id DESC LIMIT 21 OFFSET $2`,
        [usuario.id, pagina * 20],
      ).catch((err) => { if (err.code === '42P01') return { rows: [] }; throw err; });
      return { imagenes: rows.slice(0, 20).map((r) => ({ id: r.id, nombre: r.nombre, origen: r.proveedor === 'simulado' ? 'IA_SIMULADA' : 'IA' })),
        siguiente: rows.length > 20 ? pagina + 1 : null };
    },
    async cargarImagenGuardada(usuario, { borrador, solicitud, imagen } = {}) {
      if (![borrador, solicitud, imagen].every(esUuid)) throw errores.datosInvalidos('La selección de imagen no es válida.');
      const fila = await transaccion(async (db) => {
        await db.query('SELECT pg_advisory_xact_lock($1)', [BLOQUEO_CUOTA.imagen]);
        const { rows: [guardada] } = await db.query(
          `SELECT * FROM asistencia_solicitud WHERE id = $1 AND productor = $2 AND reutilizable
           AND estado = 'lista' AND imagen = id`, [imagen, usuario.id],
        );
        if (!guardada) throw noExiste();
        await db.query('INSERT INTO asistencia_borrador (id, productor) VALUES ($1, $2) ON CONFLICT DO NOTHING', [borrador, usuario.id]);
        const { rowCount: propia } = await db.query('SELECT id FROM asistencia_borrador WHERE id = $1 AND productor = $2', [borrador, usuario.id]);
        if (!propia) throw noExiste();
        await db.query(
          `INSERT INTO asistencia_solicitud (id,borrador,productor,tipo,nombre,clave,proveedor,estado,imagen)
           VALUES ($1,$2,$3,'imagen',$4,$5,$6,'lista',$7) ON CONFLICT DO NOTHING`,
          [solicitud, borrador, usuario.id, guardada.nombre, guardada.clave, guardada.proveedor, imagen],
        );
        const { rows: [seleccion] } = await db.query(
          `SELECT * FROM asistencia_solicitud WHERE id = $1 AND borrador = $2 AND productor = $3
           AND imagen = $4 AND estado = 'lista'`, [solicitud, borrador, usuario.id, imagen],
        );
        if (!seleccion) throw noExiste();
        return seleccion;
      });
      return previa(fila);
    },
    async aceptar(usuario, { borrador, portada, anterior, reutilizar = false } = {}) {
      if (!esUuid(borrador) || (portada !== null ? !esUuid(portada) : !esUuid(anterior)) || typeof reutilizar !== 'boolean') {
        throw errores.datosInvalidos('La selección de portada no es válida.');
      }
      return transaccion(async (db) => {
        await db.query('SELECT pg_advisory_xact_lock($1)', [BLOQUEO_CUOTA.imagen]);
        const { rowCount } = await db.query('SELECT id FROM asistencia_borrador WHERE id = $1 AND productor = $2 FOR UPDATE', [borrador, usuario.id]);
        if (!rowCount) throw noExiste();
        if (portada) {
          const { rows: [seleccion] } = await db.query(
            `SELECT s.imagen FROM asistencia_solicitud s JOIN asistencia_solicitud i ON i.id = s.imagen
             WHERE s.id = $1 AND s.borrador = $2 AND s.productor = $3 AND s.estado = 'lista' AND i.estado = 'lista'
             FOR UPDATE OF i`,
            [portada, borrador, usuario.id],
          );
          if (!seleccion) throw noExiste();
          if (reutilizar) await db.query('UPDATE asistencia_solicitud SET reutilizable = true WHERE id = $1', [seleccion.imagen]);
        }
        if (portada) await db.query('UPDATE asistencia_borrador SET portada = $2, actualizado = now() WHERE id = $1', [borrador, portada]);
        else await db.query('UPDATE asistencia_borrador SET portada = NULL, actualizado = now() WHERE id = $1 AND portada = $2', [borrador, anterior]);
        return { guardada: true };
      });
    },
    async restaurar(usuario) {
      const { rows: [fila] } = await pool.query(
        `SELECT s.* FROM asistencia_borrador b JOIN asistencia_solicitud s ON s.id = b.portada
         WHERE b.productor = $1 AND NOT EXISTS (SELECT 1 FROM producto p WHERE p.id_producto = b.id)
         ORDER BY b.actualizado DESC LIMIT 1`, [usuario.id],
      ).catch((err) => { if (err.code === '42P01') return { rows: [] }; throw err; });
      return fila ? { borrador: fila.borrador, portada: await previa(fila) } : { borrador: null };
    },
    async paraPublicar(usuario, { id, nombre }, portada) {
      if (!esUuid(id) || !esUuid(portada)) throw noExiste();
      const { rows: [fila] } = await pool.query(
        `SELECT s.* FROM asistencia_borrador b JOIN asistencia_solicitud s ON s.id = b.portada
         WHERE b.id = $1 AND b.productor = $2 AND s.id = $3 AND s.estado = 'lista'`, [id, usuario.id, portada],
      );
      if (!fila || normalizarNombre(nombre) !== normalizarNombre(fila.nombre)) throw noExiste();
      const archivos = await almacen.leer(fila.imagen).catch(() => { throw noExiste(); });
      return { archivos, directorio: fila.proveedor === 'simulado' ? 'productos-ia-demo' : 'productos-ia' };
    },
    async limpiar() {
      const { rows } = await transaccion(async (db) => {
        await db.query('SELECT pg_advisory_xact_lock($1)', [BLOQUEO_CUOTA.imagen]);
        return db.query(
          `UPDATE asistencia_solicitud SET estado = 'vencida' WHERE id IN (
             SELECT i.id FROM asistencia_solicitud i
             WHERE i.tipo = 'imagen' AND (i.imagen IS NULL OR i.imagen = i.id) AND i.creada < now() - interval '2 days'
             AND i.error IS DISTINCT FROM 'limpia' AND NOT i.reutilizable AND NOT EXISTS (
               SELECT 1 FROM asistencia_borrador b JOIN asistencia_solicitud s ON s.id = b.portada WHERE s.imagen = i.id
             )
             ORDER BY i.creada LIMIT 50
           ) RETURNING id`,
        );
      });
      const borradas = await Promise.all(rows.map(({ id }) => almacen.eliminar(id).then(() => id).catch(() => null)));
      if (borradas.some(Boolean)) {
        await pool.query("UPDATE asistencia_solicitud SET error = 'limpia' WHERE id = ANY($1::uuid[]) AND estado = 'vencida'", [borradas.filter(Boolean)]);
      }
    },
  };
}

module.exports = { crearAsistencia, normalizarNombre };
