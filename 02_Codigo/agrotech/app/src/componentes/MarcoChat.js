import { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { comportamientoTeclado } from '../tema/pantalla';
import { colores } from '../tema/tema';

// Android informa la altura del teclado por encima de la barra de navegación.
// El contenedor puede llegar ya reducido por adjustResize o conservar su altura
// en una ventana edge-to-edge. Solo se cubre la diferencia.
export function reservaInferiorChat({ teclado, inferior, altoCerrado, altoActual }) {
  const reduccion = Math.max(0, (altoCerrado ?? altoActual) - altoActual);
  return Math.max(0, teclado + inferior - reduccion);
}

export function MarcoChat({ children }) {
  const { bottom, left, right } = useSafeAreaInsets();
  const marco = useRef(null);
  const [encabezado, setEncabezado] = useState(0);
  const [teclado, setTeclado] = useState(() => Keyboard.metrics?.()?.height ?? 0);
  const [layout, setLayout] = useState({ actual: 0, cerrado: null, ancho: 0 });

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const ios = Platform.OS === 'ios';
    const mostrar = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setTeclado(e.endCoordinates.height));
    const ocultar = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setTeclado(0));
    return () => { mostrar.remove(); ocultar.remove(); };
  }, []);

  const medir = ({ nativeEvent }) => {
    const { height, width } = nativeEvent.layout;
    setLayout((prev) => ({
      actual: height,
      ancho: width,
      cerrado: Keyboard.isVisible() ? width === prev.ancho ? prev.cerrado : null : height,
    }));
    if (Platform.OS === 'ios') marco.current?.measureInWindow((_, y) => setEncabezado(y));
  };

  const android = Platform.OS === 'android';
  const reserva = android && teclado
    ? reservaInferiorChat({ teclado, inferior: bottom, altoCerrado: layout.cerrado, altoActual: layout.actual })
    : teclado ? 0 : bottom;
  return (
    <View ref={marco} collapsable={false} style={styles.marco} onLayout={medir}>
      <KeyboardAvoidingView
        style={[styles.marco, { paddingLeft: left, paddingRight: right }]}
        enabled={Platform.OS === 'ios'}
        behavior={comportamientoTeclado}
        keyboardVerticalOffset={encabezado}
      >
        {children}
        <View style={[styles.reserva, { height: reserva }]} />
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  marco: { flex: 1, backgroundColor: colores.superficie },
  reserva: { backgroundColor: colores.fondo },
});
