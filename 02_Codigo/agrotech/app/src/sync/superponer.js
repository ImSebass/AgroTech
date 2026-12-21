/**
 * Superpone a los datos del servidor los cambios que siguen en la cola del teléfono (CU-17 paso 2):
 * el productor ve lo que hizo sin señal, marcado como "Pendiente por sincronizar" o "Con error".
 */
const estadoSync = (op) => ({ estado: op.estado, error: op.error, idOperacion: op.id, tipo: op.tipo });

/** Publicación provisional armada con lo que está en la cola (aún no existe en el servidor). */
export function productoProvisional(op, usuario) {
  const d = op.payload;
  return {
    id: d.id,
    nombre: d.nombre,
    descripcion: d.descripcion || null,
    categoria: d.categoria,
    unidad: d.unidad,
    precio: d.precio,
    stock: d.stock,
    municipio: d.municipio,
    estado: 'ACTIVA',
    version: 0,
    fotoUrl: op.archivos && op.archivos.foto,
    miniaturaUrl: op.archivos && op.archivos.miniatura,
    ...(d.portadaIA ? { origenFoto: d.origenPortadaIA } : {}),
    fechaPublicacion: op.creadoEn,
    actualizadoEn: op.creadoEn,
    productor: { id: usuario.id, nombre: `${usuario.nombres} ${(usuario.apellidos || ' ').charAt(0)}.`, verificado: !!usuario.verificado, calificacion: { promedio: null, total: 0 } },
    sync: { ...estadoSync(op), nueva: true },
  };
}

const CAMPOS_EDITABLES = ['nombre', 'descripcion', 'precio', 'stock'];

/** Estado tras un cambio de cantidad: 0 agota una publicación activa y >0 reactiva una agotada (no toca las pausadas). */
function estadoPorStock(estado, stock) {
  if (stock === 0 && estado === 'ACTIVA') return 'AGOTADA';
  if (stock > 0 && estado === 'AGOTADA') return 'ACTIVA';
  return estado;
}

/** CU-10 A4: mismo resultado que PATCH /productos/{id}/estado en el servidor. */
function estadoPorAccion(estado, accion, stock) {
  if (accion === 'PAUSAR') return 'PAUSADA';
  if (accion === 'RETIRAR') return 'INACTIVA';
  if (accion === 'REACTIVAR') return Number(stock) === 0 ? 'AGOTADA' : 'ACTIVA';
  return estado;
}

/**
 * Aplica, en orden, las operaciones en cola de una publicación: ediciones (nombre, descripción, precio y cantidad) y
 * cambios de estado (pausar, reactivar, retirar). R-27 (AT-05-002): antes solo se reflejaban precio y cantidad.
 * Las operaciones con error no se aplican (prevalece el servidor); la marca de sincronización es la de la última.
 */
export function conCola(producto, ops) {
  if (!producto) return producto;
  const propias = ops.filter((o) => o.idEntidad === producto.id && (o.tipo === 'EDITAR' || o.tipo === 'ESTADO'));
  if (!propias.length) return producto;
  let resultado = { ...producto };
  for (const o of propias) {
    if (o.estado === 'CON_ERROR') continue;
    const d = o.payload || {};
    if (o.tipo === 'EDITAR') {
      for (const campo of CAMPOS_EDITABLES) if (d[campo] !== undefined) resultado[campo] = d[campo];
      if (d.stock !== undefined) resultado.estado = estadoPorStock(resultado.estado, d.stock);
    } else {
      resultado.estado = estadoPorAccion(resultado.estado, d.accion, resultado.stock);
    }
  }
  resultado = { ...resultado, sync: estadoSync(propias[propias.length - 1]) };
  return resultado;
}

/** "Mis productos": primero lo que aún no llega al servidor, luego lo publicado con sus ediciones en cola. */
export function misProductosConCola(productos, ops, usuario) {
  const ids = new Set(productos.map((p) => p.id));
  const nuevas = ops
    .filter((o) => o.entidad === 'PRODUCTO' && o.tipo === 'CREAR' && !ids.has(o.idEntidad))
    .reverse()
    .map((o) => productoProvisional(o, usuario));
  return [...nuevas, ...productos.map((p) => conCola(p, ops))];
}
