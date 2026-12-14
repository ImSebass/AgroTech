import { Pressable, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Icono } from './Icono';
import { useBase } from '../hooks/useBase';
import { colores, espacio, movimiento, tamanoIcono, tipo as tipos, toque } from '../tema/tema';

/** Enlace discreto «Reportar…» con bandera que abre CU-19 con el contenido indicado. */
export function BotonReportar({ tipo, id, titulo, etiqueta = 'Reportar un problema' }) {
  const router = useRouter();
  const base = useBase();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      onPress={() => router.push({ pathname: `${base}/reportar`, params: { tipo, id, titulo } })}
      style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
    >
      <Icono nombre="reportar" tamano={tamanoIcono.s} color={colores.textoSecundario} />
      <Text style={styles.texto}>{etiqueta}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boton: {
    minHeight: toque.minimo, flexDirection: 'row', alignItems: 'center', gap: espacio.s,
    alignSelf: 'flex-start', paddingVertical: espacio.xs,
  },
  presionado: { opacity: movimiento.opacidadPresionado },
  texto: { ...tipos.pequeno, textDecorationLine: 'underline' },
});
