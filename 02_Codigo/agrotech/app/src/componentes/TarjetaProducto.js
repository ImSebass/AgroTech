import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { categoria, unidad } from '../datos/catalogo';
import { formatoCantidad, formatoPesos } from '../utilidades/formato';
import { EtiquetaEstado } from './EtiquetaEstado';
import { Icono } from './Icono';
import { Precio } from './Precio';
import { OrigenPortada, textoOrigenPortada } from './OrigenPortada';
import { useEstrecho } from '../hooks/useEstrecho';
import { colores, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo } from '../tema/tema';

const ESTADOS = {
  ACTIVA: { texto: 'Activa', tipo: 'exito', icono: 'aprobado' },
  AGOTADA: { texto: 'Agotada', tipo: 'error', icono: 'alerta' },
  PAUSADA: { texto: 'Pausada', tipo: 'neutro', icono: 'pendiente' },
};

/** Estado en la cola del teléfono (CU-17): siempre con icono y texto, nunca solo color (RNF-02). */
export const ESTADOS_SYNC = {
  PENDIENTE: { icono: 'espera', texto: 'Pendiente por sincronizar', tipo: 'pendiente' },
  ENVIANDO: { icono: 'reintentar', texto: 'Enviando…', tipo: 'info' },
  CON_ERROR: { icono: 'alerta', texto: 'Con error', tipo: 'error' },
};

export function EstadoSync({ sync }) {
  const e = ESTADOS_SYNC[sync.estado] || ESTADOS_SYNC.PENDIENTE;
  return <EtiquetaEstado tipo={e.tipo} icono={e.icono} texto={e.texto} testID="estado-sync" />;
}

export function EstadoProducto({ estado }) {
  const e = ESTADOS[estado] || ESTADOS.PAUSADA;
  return <EtiquetaEstado tipo={e.tipo} icono={e.icono} texto={e.texto} />;
}

/**
 * Foto con respaldo: debajo siempre está el dibujo de la categoría sobre neblina, que se ve mientras la foto carga
 * (conexión lenta) o si no hay foto. Si la carga falla (archivo inexistente o dañado, error del servidor, sin conexión),
 * la foto se retira y queda solo el respaldo, nunca otra imagen. El fallo vale para esa dirección: si la foto cambia, se
 * vuelve a intentar (AT-08-002).
 * Con `nombre` (la ficha, donde la foto es un elemento propio para el lector de pantalla) la caja se anuncia como imagen:
 * «Foto de <nombre>» si hay foto y «<nombre>: sin foto» con el respaldo. Sin `nombre` (tarjeta, carrito, edición) la foto
 * es decorativa: el contenedor ya nombra el producto y no se anuncia ninguna imagen.
 */
export function FotoProducto({ uri, codigoCategoria, style, nombre }) {
  const [fallida, setFallida] = useState(null);
  const [anterior, setAnterior] = useState(uri);
  if (uri !== anterior) {
    // Cambió la foto: se olvida el fallo anterior durante el render, sin efecto (https://react.dev/learn/you-might-not-need-an-effect).
    setAnterior(uri);
    setFallida(null);
  }
  const mostrar = Boolean(uri) && fallida !== uri;
  const anuncio = nombre
    ? { accessible: true, accessibilityRole: 'image', accessibilityLabel: mostrar ? `Foto de ${nombre}` : `${nombre}: sin foto` }
    : {};
  return (
    <View style={[styles.fotoCaja, style]} testID="foto-producto" {...anuncio}>
      <Icono nombre={categoria(codigoCategoria).icono} tamano={tamanoIcono.xl} color={colores.textoSecundario} />
      {mostrar ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          onError={() => setFallida(uri)}
          testID="foto-producto-imagen"
        />
      ) : null}
    </View>
  );
}

/**
 * Tarjeta del catálogo (wireframe 3) y de "Mis productos".
 * Lo que decide la compra, en orden de lectura: foto, nombre, la tablilla de precio por unidad, cuánto hay y de dónde viene.
 */
export function TarjetaProducto({ producto, onPress, mostrarEstado = false, compacta = false }) {
  // En la lista (Mis productos) la foto va a la izquierda; con poco ancho útil (letra al 200 %) la tarjeta se apila,
  // con la foto a todo el ancho, en vez de dejar los datos en una columna de pocos píxeles (AT-08-001).
  const estrecho = useEstrecho();
  const enFila = compacta && !estrecho;
  const u = unidad(producto.unidad);
  const sync = producto.sync ? `, ${(ESTADOS_SYNC[producto.sync.estado] || ESTADOS_SYNC.PENDIENTE).texto}` : '';
  // CU-12: con «Cerca de mí» la API trae la distancia al productor.
  const km = producto.distanciaKm !== undefined && producto.distanciaKm !== null ? `${String(producto.distanciaKm).replace('.', ',')} km` : null;
  const etiqueta = `${producto.nombre}, ${formatoPesos(producto.precio)} por ${u.singular}, ${formatoCantidad(producto.stock)} disponibles, ${producto.municipio}${km ? `, a ${km}` : ''}${sync}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[etiqueta, textoOrigenPortada(producto.origenFoto)].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tarjeta,
        enFila ? styles.tarjetaFila : compacta ? styles.tarjetaApilada : styles.tarjetaRejilla,
        pressed && styles.presionada,
      ]}
    >
      <FotoProducto uri={producto.miniaturaUrl} codigoCategoria={producto.categoria} style={enFila ? styles.fotoFila : styles.foto} />
      <View style={styles.cuerpo}>
        <Text style={styles.nombre}>{producto.nombre}</Text>
        <OrigenPortada origen={producto.origenFoto} />
        <Precio valor={producto.precio} unidad={u.nombre} />
        <View style={styles.dato}>
          <Icono nombre="producto" tamano={tamanoIcono.s} color={colores.textoSecundario} />
          <Text style={styles.detalle}>{formatoCantidad(producto.stock)} {producto.stock === 1 ? u.singular : u.plural}</Text>
        </View>
        <View style={styles.dato}>
          <Icono nombre="lugar" tamano={tamanoIcono.s} color={colores.textoSecundario} />
          <Text style={styles.detalle}>{producto.municipio}{km ? `, a ${km}` : ''}</Text>
        </View>
        {mostrarEstado && !(producto.sync && producto.sync.nueva) ? <EstadoProducto estado={producto.estado} /> : null}
        {mostrarEstado && producto.sync ? <EstadoSync sync={producto.sync} /> : null}
        {mostrarEstado && producto.sync && producto.sync.error ? (
          <Text style={styles.errorSync}>{producto.sync.error.mensaje}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    backgroundColor: colores.fondo, borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor,
    overflow: 'hidden', margin: espacio.xs,
  },
  presionada: { opacity: movimiento.opacidadPresionado, borderColor: colores.primario },
  // En la rejilla de 2 columnas cada tarjeta ocupa su mitad; en la lista vertical toma la altura de su contenido.
  tarjetaRejilla: { flex: 1 },
  tarjetaFila: { flexDirection: 'row', marginHorizontal: 0, marginVertical: espacio.s },
  tarjetaApilada: { marginHorizontal: 0, marginVertical: espacio.s },
  foto: { width: '100%', aspectRatio: 4 / 3 },
  fotoFila: { width: medida.fotoFila, alignSelf: 'stretch', minHeight: medida.fotoFila },
  fotoCaja: { backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cuerpo: { padding: espacio.m, paddingTop: espacio.s + espacio.xs, flex: 1, gap: espacio.xs + espacio.xxs },
  nombre: { ...tipo.cuerpoFuerte },
  dato: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  detalle: { ...tipo.pequeno, flexShrink: 1 },
  errorSync: { ...tipo.pequeno, color: colores.errorTexto },
});
