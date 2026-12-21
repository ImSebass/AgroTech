import { StyleSheet, Text } from 'react-native';
import { colores, tipo } from '../tema/tema';

export function textoOrigenPortada(origen) {
  if (origen === 'IA_SIMULADA') return 'Imagen de demostración · IA simulada';
  if (origen === 'IA') return 'Imagen generada con IA';
  return null;
}

export function OrigenPortada({ origen, style }) {
  const texto = textoOrigenPortada(origen);
  return texto ? <Text style={[styles.texto, style]} testID="origen-portada">{texto}</Text> : null;
}

const styles = StyleSheet.create({
  texto: { ...tipo.pequenoFuerte, color: colores.primarioOscuro, flexShrink: 1 },
});
