import { Platform, StyleSheet } from 'react-native';
import { colores, espacio, medida } from './tema';

/**
 * Marco común de las pantallas (AT-08-001): fondo blanco cal, margen de 16 y el contenido centrado con un ancho máximo
 * para que en tableta y en la web las líneas no se estiren de lado a lado. `formulario` es más estrecho: una columna
 * de campos se lee mejor a media pantalla.
 */
export const marco = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  pantallaSuperficie: { flex: 1, backgroundColor: colores.superficie },
  contenido: { padding: espacio.m, paddingBottom: espacio.xl, gap: espacio.m, width: '100%', maxWidth: medida.contenidoMax, alignSelf: 'center' },
  formulario: { padding: espacio.l, paddingBottom: espacio.xl, width: '100%', maxWidth: medida.contenidoMax * 0.6, alignSelf: 'center' },
  centro: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colores.fondo, padding: espacio.l },
});

/**
 * Texto que puede no tener espacios (correos, referencias): en Android se parte solo; en la vista web hay que permitirlo
 * para que con letra grande no se salga por el lado (AT-08-001, texto al 200 %).
 */
export const partible = Platform.OS === 'web' ? { wordBreak: 'break-word', overflowWrap: 'anywhere' } : {};

// Las pantallas conservan una sola zona de ajuste; en web el navegador gestiona el teclado.
export const comportamientoTeclado = Platform.select({ android: 'padding', ios: 'padding' });
