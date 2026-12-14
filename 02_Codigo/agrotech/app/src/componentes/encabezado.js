import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { IndicadorConexion } from './IndicadorConexion';
import { Icono } from './Icono';
import { useEstrecho } from '../hooks/useEstrecho';
import { colores, espacio, fuentes, interlinea, movimiento, tamanoIcono, texto, tipo, toque } from '../tema/tema';

/**
 * «Atrás» con área táctil de 48 × 48 dp. El de la librería de navegación medía 30 × 30 en la web
 * (revisión de accesibilidad de AT-07-001). Se llama «Atrás», como el botón del sistema, para no confundirse con los
 * botones «Volver» de algunas pantallas (dos controles con el mismo nombre son ambiguos para el lector de pantalla).
 */
export function BotonAtras({ canGoBack }) {
  const router = useRouter();
  // Sin «Atrás» (pantallas de inicio) se deja el mismo margen que el contenido, para que el título no toque el borde.
  if (!canGoBack) return <View style={styles.sinAtras} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Atrás"
      onPress={() => router.back()}
      style={({ pressed }) => [styles.atras, pressed && { opacity: movimiento.opacidadPresionado }]}
    >
      <Icono nombre="atras" tamano={tamanoIcono.l} color={colores.texto} />
    </Pressable>
  );
}

/**
 * Título del encabezado sin límite de líneas: con la letra grande pasa a dos líneas en vez de cortarse con «…»
 * (el título de la librería de navegación va a una sola línea). Con poco ancho útil (letra al 200 %) baja al tamaño
 * de cuerpo, sin dejar de escalar, para que palabras como «productos» no se partan por la mitad (AT-08-001).
 */
export function TituloEncabezado({ children }) {
  const estrecho = useEstrecho();
  return <Text accessibilityRole="header" style={[styles.titulo, estrecho && styles.tituloEstrecho]}>{children}</Text>;
}

/**
 * Opciones comunes del encabezado (los tres roles): fondo blanco, título en Bricolage Grotesque con tinta café,
 * botón «Atrás» de 48 dp e indicador de conexión. El verde queda para las acciones.
 */
export const opcionesEncabezado = {
  headerStyle: { backgroundColor: colores.fondo },
  headerTintColor: colores.texto,
  headerTitleStyle: { fontFamily: fuentes.display, fontSize: texto.titulo, color: colores.texto },
  headerTitle: (props) => <TituloEncabezado {...props} />,
  headerShadowVisible: true,
  headerLeft: (props) => <BotonAtras {...props} />,
  headerRight: () => (
    <View style={styles.derecha}>
      <IndicadorConexion />
    </View>
  ),
};

const styles = StyleSheet.create({
  atras: {
    // Sin margen negativo: el área táctil de 48 dp queda entera dentro de la pantalla.
    width: toque.minimo, height: toque.minimo, alignItems: 'center', justifyContent: 'center',
    marginRight: espacio.xs,
  },
  derecha: { marginRight: espacio.m },
  sinAtras: { width: espacio.m },
  titulo: { ...tipo.titulo, flexShrink: 1 },
  tituloEstrecho: { fontSize: texto.base, lineHeight: interlinea.base },
});
