import { StyleSheet, Text, View } from 'react-native';
import { Icono } from './Icono';
import { colores, espacio, radio, tamanoIcono, tipo } from '../tema/tema';

/** Estilo por tipo: fondo, texto e icono por defecto. Nunca solo color: siempre icono y palabra. */
export const TIPOS_ESTADO = Object.freeze({
  exito: { fondo: colores.enLinea, color: colores.enLineaTexto, icono: 'aprobado' },
  pendiente: { fondo: colores.sinSenal, color: colores.sinSenalTexto, icono: 'pendiente' },
  error: { fondo: colores.errorClaro, color: colores.errorTexto, icono: 'alerta' },
  info: { fondo: colores.infoClaro, color: colores.info, icono: 'info' },
  neutro: { fondo: colores.superficie, color: colores.textoSecundario, icono: 'info' },
});

/** Etiqueta de estado en forma de pastilla (publicación, sincronización, pago). */
export function EtiquetaEstado({ tipo: clase = 'neutro', texto: contenido, icono, testID }) {
  const t = TIPOS_ESTADO[clase] || TIPOS_ESTADO.neutro;
  return (
    <View style={[styles.etiqueta, { backgroundColor: t.fondo }]} testID={testID}>
      <Icono nombre={icono || t.icono} tamano={tamanoIcono.s} color={t.color} />
      <Text style={[styles.texto, { color: t.color }]}>{contenido}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  etiqueta: {
    // maxWidth: una etiqueta larga parte su texto dentro de la pastilla en vez de salirse (texto al 200 %).
    flexDirection: 'row', alignItems: 'center', gap: espacio.xs, alignSelf: 'flex-start', maxWidth: '100%',
    borderRadius: radio.pastilla, paddingHorizontal: espacio.s, paddingVertical: espacio.xxs, marginTop: espacio.xs,
  },
  texto: { ...tipo.pequenoFuerte, flexShrink: 1 },
});
