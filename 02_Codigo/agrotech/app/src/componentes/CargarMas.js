import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { BotonGrande } from './BotonGrande';
import { colores, espacio } from '../tema/tema';

/**
 * R-29: pie de un listado paginado. Botón explícito (no carga al llegar al final): funciona con lector de pantalla y
 * con datos móviles limitados, porque la persona decide cuándo pedir más.
 */
export function CargarMas({ hayMas, cargando, onPress, titulo = 'Cargar más' }) {
  if (!hayMas) return null;
  return (
    <View style={styles.pie}>
      {cargando
        ? <ActivityIndicator color={colores.primario} accessibilityLabel="Cargando más" />
        : <BotonGrande titulo={titulo} variante="secundario" onPress={onPress} />}
    </View>
  );
}

const styles = StyleSheet.create({
  pie: { paddingVertical: espacio.s },
});
