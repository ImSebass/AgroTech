import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Aviso } from '../../componentes/Aviso';
import { EstadoVacio } from '../../componentes/EstadoVacio';
import { EtiquetaEstado } from '../../componentes/EtiquetaEstado';
import { Icono } from '../../componentes/Icono';
import { api } from '../../api/cliente';
import { fechaCorta } from '../../componentes/TarjetaPedido';
import { mensajeDeError } from '../../validacion/cuenta';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../../tema/tema';

/** Estado de la solicitud con palabra, icono y tono. */
const ESTADOS = {
  PENDIENTE: { texto: 'En trámite', tipo: 'pendiente', icono: 'pendiente' },
  APLAZADA: { texto: 'Aplazada por pedidos en curso', tipo: 'info', icono: 'pausar' },
  COMPLETADA: { texto: 'Completada', tipo: 'exito', icono: 'aprobado' },
  DESISTIDA: { texto: 'Desistida', tipo: 'neutro', icono: 'desestimar' },
};

/** Apoyo a CU-20: solicitudes de supresión y su plazo legal (15 días hábiles). Los datos del titular ya no se muestran. */
export default function SupresionesAdmin() {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(null);
  useFocusEffect(useCallback(() => {
    api.admin.supresiones().then((r) => setLista(r.solicitudes)).catch((err) => setError(mensajeDeError(err)));
  }, []));
  return (
    <FlatList
      style={styles.pantalla}
      contentContainerStyle={styles.lista}
      data={lista || []}
      keyExtractor={(s) => s.id}
      ListHeaderComponent={(
        <>
          {error ? <Aviso mensaje={error} /> : null}
          <View style={styles.nota}>
            <Icono nombre="privacidad" tamano={tamanoIcono.m} color={colores.textoSecundario} />
            <Text style={styles.notaTexto}>Ley 1581 de 2012: cada solicitud se responde en 15 días hábiles. Los datos del titular no se muestran.</Text>
          </View>
        </>
      )}
      renderItem={({ item }) => {
        const e = ESTADOS[item.estado] || { texto: item.estado, tipo: 'neutro' };
        return (
          <View style={styles.tarjeta}>
            <View style={styles.cabeza}>
              <Icono nombre={item.rol === 'PRODUCTOR' ? 'productor' : 'carrito'} tamano={tamanoIcono.m} color={colores.textoSecundario} />
              <Text style={styles.titulo}>{item.rol === 'PRODUCTOR' ? 'Productor' : 'Consumidor'}</Text>
            </View>
            <EtiquetaEstado tipo={e.tipo} icono={e.icono} texto={e.texto} />
            <View style={styles.fechas}>
              <Text style={styles.detalle}>Solicitada el {fechaCorta(item.fechaSolicitud)}</Text>
              <Text style={styles.limite}>Fecha límite: {item.fechaLimite}</Text>
            </View>
            {item.observacion ? <Text style={styles.detalle}>{item.observacion}</Text> : null}
          </View>
        );
      }}
      ListEmptyComponent={lista ? <EstadoVacio icono="supresion" titulo="No hay solicitudes." /> : null}
    />
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  lista: { padding: espacio.m, gap: espacio.s, maxWidth: medida.contenidoMax, width: '100%', alignSelf: 'center' },
  nota: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, backgroundColor: colores.superficie, borderRadius: radio.control, padding: espacio.m, marginBottom: espacio.s },
  notaTexto: { ...tipo.pequeno, flex: 1 },
  tarjeta: {
    backgroundColor: colores.fondo, borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor,
    padding: espacio.m, gap: espacio.xs,
  },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
  titulo: { ...tipo.cuerpoFuerte, flex: 1 },
  fechas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espacio.m },
  detalle: { ...tipo.pequeno },
  limite: { ...tipo.pequenoFuerte },
});
