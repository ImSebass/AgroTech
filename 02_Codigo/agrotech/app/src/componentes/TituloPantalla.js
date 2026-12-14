import { StyleSheet, Text, View } from 'react-native';
import { Icono } from './Icono';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../tema/tema';

/**
 * Encabezado dentro del contenido de una pantalla: icono en círculo, título y una línea de apoyo.
 * Con `pasos` ({ actual, total }) dibuja la barra de avance de un proceso por pasos (registro, recuperar contraseña),
 * con el texto «Paso 1 de 2» para quien no ve la barra.
 */
export function TituloPantalla({ icono, titulo, subtitulo, pasos, children }) {
  return (
    <View style={styles.bloque}>
      {pasos ? (
        <View style={styles.pasos} accessible accessibilityLabel={`Paso ${pasos.actual} de ${pasos.total}`}>
          <View style={styles.pistas}>
            {Array.from({ length: pasos.total }, (_, i) => (
              <View key={i} style={[styles.pista, i < pasos.actual && styles.pistaHecha]} />
            ))}
          </View>
          <Text style={styles.pasoTexto}>Paso {pasos.actual} de {pasos.total}</Text>
        </View>
      ) : null}
      <View style={styles.fila}>
        {icono ? (
          <View style={styles.circulo}>
            <Icono nombre={icono} tamano={tamanoIcono.l} color={colores.primarioOscuro} />
          </View>
        ) : null}
        <View style={styles.textos}>
          <Text style={styles.titulo} accessibilityRole="header">{titulo}</Text>
          {subtitulo ? <Text style={styles.subtitulo}>{subtitulo}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bloque: { gap: espacio.m, marginBottom: espacio.m },
  pasos: { gap: espacio.xs },
  pistas: { flexDirection: 'row', gap: espacio.xs },
  pista: { flex: 1, height: espacio.xs + espacio.xxs, borderRadius: radio.pastilla, backgroundColor: colores.divisor },
  pistaHecha: { backgroundColor: colores.primario },
  pasoTexto: { ...tipo.pequenoFuerte, color: colores.primario },
  fila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.m },
  circulo: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla, backgroundColor: colores.primarioClaro,
    borderWidth: grosor.fino, borderColor: colores.divisor, alignItems: 'center', justifyContent: 'center',
  },
  textos: { flex: 1, minWidth: medida.columnaTexto, gap: espacio.xxs },
  titulo: { ...tipo.grande },
  subtitulo: { ...tipo.cuerpo, color: colores.textoSecundario },
});
