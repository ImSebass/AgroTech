import { StyleSheet, Text, View } from 'react-native';
import { Icono } from './Icono';
import { useConexion } from '../hooks/useConexion';
import { useEstrecho } from '../hooks/useEstrecho';
import { useSincronizacion } from '../sync/SincronizacionContext';
import { colores, espacio, radio, tamanoIcono, tipo } from '../tema/tema';

/**
 * Indicador permanente de conexión (wireframes UCD, Entrega 3) con el estado de la cola (CU-17):
 * "En línea", "Sin señal", "Sincronizando…" y, si hay cambios en el teléfono, cuántos faltan por enviar.
 * Punto de color, icono y texto: el estado nunca depende solo del color.
 */
export function IndicadorConexion() {
  const { enLinea } = useConexion();
  const { pendientes, conError, sincronizando } = useSincronizacion();
  const estrecho = useEstrecho();
  const enCola = pendientes + conError;
  const textoEstado = !enLinea ? 'Sin señal' : sincronizando && pendientes ? 'Sincronizando…' : 'En línea';
  const descripcion = [
    enLinea ? 'Con conexión a internet' : 'Sin señal: trabajando sin conexión',
    pendientes ? `${pendientes} ${pendientes === 1 ? 'cambio pendiente' : 'cambios pendientes'} por sincronizar` : null,
    conError ? `${conError} con error` : null,
  ].filter(Boolean).join('. ');
  const color = enLinea ? colores.enLineaTexto : colores.sinSenalTexto;
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={descripcion}
      testID="indicador-conexion"
      style={[styles.chip, { backgroundColor: enLinea ? colores.enLinea : colores.sinSenal }]}
    >
      {enLinea ? <View style={styles.punto} /> : <Icono nombre="sinSenal" tamano={tamanoIcono.s} color={color} />}
      {/* Con poco ancho queda el punto o el icono; el lector de pantalla sigue oyendo la descripción completa. */}
      {estrecho ? null : <Text style={[styles.texto, { color }]}>{textoEstado}</Text>}
      {enCola ? (
        <View style={[styles.contador, conError ? styles.contadorError : null]}>
          <Icono nombre={conError ? 'alerta' : 'espera'} tamano={tamanoIcono.xs} color={colores.textoSobrePrimario} />
          <Text style={styles.contadorTexto}>{enCola}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.xs, borderRadius: radio.pastilla,
    paddingHorizontal: espacio.s, paddingVertical: espacio.xs,
  },
  punto: { width: espacio.s, height: espacio.s, borderRadius: radio.pastilla, backgroundColor: colores.primario },
  texto: { ...tipo.pequenoFuerte },
  contador: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.xxs, backgroundColor: colores.sinSenalTexto,
    borderRadius: radio.pastilla, paddingHorizontal: espacio.xs, paddingVertical: espacio.xxs,
  },
  contadorError: { backgroundColor: colores.error },
  contadorTexto: { ...tipo.pequenoFuerte, color: colores.textoSobrePrimario },
});
