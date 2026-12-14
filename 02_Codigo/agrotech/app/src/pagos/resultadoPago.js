import { guardarMeta, leerMeta } from '../local/baseLocal';

/**
 * AT-05-001 · Pago en línea con Wompi en la app (CU-22).
 * La app nunca decide el resultado con los parámetros del enlace de retorno: el `id` solo sirve para que el backend
 * consulte la transacción en Wompi (consulta activa) y compruebe referencia, monto y moneda.
 */

const ID_TRANSACCION = /^[A-Za-z0-9_-]{1,64}$/;
const ID_PEDIDO = /^[A-Za-z0-9_-]{1,64}$/;
const CLAVE_PAGO_EN_CURSO = 'pago_en_curso';

/** Id de la transacción en el enlace agrotech://consumidor/pago?id=…, o null si falta o tiene un formato no válido. */
export function idTransaccionDeRetorno(url) {
  if (typeof url !== 'string') return null;
  const i = url.indexOf('?');
  if (i < 0) return null;
  const id = new URLSearchParams(url.slice(i + 1)).get('id');
  return idTransaccionValido(id);
}

/**
 * ¿La URL es el retorno de Wompi (…/consumidor/pago?id=…)? Devuelve el id de la transacción o null.
 * Sirve para el arranque en frío: mientras se lee la sesión, la ruta protegida no existe y el enlace se pierde.
 */
export function idTransaccionDeUrlInicial(url) {
  if (typeof url !== 'string') return null;
  const ruta = url.split('?')[0].replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^\/+|\/+$/g, '');
  return ruta === 'consumidor/pago' || ruta.endsWith('/--/consumidor/pago') ? idTransaccionDeRetorno(url) : null;
}

export function idTransaccionValido(id) {
  return typeof id === 'string' && ID_TRANSACCION.test(id) ? id : null;
}

/**
 * Resultado que se muestra al consumidor a partir de la respuesta de POST /pagos/pedidos/{id}/verificar
 * (o del error de la petición). `estado` resume: APROBADO, RECHAZADO, ANULADO, PENDIENTE, SIN_CONEXION o ERROR.
 */
export function resultadoDeVerificacion(respuesta, error) {
  if (error) {
    if (error.codigo === 'SIN_CONEXION') {
      return {
        estado: 'SIN_CONEXION', tipo: 'sinSenal',
        mensaje: 'Sin conexión: no se pudo confirmar el pago. Si ya pagó, su dinero no se pierde. Vuelva a verificar cuando tenga señal.',
      };
    }
    return { estado: 'ERROR', tipo: 'error', mensaje: error.mensaje || error.message || 'No se pudo verificar el pago. Intente de nuevo en unos minutos.' };
  }
  switch (respuesta && respuesta.estadoPago) {
    case 'APROBADO':
      return { estado: 'APROBADO', tipo: 'exito', mensaje: 'Pago aprobado. El productor ya puede aceptar su pedido.' };
    case 'RECHAZADO':
      return { estado: 'RECHAZADO', tipo: 'error', mensaje: 'El pago fue rechazado. Puede intentar de nuevo o pagar contra entrega.' };
    case 'ANULADO':
      return { estado: 'ANULADO', tipo: 'error', mensaje: 'El pago fue anulado. Si le hicieron un cobro, la asociación le contactará para el reembolso.' };
    case 'NO_APLICA':
      return { estado: 'NO_APLICA', tipo: 'info', mensaje: 'Este pedido se paga contra entrega.' };
    default:
      return {
        estado: 'PENDIENTE', tipo: 'sinSenal',
        mensaje: 'Todavía no hay respuesta del pago. Deslice hacia abajo o pulse «Verificar pago» en unos minutos.',
      };
  }
}

/** Pedido cuyo pago se abrió en el navegador: permite volver a él si el enlace de retorno llega con la app cerrada. */
export async function recordarPagoEnCurso(idPedido) {
  await guardarMeta(CLAVE_PAGO_EN_CURSO, idPedido);
}

export async function pagoEnCurso() {
  const id = await leerMeta(CLAVE_PAGO_EN_CURSO);
  return typeof id === 'string' && ID_PEDIDO.test(id) ? id : null;
}

export async function olvidarPagoEnCurso() {
  await guardarMeta(CLAVE_PAGO_EN_CURSO, null);
}
