import { useWindowDimensions } from 'react-native';
import { medida } from '../tema/tema';

/**
 * ¿Hay poco ancho para el texto? Cuenta el ancho de la pantalla y el tamaño de letra del teléfono: con la letra al 200 %
 * cada línea admite la mitad de palabras. En la web el zoom del navegador ya reduce el ancho en píxeles CSS.
 * Las pantallas lo usan para reacomodarse (una columna, filas que bajan) en lugar de cortar el texto.
 */
export function anchoUtil({ width, fontScale }) {
  return width / Math.max(1, fontScale || 1);
}

export function useEstrecho() {
  return anchoUtil(useWindowDimensions()) < medida.anchoEstrecho;
}
