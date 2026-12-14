import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Aviso } from './Aviso';
import { EstadoVacio } from './EstadoVacio';
import { EtiquetaEstado } from './EtiquetaEstado';
import { Icono } from './Icono';
import { api } from '../api/cliente';
import { fechaCorta } from './TarjetaPedido';
import { mensajeDeError } from '../validacion/cuenta';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../tema/tema';

/** Estado del reporte con icono, palabra y tono (nunca solo color). */
export const ESTADOS_REPORTE = {
  PENDIENTE: { texto: 'Pendiente', tipo: 'pendiente', icono: 'pendiente' },
  EN_REVISION: { texto: 'En revisión', tipo: 'info', icono: 'buscar' },
  RESUELTO: { texto: 'Atendido', tipo: 'exito', icono: 'aprobado' },
  DESESTIMADO: { texto: 'Desestimado', tipo: 'neutro', icono: 'desestimar' },
};
const QUE = { PRODUCTO: 'Publicación', CALIFICACION: 'Comentario', PEDIDO: 'Pedido' };
const ICONO_QUE = { PRODUCTO: 'producto', CALIFICACION: 'estrella', PEDIDO: 'pedidos' };

/** CU-19 paso 4: el usuario ve el estado y el resultado de sus reportes. */
export function PantallaMisReportes() {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(null);
  useFocusEffect(useCallback(() => {
    api.misReportes().then((r) => { setLista(r.reportes); setError(null); }).catch((err) => setError(mensajeDeError(err)));
  }, []));
  return (
    <FlatList
      style={styles.pantalla}
      contentContainerStyle={styles.lista}
      data={lista || []}
      keyExtractor={(r) => r.id}
      ListHeaderComponent={error ? <Aviso tipo="sinSenal" mensaje={error} /> : null}
      renderItem={({ item }) => {
        const estado = ESTADOS_REPORTE[item.estado] || ESTADOS_REPORTE.PENDIENTE;
        return (
          <View style={styles.tarjeta} accessible accessibilityLabel={`${QUE[item.tipoContenido]}: ${item.motivoTexto}. ${estado.texto}`}>
            <View style={styles.cabeza}>
              <Icono nombre={ICONO_QUE[item.tipoContenido] || 'reportar'} tamano={tamanoIcono.m} color={colores.textoSecundario} />
              <Text style={styles.titulo}>{QUE[item.tipoContenido]}: {item.motivoTexto}</Text>
            </View>
            <View style={styles.pie}>
              <EtiquetaEstado tipo={estado.tipo} icono={estado.icono} texto={estado.texto} />
              <Text style={styles.fecha}>{fechaCorta(item.fecha)}</Text>
            </View>
            {item.resolucion ? (
              <View style={styles.resolucion}>
                <Text style={styles.resolucionTitulo}>Respuesta de la asociación</Text>
                <Text style={styles.resolucionTexto}>{item.resolucion}</Text>
              </View>
            ) : null}
          </View>
        );
      }}
      ListEmptyComponent={lista ? (
        <EstadoVacio icono="reportar" titulo="No ha hecho reportes." mensaje="Si algo le parece fuera de lugar en una publicación, un comentario o un pedido, puede reportarlo desde allí." />
      ) : null}
    />
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  lista: { padding: espacio.m, gap: espacio.s, width: '100%', maxWidth: medida.contenidoMax, alignSelf: 'center' },
  tarjeta: {
    backgroundColor: colores.fondo, borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor,
    padding: espacio.m, gap: espacio.s,
  },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
  titulo: { ...tipo.cuerpoFuerte, flex: 1 },
  pie: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espacio.s },
  fecha: { ...tipo.pequeno },
  resolucion: { backgroundColor: colores.superficie, borderRadius: radio.control, padding: espacio.s, gap: espacio.xxs },
  resolucionTitulo: { ...tipo.pequenoFuerte },
  resolucionTexto: { ...tipo.pequeno, color: colores.texto },
});
