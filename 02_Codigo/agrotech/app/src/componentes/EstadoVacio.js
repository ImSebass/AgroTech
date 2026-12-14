import { StyleSheet, Text, View } from 'react-native';
import { Icono } from './Icono';
import { colores, espacio, medida, radio, tamanoIcono, tipo } from '../tema/tema';

/**
 * Estado vacío: una invitación a actuar, no un lamento. Icono en un círculo de neblina, título, explicación breve y,
 * como hijos, las acciones que sacan de ese estado (limpiar filtros, ver el catálogo…).
 */
export function EstadoVacio({ icono = 'buscar', titulo, mensaje, children, testID }) {
  return (
    <View style={styles.vacio} testID={testID}>
      <View style={styles.circulo}>
        <Icono nombre={icono} tamano={tamanoIcono.xl} color={colores.textoSecundario} />
      </View>
      {titulo ? <Text style={styles.titulo} accessibilityRole="header">{titulo}</Text> : null}
      {mensaje ? <Text style={styles.mensaje}>{mensaje}</Text> : null}
      {children ? <View style={styles.acciones}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  vacio: { alignItems: 'center', paddingHorizontal: espacio.l, paddingVertical: espacio.xl },
  circulo: {
    width: medida.circuloVacio, height: medida.circuloVacio, borderRadius: radio.pastilla,
    backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center', marginBottom: espacio.m,
  },
  titulo: { ...tipo.titulo, textAlign: 'center' },
  mensaje: { ...tipo.cuerpo, color: colores.textoSecundario, textAlign: 'center', marginTop: espacio.xs },
  acciones: { alignSelf: 'stretch', marginTop: espacio.m },
});
