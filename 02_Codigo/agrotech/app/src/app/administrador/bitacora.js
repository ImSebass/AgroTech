import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Aviso } from '../../componentes/Aviso';
import { CargarMas } from '../../componentes/CargarMas';
import { EstadoVacio } from '../../componentes/EstadoVacio';
import { Icono } from '../../componentes/Icono';
import { usePaginado } from '../../hooks/usePaginado';
import { api } from '../../api/cliente';
import { fechaCorta } from '../../componentes/TarjetaPedido';
import { mensajeDeError } from '../../validacion/cuenta';
import { textoDeCodigo } from '../../utilidades/formato';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../../tema/tema';

/** Un registro rechazado, fallido o bloqueado se distingue con icono y tono, además de la palabra del resultado. */
const exitoso = (resultado) => !/^(FALLIDO|RECHAZADO|BLOQUEADO|DENEGADO|ERROR)$/i.test(String(resultado || ''));

/**
 * Bitácora de auditoría (requisito de información "Bitácora de auditoría"): de la más reciente a la más antigua,
 * de a 50 (R-29). Se presenta como una línea de tiempo: fecha a la izquierda, acción y autor a la derecha.
 */
export default function BitacoraAdmin() {
  const [error, setError] = useState(null);
  const pedir = useCallback(async (pagina) => {
    const r = await api.admin.bitacora(pagina);
    return { items: r.registros, hayMas: r.hayMas };
  }, []);
  const { items: lista, hayMas, cargandoMas, recargar, cargarMas } = usePaginado(pedir);
  useFocusEffect(useCallback(() => {
    recargar().then(() => setError(null)).catch((err) => setError(mensajeDeError(err)));
  }, [recargar]));
  return (
    <FlatList
      style={styles.pantalla}
      contentContainerStyle={styles.lista}
      data={lista || []}
      keyExtractor={(b) => b.id}
      ListHeaderComponent={error ? <Aviso mensaje={error} /> : null}
      ListFooterComponent={<CargarMas hayMas={hayMas} cargando={cargandoMas} onPress={() => cargarMas().catch((err) => setError(mensajeDeError(err)))} />}
      ListEmptyComponent={lista ? <EstadoVacio icono="bitacora" titulo="La bitácora está vacía." /> : null}
      renderItem={({ item }) => {
        const ok = exitoso(item.resultado);
        return (
          <View style={styles.fila} accessible accessibilityLabel={`${textoDeCodigo(item.accion)}, ${textoDeCodigo(item.resultado)}, ${item.usuario || 'sistema'}`}>
            <View style={styles.marca}>
              <View style={[styles.punto, !ok && styles.puntoFallo]}>
                <Icono nombre={ok ? 'aceptar' : 'alerta'} tamano={tamanoIcono.xs} color={ok ? colores.textoSobrePrimario : colores.errorTexto} />
              </View>
              <View style={styles.linea} />
            </View>
            <View style={styles.cuerpo}>
              <Text style={styles.fecha}>{fechaCorta(item.fecha)}</Text>
              <Text style={styles.accion}>{textoDeCodigo(item.accion)}</Text>
              <Text style={[styles.resultado, !ok && styles.resultadoFallo]}>{textoDeCodigo(item.resultado)}</Text>
              <Text style={styles.quien}>
                {item.usuario ? `${item.usuario} (${(item.rol || '').toLowerCase()})` : 'Sistema'}
                {item.entidad ? `, sobre ${textoDeCodigo(item.entidad).toLowerCase()}` : ''}
              </Text>
            </View>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  lista: { padding: espacio.m, maxWidth: medida.contenidoMax, width: '100%', alignSelf: 'center' },
  fila: { flexDirection: 'row', gap: espacio.m },
  marca: { alignItems: 'center', width: medida.contador },
  punto: {
    width: medida.contador, height: medida.contador, borderRadius: radio.pastilla, backgroundColor: colores.primario,
    alignItems: 'center', justifyContent: 'center',
  },
  puntoFallo: { backgroundColor: colores.errorClaro, borderWidth: grosor.fino, borderColor: colores.error },
  linea: { flex: 1, width: grosor.control, backgroundColor: colores.divisor },
  cuerpo: { flex: 1, paddingBottom: espacio.m, gap: espacio.xxs },
  fecha: { ...tipo.pequeno },
  accion: { ...tipo.cuerpoFuerte },
  resultado: { ...tipo.pequenoFuerte, color: colores.primario },
  resultadoFallo: { color: colores.errorTexto },
  quien: { ...tipo.pequeno },
});
