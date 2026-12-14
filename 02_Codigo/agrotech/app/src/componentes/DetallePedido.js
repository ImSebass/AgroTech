import { StyleSheet, Text, View } from 'react-native';
import { Chip, ESTADOS_PAGO, ESTADOS_PEDIDO, LineaTiempo } from './EstadoPedido';
import { Icono } from './Icono';
import { Precio } from './Precio';
import { fechaCorta, textoFranja } from './TarjetaPedido';
import { unidad as datosUnidad } from '../datos/catalogo';
import { formatoCantidad, formatoPesos } from '../utilidades/formato';
import { colores, espacio, grosor, radio, tamanoIcono, tipo } from '../tema/tema';

/** Comprobante del pedido (CU-04 paso 4) y detalle para ambas partes (CU-13, CU-15). */
export function DetallePedido({ pedido, contraparte }) {
  return (
    <View>
      <Text style={styles.titulo} accessibilityRole="header">Pedido a {contraparte}</Text>
      <Text style={styles.sub}>Hecho el {fechaCorta(pedido.fecha)}, número {pedido.id.slice(0, 8).toUpperCase()}</Text>
      <LineaTiempo estado={pedido.estado} />
      {pedido.estado === 'CANCELADO' && pedido.motivoCancelacion ? <Text style={styles.motivo}>Motivo: {pedido.motivoCancelacion}</Text> : null}

      <View style={styles.caja}>
        {pedido.items.map((i) => {
          const u = datosUnidad(i.unidad);
          return (
            <View key={i.idProducto} style={styles.item}>
              <Text style={styles.itemNombre}>{formatoCantidad(i.cantidad)} {i.cantidad === 1 ? u.singular : u.plural} de {i.nombre}</Text>
              <Text style={styles.itemValor}>{formatoPesos(i.subtotal)}</Text>
            </View>
          );
        })}
        <Text style={styles.nota}>Precios pactados al confirmar el pedido.</Text>
        <View style={[styles.item, styles.totalFila]}>
          <Text style={styles.totalTexto}>Total</Text>
          <Precio valor={pedido.total} testID="total-pedido" />
        </View>
      </View>

      <View style={styles.caja}>
        <View style={styles.dato}>
          <Icono nombre="lugar" tamano={tamanoIcono.m} color={colores.textoSecundario} />
          <Text style={styles.datoTexto}>{pedido.puntoEntrega}</Text>
        </View>
        <View style={styles.dato}>
          <Icono nombre={/tarde/i.test(pedido.franjaEntrega) ? 'tarde' : 'manana'} tamano={tamanoIcono.m} color={colores.textoSecundario} />
          <Text style={styles.datoTexto}>Entrega {textoFranja(pedido.franjaEntrega)}</Text>
        </View>
        <Chip def={ESTADOS_PAGO[pedido.estadoPago]} testID="estado-pago" />
      </View>

      {pedido.historial && pedido.historial.length ? (
        <View style={styles.caja}>
          <Text style={styles.subtitulo} accessibilityRole="header">Historial</Text>
          {pedido.historial.map((h) => {
            const e = ESTADOS_PEDIDO[h.estadoNuevo];
            return (
              <View key={`${h.estadoNuevo}-${h.fecha}`} style={styles.dato} accessible accessibilityLabel={`${e.texto}, ${fechaCorta(h.fecha)}`}>
                <Icono nombre={e.simbolo} tamano={tamanoIcono.s} color={colores.textoSecundario} />
                <Text style={styles.historialEstado}>{e.texto}</Text>
                <Text style={styles.historialFecha}>{fechaCorta(h.fecha)}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  titulo: { ...tipo.titulo },
  sub: { ...tipo.pequeno, marginBottom: espacio.s },
  motivo: { ...tipo.cuerpo, color: colores.errorTexto, marginBottom: espacio.s },
  caja: { backgroundColor: colores.superficie, borderRadius: radio.tarjeta, padding: espacio.m, marginVertical: espacio.s, gap: espacio.s },
  // Con la letra grande el valor (o la tablilla del total) baja debajo del nombre en vez de salirse.
  item: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: espacio.m },
  itemNombre: { ...tipo.cuerpo, flexGrow: 1, flexShrink: 1 },
  itemValor: { ...tipo.cuerpoFuerte },
  nota: { ...tipo.pequeno },
  totalFila: { borderTopWidth: grosor.fino, borderTopColor: colores.divisor, paddingTop: espacio.s },
  totalTexto: { ...tipo.titulo },
  dato: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
  datoTexto: { ...tipo.cuerpo, flex: 1 },
  subtitulo: { ...tipo.cuerpoFuerte },
  historialEstado: { ...tipo.pequenoFuerte, flex: 1 },
  historialFecha: { ...tipo.pequeno },
});
