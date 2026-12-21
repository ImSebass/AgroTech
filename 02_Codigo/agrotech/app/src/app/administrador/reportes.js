import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SelectorFiltro } from '../../componentes/FiltrosCompactos';
import { BotonGrande } from '../../componentes/BotonGrande';
import { Aviso } from '../../componentes/Aviso';
import { CargarMas } from '../../componentes/CargarMas';
import { EstadoVacio } from '../../componentes/EstadoVacio';
import { EtiquetaEstado } from '../../componentes/EtiquetaEstado';
import { Icono } from '../../componentes/Icono';
import { ESTADOS_REPORTE } from '../../componentes/PantallaMisReportes';
import { usePaginado } from '../../hooks/usePaginado';
import { api } from '../../api/cliente';
import { fechaCorta } from '../../componentes/TarjetaPedido';
import { mensajeDeError } from '../../validacion/cuenta';
import { colores, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo, toque } from '../../tema/tema';

const FILTROS = [
  { valor: 'abiertos', texto: 'Por revisar' }, { valor: 'RESUELTO', texto: 'Atendidos' },
  { valor: 'DESESTIMADO', texto: 'Desestimados' }, { valor: 'todos', texto: 'Todos' },
];
const QUE = { PRODUCTO: 'Publicación', CALIFICACION: 'Comentario', PEDIDO: 'Pedido' };
const ICONO_QUE = { PRODUCTO: 'producto', CALIFICACION: 'estrella', PEDIDO: 'pedidos' };

/** CU-18 paso 1: reportes pendientes, del más antiguo al más reciente, de a 30 con «Cargar más» (R-29). */
export default function ReportesAdmin() {
  const router = useRouter();
  const [filtro, setFiltro] = useState('abiertos');
  const [error, setError] = useState(null);
  const pedir = useCallback(async (pagina) => {
    const r = await api.admin.reportes(filtro, pagina);
    return { items: r.reportes, hayMas: r.hayMas, total: r.total };
  }, [filtro]);
  const { items: lista, setItems, hayMas, cargando, cargandoMas, recargar, cargarMas } = usePaginado(pedir);
  const [total, setTotal] = useState(null);
  useFocusEffect(useCallback(() => {
    let vigente = true;
    recargar().then((r) => { if (vigente) { setTotal(r.total); setError(null); } })
      .catch((err) => { if (vigente) setError(mensajeDeError(err)); });
    return () => { vigente = false; };
  }, [recargar]));
  const cambiar = (v) => { if (v !== filtro) { setTotal(null); setItems(null); setFiltro(v); } };

  return (
    <FlatList
      style={styles.pantalla}
      contentContainerStyle={styles.lista}
      data={lista || []}
      keyExtractor={(r) => r.id}
      ListHeaderComponent={(
        <>
          {error ? <Aviso mensaje={error} /> : null}
          <SelectorFiltro etiqueta="Estado de los reportes" opciones={FILTROS} valor={filtro} onCambiar={cambiar} />
          {total ? <Text style={styles.total} testID="reportes-total">{total === 1 ? '1 reporte' : `${total} reportes`}</Text> : null}
        </>
      )}
      ListFooterComponent={<CargarMas hayMas={!!lista && hayMas && !cargando} cargando={cargandoMas} onPress={() => cargarMas().catch((err) => setError(mensajeDeError(err)))} />}
      renderItem={({ item }) => {
        const estado = ESTADOS_REPORTE[item.estado] || ESTADOS_REPORTE.PENDIENTE;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Reporte de ${QUE[item.tipoContenido]}: ${item.motivoTexto}, contra ${item.reportado || 'desconocido'}, ${estado.texto}`}
            onPress={() => router.push(`/administrador/reporte/${item.id}`)}
            style={({ pressed }) => [styles.tarjeta, pressed && styles.presionada]}
          >
            <View style={styles.icono}>
              <Icono nombre={ICONO_QUE[item.tipoContenido] || 'reportar'} tamano={tamanoIcono.m} color={colores.errorTexto} />
            </View>
            <View style={styles.cuerpo}>
              <Text style={styles.titulo}>{QUE[item.tipoContenido]}: {item.motivoTexto}</Text>
              <Text style={styles.detalle}>Reportado: {item.reportado || 'sin nombre'}, por {item.reportante}, {fechaCorta(item.fecha)}</Text>
              {item.descripcion ? <Text style={styles.descripcion}>“{item.descripcion}”</Text> : null}
              <View style={styles.pie}>
                <EtiquetaEstado tipo={estado.tipo} icono={estado.icono} texto={estado.texto} />
                {item.reportesDelContenido > 1 ? (
                  <EtiquetaEstado tipo="error" icono="alerta" texto={`${item.reportesDelContenido} reportes sobre el mismo contenido`} />
                ) : null}
              </View>
            </View>
            <Icono nombre="siguiente" tamano={tamanoIcono.m} color={colores.textoSecundario} />
          </Pressable>
        );
      }}
      ListEmptyComponent={lista && !error ? (
        <EstadoVacio testID="reportes-vacio" icono="bandeja" titulo={filtro === 'todos' ? 'Todavía no hay reportes.' : 'No hay reportes en esta vista.'}>
          {filtro !== 'todos' ? <BotonGrande titulo="Ver todos los reportes" variante="secundario" onPress={() => cambiar('todos')} /> : null}
        </EstadoVacio>
      ) : null}
    />
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  lista: { padding: espacio.m, gap: espacio.s, maxWidth: medida.contenidoMax, width: '100%', alignSelf: 'center' },
  tarjeta: {
    minHeight: toque.boton, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.m, borderWidth: grosor.fino,
    borderColor: colores.divisor, borderRadius: radio.tarjeta, padding: espacio.m, backgroundColor: colores.fondo,
  },
  presionada: { opacity: movimiento.opacidadPresionado, borderColor: colores.primario },
  icono: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla, backgroundColor: colores.errorClaro,
    alignItems: 'center', justifyContent: 'center',
  },
  // Con letra grande el cuerpo pasa debajo del icono (flexWrap de la tarjeta) en vez de quedar en una columna mínima.
  cuerpo: { flexGrow: 1, flexShrink: 1, flexBasis: medida.columnaTexto, minWidth: 0, gap: espacio.xxs },
  titulo: { ...tipo.cuerpoFuerte },
  detalle: { ...tipo.pequeno },
  descripcion: { ...tipo.pequeno, fontStyle: 'italic', color: colores.texto },
  pie: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espacio.s },
  total: { ...tipo.pequenoFuerte, color: colores.textoSecundario, marginBottom: espacio.s },
});
