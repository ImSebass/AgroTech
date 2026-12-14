import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Chip, ESTADOS_PAGO, ESTADOS_PEDIDO } from './EstadoPedido';
import { Icono } from './Icono';
import { unidad as datosUnidad } from '../datos/catalogo';
import { formatoCantidad, formatoPesos } from '../utilidades/formato';
import { colores, espacio, grosor, movimiento, radio, tamanoIcono, tipo } from '../tema/tema';

const fechaCorta = (iso) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const resumenItems = (items) => items
  .map((i) => `${formatoCantidad(i.cantidad)} ${datosUnidad(i.unidad)[i.cantidad === 1 ? 'singular' : 'plural']} de ${i.nombre}`)
  .join(', ');

/** La API devuelve la franja ya legible («Mañana», «Tarde»). */
export const textoFranja = (f) => `en la ${String(f || '').toLowerCase()}`;

/** Pedido en las listas de "Mis pedidos" (CU-15) y "Pedidos recibidos" (CU-13). */
export function TarjetaPedido({ pedido, contraparte, onPress }) {
  const pagoVisible = pedido.metodoPago === 'EN_LINEA';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Pedido de ${contraparte}, ${ESTADOS_PEDIDO[pedido.estado].texto}, total ${formatoPesos(pedido.total)}${pedido.mensajesSinLeer ? `, ${pedido.mensajesSinLeer} ${pedido.mensajesSinLeer === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tarjeta, pressed && styles.presionada]}
    >
      <View style={styles.fila}>
        <Text style={styles.contraparte}>{contraparte}</Text>
        <Text style={styles.total}>{formatoPesos(pedido.total)}</Text>
      </View>
      <Text style={styles.items}>{resumenItems(pedido.items)}</Text>
      <View style={styles.chips}>
        <Chip def={ESTADOS_PEDIDO[pedido.estado]} />
        {pagoVisible ? <Chip def={ESTADOS_PAGO[pedido.estadoPago]} /> : null}
        {pedido.mensajesSinLeer ? (
          <Chip def={{ tipo: 'info', simbolo: 'mensajes', texto: `${pedido.mensajesSinLeer} ${pedido.mensajesSinLeer === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}` }} />
        ) : null}
      </View>
      <View style={styles.pie}>
        <Icono nombre="pendiente" tamano={tamanoIcono.s} color={colores.textoSecundario} />
        <Text style={styles.fecha}>Último cambio {fechaCorta(pedido.actualizadoEn)}, entrega {textoFranja(pedido.franjaEntrega)}</Text>
      </View>
    </Pressable>
  );
}

export { fechaCorta };

const styles = StyleSheet.create({
  tarjeta: { borderRadius: radio.tarjeta, padding: espacio.m, marginBottom: espacio.m, backgroundColor: colores.fondo, borderWidth: grosor.fino, borderColor: colores.divisor, gap: espacio.xs },
  presionada: { opacity: movimiento.opacidadPresionado, borderColor: colores.primario },
  // Con letra grande el total baja de línea en lugar de apretar el nombre.
  fila: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: espacio.s },
  contraparte: { ...tipo.titulo, flexGrow: 1, flexShrink: 1 },
  total: { ...tipo.cuerpoFuerte, marginLeft: 'auto' },
  items: { ...tipo.pequeno, color: colores.texto },
  chips: { flexDirection: 'row', columnGap: espacio.s, flexWrap: 'wrap' },
  pie: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, marginTop: espacio.xs },
  fecha: { ...tipo.pequeno, flexShrink: 1 },
});
