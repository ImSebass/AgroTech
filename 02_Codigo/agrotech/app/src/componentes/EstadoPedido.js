import { StyleSheet, Text, View } from 'react-native';
import { EtiquetaEstado } from './EtiquetaEstado';
import { Icono } from './Icono';
import { useEstrecho } from '../hooks/useEstrecho';
import { colores, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo as estilosTipo } from '../tema/tema';

/**
 * Estados del pedido con icono + texto (nunca solo color, RNF-02).
 * `tipo` y `simbolo` son del sistema de diseño (EtiquetaEstado, Icono).
 */
export const ESTADOS_PEDIDO = {
  PENDIENTE: { texto: 'Pendiente', tipo: 'pendiente', simbolo: 'pendiente' },
  ACEPTADO: { texto: 'Aceptado', tipo: 'exito', simbolo: 'aprobado' },
  EN_CAMINO: { texto: 'En camino', tipo: 'info', simbolo: 'entrega' },
  ENTREGADO: { texto: 'Entregado', tipo: 'exito', simbolo: 'entregado' },
  CANCELADO: { texto: 'Cancelado', tipo: 'error', simbolo: 'rechazado' },
};

export const ESTADOS_PAGO = {
  NO_APLICA: { texto: 'Pago contra entrega', tipo: 'neutro', simbolo: 'efectivo' },
  PENDIENTE: { texto: 'Pago pendiente', tipo: 'pendiente', simbolo: 'pendiente' },
  APROBADO: { texto: 'Pagado en línea', tipo: 'exito', simbolo: 'aprobado' },
  RECHAZADO: { texto: 'Pago rechazado', tipo: 'error', simbolo: 'rechazado' },
  ANULADO: { texto: 'Pago anulado', tipo: 'error', simbolo: 'alerta' },
};

export function Chip({ def, testID }) {
  return <EtiquetaEstado tipo={def.tipo} icono={def.simbolo} texto={def.texto} testID={testID} />;
}

const PASOS = ['PENDIENTE', 'ACEPTADO', 'EN_CAMINO', 'ENTREGADO'];

/**
 * Línea de tiempo del pedido (diagrama de estados a): pasos hechos en verde con marca de verificación, el actual resaltado.
 * Con poco ancho (letra grande) los cuatro pasos van uno debajo del otro, con el punto a la izquierda del texto.
 */
export function LineaTiempo({ estado }) {
  const estrecho = useEstrecho();
  if (estado === 'CANCELADO') return <Chip def={ESTADOS_PEDIDO.CANCELADO} />;
  const actual = PASOS.indexOf(estado);
  return (
    <View style={[styles.linea, estrecho && styles.lineaVertical]} accessible accessibilityLabel={`Estado: ${ESTADOS_PEDIDO[estado].texto}, paso ${actual + 1} de 4`}>
      {PASOS.map((p, i) => {
        const punto = (
          <View style={[styles.punto, i <= actual && styles.puntoHecho, i === actual && styles.puntoActual]}>
            <Icono
              nombre={i < actual ? 'aprobado' : ESTADOS_PEDIDO[p].simbolo}
              tamano={tamanoIcono.s}
              color={i <= actual ? colores.textoSobrePrimario : colores.textoSecundario}
            />
          </View>
        );
        return (
          <View key={p} style={estrecho ? styles.pasoVertical : styles.paso}>
            {estrecho ? punto : (
              <View style={styles.pista}>
                <View style={[styles.tramo, i <= actual && styles.tramoHecho, i === 0 && styles.oculto]} />
                {punto}
                <View style={[styles.tramo, i < actual && styles.tramoHecho, i === PASOS.length - 1 && styles.oculto]} />
              </View>
            )}
            <Text style={[styles.pasoTexto, estrecho && styles.pasoTextoVertical, i === actual && styles.pasoActual]}>{ESTADOS_PEDIDO[p].texto}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  linea: { flexDirection: 'row', marginVertical: espacio.s },
  lineaVertical: { flexDirection: 'column', gap: espacio.s },
  paso: { flex: 1, alignItems: 'center' },
  pasoVertical: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
  pista: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  tramo: { flex: 1, height: espacio.xs, backgroundColor: colores.divisor },
  tramoHecho: { backgroundColor: colores.primario },
  oculto: { backgroundColor: 'transparent' },
  punto: {
    width: medida.avatar - espacio.m, height: medida.avatar - espacio.m, borderRadius: radio.pastilla, borderWidth: grosor.control,
    borderColor: colores.borde, alignItems: 'center', justifyContent: 'center', backgroundColor: colores.fondo,
  },
  puntoHecho: { backgroundColor: colores.primario, borderColor: colores.primario },
  puntoActual: { borderColor: colores.primarioOscuro, transform: [{ scale: movimiento.escalaActual }] },
  pasoTexto: { ...estilosTipo.pequeno, marginTop: espacio.xs, textAlign: 'center' },
  pasoTextoVertical: { marginTop: 0, textAlign: 'left', flexShrink: 1 },
  pasoActual: { ...estilosTipo.pequenoFuerte },
});
