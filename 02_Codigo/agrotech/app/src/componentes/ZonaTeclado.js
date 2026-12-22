import { KeyboardAvoidingView, StyleSheet } from 'react-native';
import { comportamientoTeclado } from '../tema/pantalla';

/**
 * Envuelve una pantalla desplazable con campos de texto para que el teclado no tape el campo activo ni los botones
 * (AT-15-005, D1). No dibuja nada propio: solo reserva el espacio del teclado con el comportamiento compartido.
 */
export function ZonaTeclado({ children }) {
  return (
    <KeyboardAvoidingView style={styles.zona} behavior={comportamientoTeclado} testID="zona-teclado">
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ zona: { flex: 1 } });
