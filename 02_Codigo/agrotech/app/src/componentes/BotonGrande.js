import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icono } from './Icono';
import { useReducirMovimiento } from '../hooks/useReducirMovimiento';
import { colores, espacio, grosor, movimiento, radio, tamanoIcono, tipo, toque } from '../tema/tema';

const VARIANTES = {
  primario: { fondo: colores.primario, fondoPresionado: colores.primarioOscuro, borde: colores.primario, texto: colores.textoSobrePrimario },
  secundario: { fondo: colores.fondo, fondoPresionado: colores.primarioClaro, borde: colores.primario, texto: colores.primario },
  peligro: { fondo: colores.fondo, fondoPresionado: colores.errorClaro, borde: colores.error, texto: colores.error },
};

/**
 * Botón del sistema de diseño: alto mínimo de 56 dp, texto de 18 sp en Atkinson Hyperlegible y, opcionalmente, un icono.
 * El nombre accesible es el título (el icono es decorativo). Al tocar se oscurece y se reduce un poco.
 * Variantes: primario (acción principal, una por pantalla), secundario y peligro (acciones que no se deshacen).
 */
export function BotonGrande({ titulo, onPress, variante = 'primario', deshabilitado = false, accessibilityHint, icono, iconoAlFinal = false, testID, compacto = false }) {
  const v = VARIANTES[variante] || VARIANTES.primario;
  const colorTexto = deshabilitado ? colores.deshabilitadoTexto : v.texto;
  const reducirMovimiento = useReducirMovimiento();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titulo}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        compacto && styles.compacto,
        { backgroundColor: pressed ? v.fondoPresionado : v.fondo, borderColor: v.borde },
        deshabilitado && styles.deshabilitado,
        pressed && !reducirMovimiento && styles.presionado,
      ]}
    >
      <View style={[styles.contenido, iconoAlFinal && styles.contenidoInvertido]}>
        {icono ? <Icono nombre={icono} tamano={tamanoIcono.m} color={colorTexto} /> : null}
        <Text style={[styles.texto, { color: colorTexto }]}>{titulo}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: toque.boton,
    borderRadius: radio.control,
    borderWidth: grosor.control,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: espacio.l,
    marginVertical: espacio.s,
    maxWidth: '100%', // con letra grande el título pasa a dos líneas dentro del botón, sin salirse de la pantalla
  },
  compacto: { marginVertical: 0, paddingHorizontal: espacio.m },
  contenido: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, flexShrink: 1 },
  contenidoInvertido: { flexDirection: 'row-reverse' },
  deshabilitado: { backgroundColor: colores.deshabilitado, borderColor: colores.deshabilitado },
  presionado: { transform: [{ scale: movimiento.escalaPresionado }] },
  texto: { ...tipo.cuerpoFuerte, textAlign: 'center', flexShrink: 1 },
});
