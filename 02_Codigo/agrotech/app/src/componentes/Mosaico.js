import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icono } from './Icono';
import { colores, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo } from '../tema/tema';

/**
 * Acceso grande con icono y texto (inicio del productor, wireframe 1; inicio del administrador; «Mi cuenta»).
 * El icono va en un círculo blanco sobre el tinte del mosaico; el título debajo y el detalle (p. ej. «3 pendientes»).
 * `alerta` resalta el detalle con el icono de alerta y en rojo (nunca solo color).
 */
export function Mosaico({ icono, titulo, detalle, alerta = false, color, onPress, testID }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detalle ? `${titulo}, ${detalle}` : titulo}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.mosaico, { backgroundColor: color || colores.superficie }, pressed && styles.presionado]}
    >
      <View style={styles.circulo}>
        <Icono nombre={icono} tamano={tamanoIcono.l} color={colores.primarioOscuro} />
      </View>
      <Text style={styles.titulo}>{titulo}</Text>
      {detalle ? (
        <View style={styles.detalleFila}>
          {alerta ? <Icono nombre="alerta" tamano={tamanoIcono.s} color={colores.errorTexto} /> : null}
          <Text style={[styles.detalle, alerta && styles.alerta]}>{detalle}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mosaico: {
    flexBasis: '47%', flexGrow: 1, minHeight: medida.fotoFila, borderRadius: radio.tarjeta,
    borderWidth: grosor.fino, borderColor: colores.divisor, padding: espacio.m, gap: espacio.s, alignItems: 'flex-start',
  },
  presionado: { opacity: movimiento.opacidadPresionado, borderColor: colores.primario, transform: [{ scale: movimiento.escalaPresionado }] },
  circulo: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla, backgroundColor: colores.fondo,
    alignItems: 'center', justifyContent: 'center',
  },
  titulo: { ...tipo.cuerpoFuerte },
  detalleFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  detalle: { ...tipo.pequenoFuerte, color: colores.textoSecundario, flexShrink: 1 },
  alerta: { color: colores.errorTexto },
});
