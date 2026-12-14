import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ICONOS, Icono } from './Icono';
import { colores, espacio, grosor, movimiento, radio, tamanoIcono, tipo, toque } from '../tema/tema';

/**
 * Grupo de opciones táctiles (chips grandes) en lugar de texto libre (wireframe 2).
 * opciones: [{ valor, texto, icono?, detalle? }]. `icono` es un nombre del sistema (`Icono`). Un toque elige; se marca
 * con borde, fondo y el icono de aprobado (no solo color).
 * apilado: cada opción ocupa el ancho completo (útil cuando llevan `detalle`, como los métodos de pago).
 */
export function Opciones({ etiqueta, opciones, valor, onCambiar, error, testID, apilado = false }) {
  return (
    <View style={styles.contenedor} testID={testID}>
      {etiqueta ? <Text style={styles.etiqueta}>{etiqueta}</Text> : null}
      <View style={[styles.fila, apilado && styles.columna]} accessibilityRole="radiogroup" accessibilityLabel={etiqueta}>
        {opciones.map((o) => {
          const elegida = o.valor === valor;
          const vectorial = o.icono && ICONOS[o.icono];
          const color = elegida ? colores.primarioOscuro : colores.texto;
          return (
            <Pressable
              key={o.valor}
              accessibilityRole="radio"
              accessibilityLabel={o.texto}
              accessibilityHint={o.detalle}
              accessibilityState={{ selected: elegida, checked: elegida }}
              onPress={() => onCambiar(o.valor)}
              style={({ pressed }) => [
                styles.chip, apilado && styles.chipApilado, elegida && styles.elegida,
                error && !valor && styles.conError, pressed && styles.presionado,
              ]}
            >
              <View style={styles.linea}>
                {elegida ? <Icono nombre="aprobado" tamano={tamanoIcono.m} color={color} /> : null}
                {vectorial ? <Icono nombre={o.icono} tamano={tamanoIcono.m} color={color} /> : null}
                <Text style={[styles.texto, elegida && styles.textoElegida]}>{o.texto}</Text>
              </View>
              {o.detalle ? <Text style={styles.detalle}>{o.detalle}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { marginBottom: espacio.m },
  etiqueta: { ...tipo.cuerpoFuerte, marginBottom: espacio.xs },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  columna: { flexDirection: 'column', flexWrap: 'nowrap' },
  // maxWidth: con letra grande una opción larga («Productores por verificar») no se sale de la pantalla: su texto pasa
  // a la línea siguiente dentro de la pastilla (AT-08-001, texto al 200 %).
  chip: {
    maxWidth: '100%', minHeight: toque.minimo, justifyContent: 'center', paddingHorizontal: espacio.m, paddingVertical: espacio.xs,
    borderRadius: radio.pastilla, borderWidth: grosor.control, borderColor: colores.borde, backgroundColor: colores.fondo,
  },
  chipApilado: { borderRadius: radio.control, paddingVertical: espacio.s, minHeight: toque.boton },
  elegida: { borderColor: colores.primario, backgroundColor: colores.primarioClaro },
  conError: { borderColor: colores.error },
  presionado: { opacity: movimiento.opacidadPresionado },
  linea: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, flexShrink: 1 },
  texto: { ...tipo.cuerpo, flexShrink: 1 },
  textoElegida: { ...tipo.cuerpoFuerte, color: colores.primarioOscuro },
  detalle: { ...tipo.pequeno, marginTop: espacio.xxs },
  error: { ...tipo.pequenoFuerte, color: colores.error, marginTop: espacio.xs },
});
