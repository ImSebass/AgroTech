import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icono } from './Icono';
import { formatoCantidad, leerNumero } from '../utilidades/formato';
import { colores, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo, toque } from '../tema/tema';

/**
 * Selector de cantidad "−  20  +" (wireframe 2): botones de 56 dp y campo numérico editable.
 * valor es texto para permitir escribir decimales ("2,5").
 * etiquetaAccesible: nombre para el lector de pantalla cuando la etiqueta visible es corta (carrito).
 * compacto: sin etiqueta visible, sin margen inferior y el texto del error lo pone la pantalla (barra de compra de la ficha).
 */
export function Cantidad({ etiqueta, etiquetaAccesible, valor, onCambiar, error, minimo = 0, paso = 1, sufijo, compacto = false, integrado = false, leer }) {
  const actual = leer ? leer(valor) : leerNumero(valor, { decimales: true });
  const cambiar = (delta) => {
    const base = Number.isFinite(actual) ? actual : 0;
    onCambiar(formatoCantidad(Math.max(minimo, Math.round((base + delta) * 100) / 100)));
  };
  return (
    <View style={[styles.raiz, !compacto && !integrado && styles.contenedor]}>
      {etiqueta && !compacto ? <Text style={styles.etiqueta}>{etiqueta}</Text> : null}
      <View style={[styles.fila, integrado && styles.filaIntegrada, integrado && error && styles.entradaError]}>
        <Pressable
          accessibilityRole="button" accessibilityLabel={`Restar ${paso}`} onPress={() => cambiar(-paso)}
          style={({ pressed }) => [styles.boton, integrado && styles.botonIntegrado, pressed && styles.botonPresionado]}
        >
          <Icono nombre="menos" tamano={tamanoIcono.l} color={colores.primarioOscuro} />
        </Pressable>
        <TextInput
          accessibilityLabel={etiquetaAccesible || etiqueta}
          accessibilityHint={error}
          value={valor}
          onChangeText={(t) => onCambiar(t.replace(/[^\d,.]/g, ''))}
          keyboardType="decimal-pad"
          style={[styles.entrada, integrado && styles.entradaIntegrada, error && styles.entradaError]}
          textAlign="center"
        />
        {integrado && sufijo ? <Text style={styles.sufijoIntegrado}>{sufijo}</Text> : null}
        <Pressable
          accessibilityRole="button" accessibilityLabel={`Sumar ${paso}`} onPress={() => cambiar(paso)}
          style={({ pressed }) => [styles.boton, integrado && styles.botonIntegrado, pressed && styles.botonPresionado]}
        >
          <Icono nombre="mas" tamano={tamanoIcono.l} color={colores.primarioOscuro} />
        </Pressable>
        {!integrado && sufijo ? <Text style={styles.sufijo}>{sufijo}</Text> : null}
      </View>
      {error && !compacto ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Nunca más ancho que su contenedor: así la fila puede bajar el «+» o la unidad a otra línea.
  raiz: { maxWidth: '100%', flexShrink: 1 },
  contenedor: { marginBottom: espacio.m },
  etiqueta: { ...tipo.cuerpoFuerte, marginBottom: espacio.xs },
  // Con la letra grande la unidad (o el «+») baja de línea en vez de salirse de la pantalla.
  fila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.s },
  filaIntegrada: { flexWrap: 'nowrap', gap: 0, overflow: 'hidden', borderWidth: grosor.control,
    borderColor: colores.borde, borderRadius: radio.control, backgroundColor: colores.fondo },
  boton: {
    width: toque.boton, height: toque.boton, borderRadius: radio.control, backgroundColor: colores.primarioClaro,
    borderWidth: grosor.control, borderColor: colores.primario, alignItems: 'center', justifyContent: 'center',
  },
  botonPresionado: { borderColor: colores.primarioOscuro, opacity: movimiento.opacidadPresionado },
  botonIntegrado: { borderWidth: 0, borderRadius: 0, alignSelf: 'stretch', height: 'auto', minHeight: toque.minimo },
  // Alto mínimo (no fijo): con la letra del teléfono al 200 % la cifra crece y el campo con ella.
  entrada: {
    ...tipo.titulo, lineHeight: undefined, width: medida.cantidadEntrada, minWidth: toque.boton, flexShrink: 1, minHeight: toque.boton,
    borderWidth: grosor.control, borderColor: colores.borde, borderRadius: radio.control, paddingHorizontal: espacio.s,
    textAlign: 'center', // la propiedad textAlign del TextInput no centra en la vista web
  },
  entradaError: { borderColor: colores.error },
  entradaIntegrada: { flex: 1, minWidth: 0, width: 'auto', borderWidth: 0 },
  sufijoIntegrado: { ...tipo.pequenoFuerte, color: colores.primarioOscuro, maxWidth: '28%', marginRight: espacio.s },
  sufijo: { ...tipo.cuerpoFuerte, flexShrink: 1, color: colores.textoSecundario },
  error: { ...tipo.pequenoFuerte, color: colores.error, marginTop: espacio.xs },
});
