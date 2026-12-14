import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { BotonReportar } from '../../componentes/BotonReportar';
import { Aviso } from '../../componentes/Aviso';
import { EstadoVacio } from '../../componentes/EstadoVacio';
import { EtiquetaEstado } from '../../componentes/EtiquetaEstado';
import { Icono } from '../../componentes/Icono';
import { Estrellas } from '../../componentes/Calificacion';
import { api } from '../../api/cliente';
import { fechaCorta } from '../../componentes/TarjetaPedido';
import { mensajeDeError } from '../../validacion/cuenta';
import { iniciales } from '../../utilidades/formato';
import { marco } from '../../tema/pantalla';
import { colores, espacio, grosor, medida, radio, tamanoIcono, texto, tipo } from '../../tema/tema';

/**
 * CU-06 paso 4 · Opiniones del productor: promedio y comentarios de compradores (nombre corto, RNF-05).
 * Cabecera con la reputación en grande sobre maíz; debajo, cada opinión como una nota firmada.
 */
export default function OpinionesProductor() {
  const { id } = useLocalSearchParams();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.opiniones(id).then(setDatos).catch((err) => setError(mensajeDeError(err)));
  }, [id]);

  if (!datos) {
    return <View style={marco.centro}>{error ? <Aviso tipo="sinSenal" mensaje={error} /> : <ActivityIndicator size="large" color={colores.primario} />}</View>;
  }
  const { productor, reputacion } = datos;
  return (
    <FlatList
      style={styles.pantalla}
      contentContainerStyle={styles.contenido}
      data={datos.calificaciones}
      keyExtractor={(c, i) => `${c.fecha}-${i}`}
      ListHeaderComponent={(
        <View style={styles.cabecera}>
          <View style={styles.identidad}>
            <View style={styles.avatar}><Text style={styles.iniciales}>{iniciales(productor.nombre)}</Text></View>
            <View style={styles.identidadTexto}>
              <Text style={styles.nombre} accessibilityRole="header">{productor.nombre}</Text>
              <View style={styles.lugar}>
                <Icono nombre="lugar" tamano={tamanoIcono.s} color={colores.textoSecundario} />
                <Text style={styles.municipio}>{productor.municipio}</Text>
              </View>
              {productor.verificado ? <EtiquetaEstado tipo="exito" icono="verificado" texto="Productor verificado" /> : null}
            </View>
          </View>
          {reputacion.total ? (
            <View style={styles.reputacion}>
              <Text style={styles.promedio}>{String(reputacion.promedio).replace('.', ',')}</Text>
              <View style={styles.reputacionTexto}>
                <Estrellas promedio={reputacion.promedio} total={reputacion.total} tamano={texto.grande} />
                <Text style={styles.ayuda}>Promedio de {reputacion.total === 1 ? 'una opinión' : `${reputacion.total} opiniones`} de compradores</Text>
              </View>
            </View>
          ) : null}
        </View>
      )}
      renderItem={({ item }) => (
        <View style={styles.opinion}>
          <View style={styles.fila}>
            <Estrellas promedio={item.puntuacion} />
            <Text style={styles.fecha}>{fechaCorta(item.fecha).slice(0, 5)}</Text>
          </View>
          {/* El comentario se muestra tal como lo escribió el comprador; la franja lateral lo marca como cita. */}
          {item.comentario ? <View style={styles.cita}><Text style={styles.comentario}>{item.comentario}</Text></View> : null}
          {item.oculto ? <Text style={styles.autor}>(Comentario ocultado por la administración)</Text> : null}
          <Text style={styles.autor}>— {item.consumidor}</Text>
          {item.id && item.comentario ? <BotonReportar tipo="CALIFICACION" id={item.id} titulo={`Comentario de ${item.consumidor}`} etiqueta="Reportar comentario" /> : null}
        </View>
      )}
      ListEmptyComponent={<EstadoVacio testID="sin-opiniones" icono="estrellaVacia" titulo="Este productor aún no tiene calificaciones." mensaje="Las opiniones aparecen cuando un comprador califica un pedido entregado." />}
    />
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.superficie },
  contenido: { padding: espacio.m, gap: espacio.s, width: '100%', maxWidth: medida.contenidoMax, alignSelf: 'center' },
  cabecera: { gap: espacio.m, marginBottom: espacio.s },
  identidad: { flexDirection: 'row', alignItems: 'center', gap: espacio.m },
  avatar: {
    width: medida.avatarGrande, height: medida.avatarGrande, borderRadius: radio.pastilla, backgroundColor: colores.primario,
    alignItems: 'center', justifyContent: 'center',
  },
  iniciales: { ...tipo.grande, color: colores.textoSobrePrimario },
  identidadTexto: { flex: 1, gap: espacio.xxs },
  nombre: { ...tipo.grande },
  lugar: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  municipio: { ...tipo.cuerpo, color: colores.textoSecundario },
  reputacion: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espacio.m, backgroundColor: colores.maizClaro,
    borderRadius: radio.tarjeta, padding: espacio.m, borderLeftWidth: grosor.franja, borderLeftColor: colores.maiz,
  },
  promedio: { ...tipo.precio },
  reputacionTexto: { flex: 1, minWidth: medida.columnaTexto, gap: espacio.xxs },
  ayuda: { ...tipo.pequeno, color: colores.texto },
  opinion: {
    backgroundColor: colores.fondo, borderWidth: grosor.fino, borderColor: colores.divisor, borderRadius: radio.tarjeta,
    padding: espacio.m, gap: espacio.xs,
  },
  fila: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: espacio.s },
  fecha: { ...tipo.pequeno },
  cita: { borderLeftWidth: grosor.franja, borderLeftColor: colores.maiz, paddingLeft: espacio.s },
  comentario: { ...tipo.cuerpo },
  autor: { ...tipo.pequenoFuerte, color: colores.textoSecundario },
});
