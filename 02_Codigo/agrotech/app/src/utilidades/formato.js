/**
 * Formatos para Colombia sin depender de Intl (disponible de forma desigual en teléfonos de gama baja).
 */

/** 85000 → "$ 85.000" */
export function formatoPesos(n) {
  const entero = Math.round(Number(n) || 0);
  return `$ ${String(entero).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

/** 2.5 → "2,5" · 20 → "20" */
export function formatoCantidad(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const [ent, dec] = String(v).split('.');
  return `${ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${dec ? `,${dec}` : ''}`;
}

/** Texto escrito por el usuario → número. Acepta "85.000", "85000", "2,5". */
export function leerNumero(texto, { decimales = false } = {}) {
  const limpio = String(texto || '').replace(/[$\s]/g, '');
  if (!limpio) return Number.NaN;
  if (!decimales) return Number(limpio.replace(/\./g, ''));
  return Number(limpio.replace(/\./g, '').replace(',', '.'));
}

/** Iniciales para el avatar: «Rosa Peñaranda» da «RP»; sin nombre, «?». */
export function iniciales(nombre) {
  const partes = String(nombre || '').trim().split(/\s+/).filter(Boolean);
  return partes.length ? partes.slice(0, 2).map((p) => p[0]).join('').toUpperCase() : '?';
}

const dosDigitos = (n) => String(n).padStart(2, '0');

/** Fecha de la última sincronización (CU-17 paso 1): "hoy 10:42", "11/10 10:42" o "nunca". */
export function textoSincronizacion(iso, ahora = new Date()) {
  if (!iso) return 'nunca';
  const d = new Date(iso);
  const hora = `${dosDigitos(d.getHours())}:${dosDigitos(d.getMinutes())}`;
  const mismoDia = d.getFullYear() === ahora.getFullYear() && d.getMonth() === ahora.getMonth() && d.getDate() === ahora.getDate();
  return mismoDia ? `hoy ${hora}` : `${dosDigitos(d.getDate())}/${dosDigitos(d.getMonth() + 1)} ${hora}`;
}

/**
 * Códigos de la API (bitácora) en palabras: «INICIO_SESION» → «Inicio de sesión», «MODERACION_OCULTAR» →
 * «Moderación: ocultar», «CODIGO_ENVIADO» → «Código enviado». Lo que no está en la tabla se lee palabra por palabra,
 * con sus tildes, en minúscula y con la primera en mayúscula (AT-08-001: sin códigos en mayúsculas sostenidas).
 */
const FRASES_CODIGO = {
  INICIO_SESION: 'Inicio de sesión',
  RECUPERAR_CONTRASENA: 'Recuperación de contraseña',
  AUTORIZACION_DATOS: 'Autorización de datos personales',
  BLOQUEO_CUENTA: 'Bloqueo de la cuenta',
  SOLICITUD_SUPRESION: 'Solicitud de supresión de datos',
  SUPRESION_DATOS: 'Supresión de datos',
  PERFIL_FOTO: 'Foto de perfil',
  PANEL_ADMIN: 'Panel de administración',
  // ERR-47: estados de la transacción de Wompi (femenino en la API) con la concordancia de «pago».
  PAGO_APROBADA: 'Pago aprobado',
  PAGO_RECHAZADA: 'Pago rechazado',
  PAGO_ANULADA: 'Pago anulado',
  PAGO_ERROR: 'Pago con error',
  PAGO_PENDIENTE: 'Pago pendiente',
  PERFIL_ACTUALIZADO: 'Perfil actualizado',
};
// ERR-47: PERFIL_ACTUALIZADO guarda en «resultado» los campos cambiados (nombres de la API, separados por comas).
const CAMPOS_PERFIL = {
  nombres: 'nombres', apellidos: 'apellidos', telefono: 'teléfono', municipio: 'municipio',
  veredaDireccion: 'vereda o dirección', ubicacion: 'ubicación', coordenadas: 'ubicación', correo: 'correo',
};
const LISTA_DE_CAMPOS = /^[a-z][a-zA-Z]*(,[a-z][a-zA-Z]*)*$/;
const campo = (c) => CAMPOS_PERFIL[c] || c.replace(/([A-Z])/g, ' $1').toLowerCase();
const PREFIJOS_CODIGO = { MODERACION: 'Moderación', PAGO: 'Pago', PRODUCTO: 'Producto' };
const TILDES = {
  sesion: 'sesión', contrasena: 'contraseña', moderacion: 'moderación', supresion: 'supresión', autorizacion: 'autorización',
  codigo: 'código', revision: 'revisión', calificacion: 'calificación', publicacion: 'publicación', informacion: 'información',
};
const palabras = (codigo) => String(codigo).toLowerCase().split('_').filter(Boolean).map((p) => TILDES[p] || p).join(' ');
const conMayuscula = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

/** ERR-47: «1 pedido entregado», «3 pedidos entregados», «0 pedidos» (concordancia de número en textos y etiquetas). */
export function cantidadDePedidos(n, plural = '', singular = plural) {
  const uno = Number(n) === 1;
  const adjetivo = uno ? singular : plural;
  return `${n} ${uno ? 'pedido' : 'pedidos'}${adjetivo ? ` ${adjetivo}` : ''}`;
}

export function textoDeCodigo(codigo) {
  if (codigo === null || codigo === undefined || codigo === '') return '';
  if (LISTA_DE_CAMPOS.test(String(codigo))) return conMayuscula(String(codigo).split(',').map(campo).join(', '));
  const c = String(codigo).toUpperCase();
  if (FRASES_CODIGO[c]) return FRASES_CODIGO[c];
  const [prefijo, ...resto] = c.split('_');
  if (PREFIJOS_CODIGO[prefijo] && resto.length) return `${PREFIJOS_CODIGO[prefijo]}: ${palabras(resto.join('_'))}`;
  return conMayuscula(palabras(c));
}

/**
 * Títulos y textos de avisos que llegan de la API: la app no muestra emojis (se ven distinto en cada teléfono y faltan
 * en algunos Android) y corrige el punto doble que deja un nombre abreviado al final de una frase («Rosa P..»).
 */
const SELECTOR_EMOJI = String.fromCodePoint(0xfe0f); // se arma en tiempo de ejecución: el código fuente no lleva pictogramas

export function textoDeAviso(texto) {
  return String(texto || '')
    .split(SELECTOR_EMOJI).join('')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/(?<!\.)\.\.(?!\.)/g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
