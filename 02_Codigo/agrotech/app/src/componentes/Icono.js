import { MaterialDesignIcons } from '@react-native-vector-icons/material-design-icons';
import { colores } from '../tema/tema';

/**
 * Iconos del sistema de diseño: un solo juego vectorial (Material Design Icons, Apache 2.0, vía
 * @react-native-vector-icons, MIT), igual en todos los teléfonos. La fuente va empaquetada y la registra expo-font.
 * Los nombres son semánticos (lo que significan en AgroTech), no los del juego, para poder cambiarlo sin tocar pantallas.
 */
export const ICONOS = Object.freeze({
  carrito: 'cart-outline',
  agregarCarrito: 'cart-plus',
  pedidos: 'clipboard-text-outline',
  mensajes: 'message-text-outline',
  cuenta: 'account-circle-outline',
  buscar: 'magnify',
  cerrar: 'close',
  lugar: 'map-marker-outline',
  desplegar: 'chevron-down',
  filtros: 'tune-variant',
  radioMarcado: 'radiobox-marked',
  radioVacio: 'radiobox-blank',
  atras: 'arrow-left',
  verificado: 'check-decagram',
  estrella: 'star',
  candado: 'lock-outline',
  tarjeta: 'credit-card-outline',
  efectivo: 'cash',
  alerta: 'alert-circle-outline',
  info: 'information-outline',
  sinSenal: 'wifi-off',
  aprobado: 'check-circle-outline',
  rechazado: 'close-circle-outline',
  pendiente: 'clock-outline',
  espera: 'timer-sand',
  reintentar: 'refresh',
  menos: 'minus',
  mas: 'plus',
  manana: 'weather-sunny',
  tarde: 'weather-sunset',
  entrega: 'truck-delivery-outline',
  reportar: 'flag-outline',
  producto: 'package-variant-closed',
  brote: 'sprout',
  seguro: 'shield-check-outline',
  productor: 'storefront-outline',
  precio: 'tag-outline',
  // AT-08-001: resto de pantallas.
  publicar: 'camera-plus-outline',
  foto: 'camera-outline',
  galeria: 'image-outline',
  inventario: 'archive-outline',
  ventas: 'chart-bar',
  avisos: 'bell-outline',
  avisosNuevos: 'bell-badge-outline',
  perfil: 'account-outline',
  privacidad: 'shield-lock-outline',
  usuarios: 'account-group-outline',
  buscarUsuario: 'account-search-outline',
  bitacora: 'book-open-variant',
  supresion: 'delete-clock-outline',
  suspender: 'account-cancel-outline',
  ocultar: 'eye-off-outline',
  desestimar: 'minus-circle-outline',
  pausar: 'pause-circle-outline',
  reactivar: 'play-circle-outline',
  retirar: 'delete-outline',
  editar: 'pencil-outline',
  aceptar: 'check',
  leido: 'check-all',
  entregado: 'package-variant-closed-check',
  cancelado: 'cancel',
  enviar: 'send',
  siguiente: 'chevron-right',
  salir: 'logout',
  correo: 'email-outline',
  telefono: 'phone-outline',
  calendario: 'calendar-outline',
  historial: 'history',
  subir: 'arrow-up',
  bajar: 'arrow-down',
  estrellaVacia: 'star-outline',
  estrellaMedia: 'star-half-full',
  documento: 'file-document-outline',
  bandeja: 'inbox-outline',
  tendencia: 'trending-up',
  dinero: 'cash-multiple',
  // Categorías del catálogo
  tuberculos: 'sack-outline',
  hortalizas: 'carrot',
  frutas: 'fruit-cherries',
  granos: 'corn',
  cafe: 'coffee-outline',
  platano: 'palm-tree',
  lacteos: 'egg-outline',
  otros: 'basket-outline',
});

/**
 * Decorativo por defecto (oculto a los lectores de pantalla: el texto de al lado ya lo dice).
 * Con `etiqueta` se anuncia como imagen con ese nombre.
 */
export function Icono({ nombre, tamano = 24, color = colores.texto, etiqueta, style, testID }) {
  const glifo = ICONOS[nombre] || nombre;
  const accesible = etiqueta
    ? { accessible: true, accessibilityRole: 'image', accessibilityLabel: etiqueta }
    : { accessible: false, importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true, 'aria-hidden': true };
  return <MaterialDesignIcons name={glifo} size={tamano} color={color} style={style} testID={testID} {...accesible} />;
}
