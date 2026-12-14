import { StyleSheet, Text, View } from 'react-native';
import { formatoPesos } from '../utilidades/formato';
import { useEstrecho } from '../hooks/useEstrecho';
import { colores, espacio, grosor, inclinacionTablilla, radio, tipo } from '../tema/tema';

/**
 * La tablilla de precio de la plaza de mercado: el elemento memorable del sistema de diseño.
 * Cartón amarillo maíz con su perforación, la cifra en Bricolage Grotesque con tinta café (nunca blanco: no llega a 3:1)
 * y la unidad de venta al lado («por bulto»). El lector de pantalla oye «$ 85.000 por bulto».
 * tamano: 'normal' (tarjetas, carrito) o 'grande' (ficha, total).
 */
export function Precio({ valor, unidad, tamano = 'normal', prefijo, testID }) {
  // Con poco ancho (letra grande) la tablilla grande usa el escalón anterior: la cifra entera cabe en la pantalla.
  const estrecho = useEstrecho();
  const grande = tamano === 'grande' && !estrecho;
  const cifra = formatoPesos(valor);
  const etiqueta = [prefijo, cifra, unidad ? `por ${unidad}` : null].filter(Boolean).join(' ');
  return (
    <View style={styles.fila} accessible accessibilityRole="text" accessibilityLabel={etiqueta} testID={testID}>
      <View style={[styles.tablilla, grande && styles.tablillaGrande]}>
        <View style={[styles.perforacion, grande && styles.perforacionGrande]} />
        {prefijo ? <Text style={[styles.prefijo, grande && styles.prefijoGrande]}>{prefijo}</Text> : null}
        <Text style={[styles.cifra, grande && styles.cifraGrande]}>{cifra}</Text>
      </View>
      {unidad ? <Text style={[styles.unidad, grande && styles.unidadGrande]}>por {unidad}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espacio.s, rowGap: espacio.xxs, maxWidth: '100%' },
  tablilla: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.xs, backgroundColor: colores.maiz,
    borderRadius: radio.tablilla, paddingLeft: espacio.xs, paddingRight: espacio.s, paddingVertical: espacio.xxs,
    transform: [{ rotate: inclinacionTablilla }],
  },
  tablillaGrande: { paddingLeft: espacio.s, paddingRight: espacio.m, paddingVertical: espacio.xs },
  perforacion: {
    width: espacio.s, height: espacio.s, borderRadius: radio.pastilla, backgroundColor: colores.fondo,
    borderWidth: grosor.fino, borderColor: colores.sinSenalTexto,
  },
  perforacionGrande: { width: espacio.s + espacio.xs, height: espacio.s + espacio.xs },
  prefijo: { ...tipo.pequenoFuerte },
  prefijoGrande: { ...tipo.cuerpoFuerte },
  cifra: { ...tipo.titulo, fontFamily: tipo.grande.fontFamily },
  cifraGrande: { ...tipo.precio },
  unidad: { ...tipo.pequeno },
  unidadGrande: { ...tipo.cuerpo, color: colores.textoSecundario },
});
