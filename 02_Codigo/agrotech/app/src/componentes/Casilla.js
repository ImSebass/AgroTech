import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icono } from './Icono';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo, toque } from '../tema/tema';

/** Casilla de verificación grande: toda la fila es tocable (≥ 48 dp). Marcada: cuadro verde con la marca blanca. */
export function Casilla({ marcada, onCambiar, etiqueta, error, children, testID }) {
  return (
    <View style={styles.contenedor}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: marcada }}
        accessibilityLabel={etiqueta}
        onPress={() => onCambiar(!marcada)}
        style={styles.fila}
        testID={testID}
      >
        <View style={[styles.cuadro, marcada && styles.cuadroMarcado, error && styles.cuadroError]}>
          {marcada ? <Icono nombre="aceptar" tamano={tamanoIcono.m} color={colores.textoSobrePrimario} /> : null}
        </View>
        <Text style={styles.etiqueta}>{etiqueta}</Text>
      </Pressable>
      {children}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { marginBottom: espacio.m },
  fila: { flexDirection: 'row', alignItems: 'center', minHeight: toque.minimo, gap: espacio.m },
  cuadro: {
    width: medida.marcaCasilla, height: medida.marcaCasilla, borderRadius: radio.tablilla + espacio.xxs,
    borderWidth: grosor.control, borderColor: colores.borde, alignItems: 'center', justifyContent: 'center',
  },
  cuadroMarcado: { backgroundColor: colores.primario, borderColor: colores.primario },
  cuadroError: { borderColor: colores.error },
  etiqueta: { ...tipo.cuerpo, flex: 1 },
  error: { ...tipo.pequenoFuerte, color: colores.errorTexto, marginTop: espacio.xs },
});
