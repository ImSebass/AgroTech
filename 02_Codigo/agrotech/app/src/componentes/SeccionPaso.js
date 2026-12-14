import { StyleSheet, Text, View } from 'react-native';
import { Icono } from './Icono';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../tema/tema';

/**
 * Sección de un formulario que se llena en orden (publicar: foto, qué vende, cuánto, precio).
 * El número sí es información aquí: es una secuencia. Con `completo` el círculo pasa a verde con la marca,
 * para que el productor vea de un vistazo qué le falta (además del texto «listo» para el lector de pantalla).
 */
export function SeccionPaso({ numero, titulo, completo = false, children, testID }) {
  return (
    <View style={styles.seccion} testID={testID}>
      <View style={styles.cabeza} accessible accessibilityRole="header" accessibilityLabel={`Paso ${numero}: ${titulo}${completo ? ', listo' : ''}`}>
        <View style={[styles.circulo, completo && styles.circuloListo]}>
          {completo
            ? <Icono nombre="aceptar" tamano={tamanoIcono.m} color={colores.textoSobrePrimario} />
            : <Text style={styles.numero}>{numero}</Text>}
        </View>
        <Text style={styles.titulo}>{titulo}</Text>
      </View>
      <View style={styles.cuerpo}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  seccion: {
    backgroundColor: colores.fondo, borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor,
    padding: espacio.m, gap: espacio.m,
  },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
  circulo: {
    width: medida.contador + espacio.xs, height: medida.contador + espacio.xs, borderRadius: radio.pastilla,
    borderWidth: grosor.control, borderColor: colores.primario, alignItems: 'center', justifyContent: 'center',
  },
  circuloListo: { backgroundColor: colores.primario },
  numero: { ...tipo.cuerpoFuerte, color: colores.primario },
  titulo: { ...tipo.titulo, flex: 1 },
  cuerpo: { gap: espacio.xs },
});
