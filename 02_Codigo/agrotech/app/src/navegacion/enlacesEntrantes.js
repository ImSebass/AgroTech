/**
 * Objetivo 7 (AT-05-002) · Enlaces profundos (esquema `agrotech`).
 *
 * Un enlace que llega desde fuera de la app (otra app, el navegador, el retorno de Wompi) solo puede abrir las rutas
 * públicas declaradas aquí, con ids de formato válido y sin parámetros arbitrarios. Cualquier otra cosa lleva al inicio,
 * donde la sesión decide a qué pantalla va cada rol. Así un enlace no puede abrir, por ejemplo, la supresión de la cuenta,
 * el panel de administración o un formulario de reporte con datos fabricados.
 *
 * Los enlaces https universales quedan para el Bloque P, cuando exista el dominio.
 */
import { esExpoGo } from '../entorno/modo';

const SEGMENTO = /^[A-Za-z0-9-]{1,64}$/;
const INICIO = '/';

const FIJAS = new Set([
  'iniciar-sesion', 'registro', 'recuperar', // pantallas públicas de cuenta (grupo (auth)), sin parámetros
  'consumidor', 'consumidor/pedidos', 'productor', 'productor/pedidos',
]);
const CON_ID = new Set(['consumidor/producto', 'consumidor/productor', 'consumidor/pedido', 'productor/pedido']);

function idDeConsulta(consulta) {
  for (const parte of (consulta || '').split('&')) {
    const [clave, valor] = parte.split('=');
    if (clave !== 'id' || valor === undefined) continue;
    try {
      const id = decodeURIComponent(valor);
      return SEGMENTO.test(id) ? id : null;
    } catch {
      return null;
    }
  }
  return null;
}

/** Ruta interna segura para un enlace entrante (`agrotech://…` o una ruta `/…`); `'/'` si no está permitido. */
export function rutaDeEnlace(entrada) {
  if (typeof entrada !== 'string') return INICIO;
  let texto = entrada.trim();
  // AT-15-002 · Expo Go: los enlaces son exp://<host>:<puerto>/--/<ruta>. Solo en Expo Go, y la ruta pasa por las mismas
  // reglas de abajo; en el APK un enlace exp:// sigue llevando al inicio.
  if (esExpoGo()) {
    const expo = /^exps?:\/\/[^/?#]+\/--(\/.*)?$/i.exec(texto) || /^\/--(\/.*)?$/.exec(texto);
    if (expo) texto = expo[1] || '/';
  }
  if (/^agrotech:\/\//i.test(texto)) texto = `/${texto.slice('agrotech://'.length)}`;
  else if (/^[a-z][a-z0-9+.-]*:/i.test(texto)) return INICIO; // otro esquema (https, javascript, otra app…)
  if (!texto.startsWith('/')) return INICIO;

  const [ruta, consulta] = texto.split('?');
  const segmentos = ruta.split('/').filter(Boolean);
  if (!segmentos.every((s) => SEGMENTO.test(s))) return INICIO; // descarta '..', '%2F', caracteres raros
  if (!segmentos.length) return INICIO;

  const clave = segmentos.join('/');
  if (clave === 'consumidor/pago') {
    const id = idDeConsulta(consulta); // retorno de Wompi: informativo, la app verifica con el backend
    return id ? `/consumidor/pago?id=${id}` : INICIO;
  }
  if (FIJAS.has(clave)) return `/${clave}`;
  if (segmentos.length === 3 && CON_ID.has(segmentos.slice(0, 2).join('/'))) return `/${clave}`;
  return INICIO;
}
