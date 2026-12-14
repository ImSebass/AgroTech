import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icono } from './Icono';
import { colores, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo, toque } from '../tema/tema';

/** Acceso al chat del pedido (CU-05) con los mensajes sin leer (tablilla maíz, el mismo código que el carrito). */
export function BotonChat({ pedido, rol, contraparte }) {
  const router = useRouter();
  const n = pedido.mensajesSinLeer || 0;
  const cerrado = ['ENTREGADO', 'CANCELADO'].includes(pedido.estado);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Chat con ${contraparte}${n ? `, ${n} ${n === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}` : ''}`}
      onPress={() => router.push(`/${rol === 'PRODUCTOR' ? 'productor' : 'consumidor'}/chat/${pedido.id}`)}
      style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
    >
      <View style={styles.icono}>
        <Icono nombre="mensajes" tamano={tamanoIcono.l} color={colores.primarioOscuro} />
      </View>
      <View style={styles.cuerpo}>
        <Text style={styles.titulo}>Chat con {contraparte}</Text>
        <Text style={styles.detalle}>{cerrado ? 'Solo lectura' : 'Acuerden la entrega sin compartir su teléfono'}</Text>
      </View>
      {n ? <View style={styles.insignia}><Text style={styles.insigniaTexto}>{n}</Text></View> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boton: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: toque.boton, padding: espacio.m, marginBottom: espacio.m,
    borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor, backgroundColor: colores.fondo,
  },
  presionado: { opacity: movimiento.opacidadPresionado, borderColor: colores.primario },
  icono: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla, backgroundColor: colores.primarioClaro,
    alignItems: 'center', justifyContent: 'center',
  },
  cuerpo: { flex: 1, minWidth: 0 },
  titulo: { ...tipo.cuerpoFuerte },
  detalle: { ...tipo.pequeno },
  insignia: {
    minWidth: tamanoIcono.l, backgroundColor: colores.maiz, borderRadius: radio.tablilla,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.xs,
  },
  insigniaTexto: { ...tipo.pequenoFuerte, color: colores.texto },
});
