import { Platform } from 'react-native';

/**
 * Sistema de diseño «Plaza de mercado» (AT-07-001 · docs/diseno/SISTEMA_DE_DISENO.md).
 * Tinta café sobre blanco cal, verde cafetal para actuar y la tablilla de precio en maíz como único elemento memorable.
 * Alto contraste (AA comprobado en __tests__/tema.test.js), texto grande y áreas táctiles de al menos 48 dp (RNF-02).
 * Las claves del tema anterior se conservan con los valores nuevos, así las pantallas no rediseñadas heredan la paleta.
 */

/** Paleta base: 6 colores con nombre. */
export const paleta = Object.freeze({
  tintaCafe: '#2E2118',
  verdeCafetal: '#1E6B45',
  maiz: '#F2B705',
  neblina: '#EEF1EC',
  blancoCal: '#FFFFFF',
  achiote: '#B3261E',
});

export const colores = {
  // Texto
  texto: paleta.tintaCafe,
  textoSecundario: '#6B5A4B', // café medio
  textoSobrePrimario: paleta.blancoCal,
  // Fondos
  fondo: paleta.blancoCal,
  superficie: paleta.neblina,
  // Acción principal
  primario: paleta.verdeCafetal,
  primarioOscuro: '#14492F', // al tocar y texto sobre «brote»
  primarioClaro: '#E3F1E8', // «brote»: fondo de lo elegido
  // Bordes: `borde` cumple 3:1 para los controles (WCAG 1.4.11); `divisor` es solo decorativo
  borde: '#8A7A6A',
  divisor: '#D9DDD6',
  // Tablilla de precio y pendientes
  maiz: paleta.maiz,
  maizClaro: '#FFF4CC',
  // Estados (siempre con icono y texto, nunca solo color)
  enLinea: '#E3F1E8',
  enLineaTexto: '#14492F',
  sinSenal: '#FFF4CC',
  sinSenalTexto: '#6B4500',
  error: paleta.achiote,
  errorClaro: '#FBE9E7',
  errorTexto: '#8C1D18',
  info: '#1F4E8C', // azul chiva
  infoClaro: '#E6EEF8',
  deshabilitado: '#E4E2DD',
  deshabilitadoTexto: '#6B5A4B',
  sombra: paleta.tintaCafe,
  fondoModal: 'rgba(0,0,0,0.45)',
  // Calificaciones: estrella llena en ámbar tostado (3:1 sobre fondo como gráfico) y vacía con el borde
  estrella: '#8A5A00',
  estrellaVacia: '#8A7A6A',
  // Mosaicos del inicio del productor (tintes de la paleta)
  mosaicos: { publicar: '#E3F1E8', productos: '#FBE9E7', pedidos: '#FFF4CC', ventas: '#E6EEF8', mensajes: '#F1EAF4' },
};

/** Retícula de 4. */
export const espacio = { xxs: 2, xs: 4, s: 8, m: 16, l: 24, xl: 32, xxl: 48 };

export const toque = {
  minimo: 48, // dp, mínimo accesible en todo control
  boton: 56,
};

/** Escala tipográfica (sp). El tamaño de letra del teléfono la escala. */
export const texto = {
  pequeno: 15,
  base: 18,
  titulo: 22,
  grande: 28,
  precio: 34,
  icono: 36,
};

/** Medidas fijas de componentes (dp). */
export const medida = {
  fotoFila: 112, fotoMiniatura: 72, cantidadEntrada: 88, circuloVacio: 72, fichaFotoMax: 360, avatar: 48, botonCompraMin: 200,
  // Ancho útil (dp divididos por la escala de letra) por debajo del cual la pantalla se reacomoda: una columna en el
  // catálogo, barra inferior en dos filas, indicador de conexión compacto. Un teléfono de 412 dp con la letra al 200 %
  // queda en 206: estrecho. Una columna de texto junto a un icono no baja de `columnaTexto` antes de pasar debajo.
  anchoEstrecho: 360, columnaTexto: 160,
  // AT-08-001: resto de pantallas.
  contenidoMax: 960, // ancho máximo del contenido en pantallas anchas (tableta, web)
  fotoMediana: 96, // foto de la publicación en editar y en la revisión de reportes
  avatarGrande: 96, // iniciales del perfil
  marcaCasilla: 32, // cuadro de la casilla de verificación
  contador: 28, // círculo del contador de no leídos
  entradaChatMax: 140, // alto máximo del campo de mensaje antes de desplazar
  grafico: 140, // alto de las barras de ventas por mes
  barraProgreso: 8, // barra de proporción en ventas por producto
  barraMinima: 3, // alto mínimo de una barra con valor para que se vea
  fotoSubirMin: 120, // área para tomar o elegir la foto al publicar
};

/** Tamaños de icono (dp): acompañan a la escala tipográfica. */
export const tamanoIcono = { xs: 14, s: 16, m: 22, l: 26, xl: 44 };

export const interlinea = { pequeno: 20, base: 26, titulo: 28, grande: 34, precio: 38 };

/** Grosores de borde (dp): fino para tarjetas y divisores, control para lo que se toca o se elige, franja para avisos. */
export const grosor = { fino: 1, control: 2, franja: 6 };

/** Radios con jerarquía: papel, control, tarjeta y pastilla. */
export const radio = { tablilla: 4, control: 12, tarjeta: 20, pastilla: 999 };

/** Un solo nivel de sombra, para las barras fijas que flotan sobre la lista. */
export const elevacion = {
  barra: Platform.select({
    web: { boxShadow: '0px -2px 12px rgba(46, 33, 24, 0.12)' },
    default: { elevation: 8, shadowColor: colores.sombra, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: -2 } },
  }),
};

/** Respuesta al toque: se reduce un poco y se oscurece. Sin animaciones decorativas. */
export const movimiento = { escalaPresionado: 0.97, opacidadPresionado: 0.85, escalaActual: 1.15 };

/** La tablilla va levemente torcida, como clavada a mano en el bulto. */
export const inclinacionTablilla = '-1.5deg';

/**
 * Familias (SIL OFL 1.1, empaquetadas con @expo-google-fonts; las carga src/tema/fuentes.js).
 * En la web se añade una pila de respaldo por si la fuente aún no llegó.
 */
const familia = (nombre) => (Platform.OS === 'web' ? `"${nombre}", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` : nombre);
export const fuentes = {
  cuerpo: familia('AtkinsonHyperlegible_400Regular'),
  cuerpoFuerte: familia('AtkinsonHyperlegible_700Bold'),
  display: familia('BricolageGrotesque_700Bold'),
  displayFuerte: familia('BricolageGrotesque_800ExtraBold'),
};

/** Estilos de texto listos para usar (la familia ya lleva el peso; no se combina con fontWeight). */
export const tipo = {
  pequeno: { fontFamily: fuentes.cuerpo, fontSize: texto.pequeno, lineHeight: interlinea.pequeno, color: colores.textoSecundario },
  pequenoFuerte: { fontFamily: fuentes.cuerpoFuerte, fontSize: texto.pequeno, lineHeight: interlinea.pequeno, color: colores.texto },
  cuerpo: { fontFamily: fuentes.cuerpo, fontSize: texto.base, lineHeight: interlinea.base, color: colores.texto },
  cuerpoFuerte: { fontFamily: fuentes.cuerpoFuerte, fontSize: texto.base, lineHeight: interlinea.base, color: colores.texto },
  titulo: { fontFamily: fuentes.display, fontSize: texto.titulo, lineHeight: interlinea.titulo, color: colores.texto },
  grande: { fontFamily: fuentes.displayFuerte, fontSize: texto.grande, lineHeight: interlinea.grande, color: colores.texto },
  precio: { fontFamily: fuentes.displayFuerte, fontSize: texto.precio, lineHeight: interlinea.precio, color: colores.texto },
};

/**
 * Pares de texto (o borde) y fondo que usa el sistema. La prueba de contraste los recorre todos:
 * 4,5:1 para el texto y 3:1 para los bordes de los controles (WCAG 2.2 AA).
 */
export const PARES_CONTRASTE = [
  { uso: 'Texto principal sobre fondo', texto: colores.texto, fondo: colores.fondo },
  { uso: 'Texto principal sobre superficie', texto: colores.texto, fondo: colores.superficie },
  { uso: 'Texto secundario sobre fondo', texto: colores.textoSecundario, fondo: colores.fondo },
  { uso: 'Texto secundario sobre superficie', texto: colores.textoSecundario, fondo: colores.superficie },
  { uso: 'Botón primario (blanco sobre verde cafetal)', texto: colores.textoSobrePrimario, fondo: colores.primario },
  { uso: 'Botón primario al tocar', texto: colores.textoSobrePrimario, fondo: colores.primarioOscuro },
  { uso: 'Verde cafetal sobre fondo (botón secundario, enlaces)', texto: colores.primario, fondo: colores.fondo },
  { uso: 'Verde cafetal sobre superficie', texto: colores.primario, fondo: colores.superficie },
  { uso: 'Elegido (verde oscuro sobre brote)', texto: colores.primarioOscuro, fondo: colores.primarioClaro },
  { uso: 'Texto principal sobre brote (pago aprobado)', texto: colores.texto, fondo: colores.primarioClaro },
  { uso: 'Tablilla de precio (tinta café sobre maíz)', texto: colores.texto, fondo: colores.maiz },
  { uso: 'En línea', texto: colores.enLineaTexto, fondo: colores.enLinea },
  { uso: 'Sin señal y pendiente', texto: colores.sinSenalTexto, fondo: colores.sinSenal },
  { uso: 'Error sobre fondo', texto: colores.error, fondo: colores.fondo },
  { uso: 'Error sobre rosa achiote', texto: colores.errorTexto, fondo: colores.errorClaro },
  { uso: 'Información sobre azul claro', texto: colores.info, fondo: colores.infoClaro },
  { uso: 'Información sobre fondo', texto: colores.info, fondo: colores.fondo },
  { uso: 'Deshabilitado', texto: colores.deshabilitadoTexto, fondo: colores.deshabilitado },
  { uso: 'Texto principal sobre mosaico de pedidos', texto: colores.texto, fondo: colores.mosaicos.pedidos },
  { uso: 'Texto principal sobre mosaico de mensajes', texto: colores.texto, fondo: colores.mosaicos.mensajes },
  { uso: 'Estrella de calificación sobre fondo', texto: colores.estrella, fondo: colores.fondo },
  { uso: 'Estrella de calificación sobre maíz claro', texto: colores.estrella, fondo: colores.maizClaro, minimo: 3 },
  { uso: 'Texto principal sobre maíz claro (por atender)', texto: colores.texto, fondo: colores.maizClaro },
  { uso: 'Texto secundario sobre maíz claro', texto: colores.textoSecundario, fondo: colores.maizClaro },
  { uso: 'Blanco sobre achiote (contador de no leídos)', texto: colores.textoSobrePrimario, fondo: colores.error },
  { uso: 'Burbuja propia del chat (verde oscuro sobre brote)', texto: colores.texto, fondo: colores.primarioClaro },
  { uso: 'Texto principal sobre mosaico de productos', texto: colores.texto, fondo: colores.mosaicos.productos },
  { uso: 'Texto principal sobre mosaico de ventas', texto: colores.texto, fondo: colores.mosaicos.ventas },
  { uso: 'Detalle secundario sobre los mosaicos más oscuros', texto: colores.textoSecundario, fondo: colores.mosaicos.mensajes },
  { uso: 'Error sobre mosaico de pedidos (pendientes por atender)', texto: colores.errorTexto, fondo: colores.mosaicos.pedidos },
  { uso: 'Aviso flotante (blanco sobre tinta café)', texto: colores.textoSobrePrimario, fondo: colores.texto },
  { uso: 'Borde de controles sobre fondo', texto: colores.borde, fondo: colores.fondo, minimo: 3 },
  { uso: 'Borde de controles sobre superficie', texto: colores.borde, fondo: colores.superficie, minimo: 3 },
];
