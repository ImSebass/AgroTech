import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTiempoReal } from '../tiempoReal/TiempoRealContext';
import { Icono } from './Icono';
import { colores, elevacion, espacio, medida, movimiento, radio, tamanoIcono, tipo, toque } from '../tema/tema';

/**
 * Aviso dentro de la app de un pedido nuevo (CU-04 paso 4 en tiempo real; CU-16 A1 cuando no hay push).
 * Queda visible hasta que el productor lo abre o lo cierra (no desaparece solo: RNF-02).
 * Tinta café con letra blanca para que destaque sobre cualquier pantalla; «Ver» en maíz, el color de lo que espera.
 */
export function AvisoPedidoNuevo() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ultimoPedidoNuevo, descartarAvisoPedido } = useTiempoReal();
  if (!ultimoPedidoNuevo) return null;
  return (
    <View style={[styles.caja, { bottom: insets.bottom + espacio.m }]} accessibilityRole="alert" accessibilityLiveRegion="assertive" testID="aviso-pedido-nuevo">
      <Icono nombre="pedidos" tamano={tamanoIcono.l} color={colores.maiz} />
      <Text style={styles.texto}>¡Tiene un pedido nuevo!</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ver pedido nuevo"
        onPress={() => { descartarAvisoPedido(); router.push(`/productor/pedido/${ultimoPedidoNuevo.idPedido}`); }}
        style={({ pressed }) => [styles.ver, pressed && styles.presionado]}
      >
        <Text style={styles.verTexto}>Ver</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar aviso" onPress={descartarAvisoPedido} style={styles.cerrar} hitSlop={espacio.s}>
        <Icono nombre="cerrar" tamano={tamanoIcono.m} color={colores.textoSobrePrimario} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: {
    position: 'absolute', left: espacio.m, right: espacio.m, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.s,
    backgroundColor: colores.texto, borderRadius: radio.tarjeta, paddingVertical: espacio.s, paddingHorizontal: espacio.m,
    maxWidth: medida.contenidoMax, alignSelf: 'center', ...elevacion.barra,
  },
  texto: { ...tipo.cuerpoFuerte, flex: 1, minWidth: medida.columnaTexto / 2, color: colores.textoSobrePrimario },
  ver: {
    minHeight: toque.minimo, minWidth: toque.minimo + espacio.m, borderRadius: radio.control, backgroundColor: colores.maiz,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.m,
  },
  presionado: { opacity: movimiento.opacidadPresionado },
  verTexto: { ...tipo.cuerpoFuerte },
  cerrar: { minHeight: toque.minimo, minWidth: toque.minimo, alignItems: 'center', justifyContent: 'center' },
});
