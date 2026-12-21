import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Aviso } from '../../componentes/Aviso';
import { AvisoSinSenal } from '../../componentes/AvisoSinSenal';
import { SelectorFiltro } from '../../componentes/FiltrosCompactos';
import { api } from '../../api/cliente';
import { guardarMeta, leerMeta } from '../../local/baseLocal';
import { unidad as datosUnidad } from '../../datos/catalogo';
import { useTiempoReal } from '../../tiempoReal/TiempoRealContext';
import { cantidadDePedidos, formatoCantidad, formatoPesos, textoSincronizacion } from '../../utilidades/formato';
import { mensajeDeError } from '../../validacion/cuenta';
import { Icono } from '../../componentes/Icono';
import { marco } from '../../tema/pantalla';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo, toque } from '../../tema/tema';

const PERIODOS = [
  { valor: 'semana', texto: '7 días' },
  { valor: 'mes', texto: 'Este mes' },
  { valor: 'mes_anterior', texto: 'Mes pasado' },
  { valor: 'anio', texto: 'Este año' },
];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const etiquetaFecha = (f) => (f.length === 7 ? MESES[Number(f.slice(5, 7)) - 1] : `${Number(f.slice(8, 10))} ${MESES[Number(f.slice(5, 7)) - 1]}`);
const pesosCortos = (n) => (n >= 1e6 ? `$ ${String(Math.round(n / 1e5) / 10).replace('.', ',')} M` : n >= 1e3 ? `$ ${Math.round(n / 1e3)} mil` : formatoPesos(n));

/**
 * CU-07 · Mis ventas (RF-07, wireframe 6): pedidos entregados, ingresos, productos de mayor rotación
 * y gráfico del periodo. Sin señal muestra los últimos datos con su fecha de corte (A2);
 * sin ventas, indicadores en cero con orientación (A1).
 */
export default function Ventas() {
  const [periodo, setPeriodo] = useState('mes');
  const [datos, setDatos] = useState(null);
  const [desdeCache, setDesdeCache] = useState(false);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [seleccion, setSeleccion] = useState(null);
  const { versionPedidos } = useTiempoReal();

  const cargar = useCallback(async (p) => {
    setCargando(true);
    setSeleccion(null);
    try {
      const r = await api.ventas({ periodo: p });
      setDatos(r);
      setDesdeCache(false);
      setError(null);
      guardarMeta(`ventas:${p}`, JSON.stringify(r)).catch(() => {});
    } catch (err) {
      const guardado = err.codigo === 'SIN_CONEXION' ? await leerMeta(`ventas:${p}`).catch(() => null) : null;
      if (guardado) {
        setDatos(JSON.parse(guardado));
        setDesdeCache(true);
        setError(null);
      } else {
        setDatos(null);
        setError(err.codigo === 'SIN_CONEXION' ? 'Sin señal y sin datos guardados de este periodo. Conéctese para verlos.' : mensajeDeError(err));
      }
    } finally {
      setCargando(false);
    }
  }, []);

  // Al cambiar de periodo y cuando un pedido cambia de estado (una entrega suma la venta al panel, CU-13 paso 4).
  useEffect(() => {
    let vigente = true;
    Promise.resolve().then(() => { if (vigente) cargar(periodo); });
    return () => { vigente = false; };
  }, [periodo, cargar, versionPedidos]);

  return (
    <ScrollView style={marco.pantallaSuperficie} contentContainerStyle={marco.contenido} refreshControl={<RefreshControl refreshing={cargando && !!datos} onRefresh={() => cargar(periodo)} colors={[colores.primario]} />}>
      <SelectorFiltro etiqueta="Periodo" opciones={PERIODOS} valor={periodo} onCambiar={setPeriodo} />
      {desdeCache && datos ? <AvisoSinSenal detalle={`Cifras con corte ${textoSincronizacion(datos.generadoEn)}.`} /> : null}
      {error ? <Aviso tipo="sinSenal" mensaje={error} /> : null}
      {datos && datos.correccion ? <Aviso tipo="info" mensaje={datos.correccion} /> : null}
      {!datos && !error ? <ActivityIndicator size="large" color={colores.primario} style={styles.cargando} /> : null}
      {datos ? <Panel datos={datos} seleccion={seleccion} onSeleccion={setSeleccion} /> : null}
    </ScrollView>
  );
}

function Panel({ datos, seleccion, onSeleccion }) {
  const { resumen, serie, topProductos, enCurso, periodo } = datos;
  const sinVentas = resumen.pedidosEntregados === 0;
  return (
    <View style={styles.panel}>
      <Text style={styles.rango}>{etiquetaFecha(periodo.desde)} – {etiquetaFecha(periodo.hasta)}</Text>
      {/* El dato principal (ingresos) ocupa toda la fila: los montos en pesos no se recortan en pantallas angostas. */}
      <Indicador titulo="Ingresos del periodo" icono="dinero" valor={formatoPesos(resumen.ingresos)} testID="kpi-ingresos" destacado />
      <View style={styles.indicadores}>
        <Indicador titulo="Pedidos entregados" icono="entregado" valor={String(resumen.pedidosEntregados)} testID="kpi-pedidos" />
        <Indicador titulo="Promedio por pedido" icono="tendencia" valor={formatoPesos(resumen.ticketPromedio)} testID="kpi-promedio" />
      </View>

      {sinVentas ? (
        <Aviso tipo="info" testID="sin-ventas" mensaje="Aún no tiene ventas en este periodo. Una venta cuenta cuando marca el pedido como «Entregado»." />
      ) : (
        <Grafico serie={serie} agrupacion={periodo.agrupacion} seleccion={seleccion} onSeleccion={onSeleccion} />
      )}

      {topProductos.length ? (
        <View style={styles.seccion}>
          <Text style={styles.subtitulo}>Lo que más vende</Text>
          {topProductos.map((p, i) => {
            const u = datosUnidad(p.unidad);
            const ancho = `${Math.max(4, Math.round((p.ingresos / topProductos[0].ingresos) * 100))}%`;
            return (
              <View key={p.idProducto} style={styles.top} accessibilityLabel={`${i + 1}. ${p.nombre}: ${formatoCantidad(p.cantidad)} ${p.cantidad === 1 ? u.singular : u.plural}, ${formatoPesos(p.ingresos)}, ${cantidadDePedidos(p.pedidos)}`}>
                <View style={styles.topFila}>
                  <Text style={styles.topNombre}>{i + 1}. {p.nombre}</Text>
                  <Text style={styles.topValor}>{formatoPesos(p.ingresos)}</Text>
                </View>
                <View style={styles.topBarraFondo}><View style={[styles.topBarra, { width: ancho }]} /></View>
                <Text style={styles.topDetalle}>{formatoCantidad(p.cantidad)} {p.cantidad === 1 ? u.singular : u.plural}, {p.pedidos} {p.pedidos === 1 ? 'pedido' : 'pedidos'}</Text>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={styles.enCurso} testID="en-curso">
        <Icono nombre="entrega" tamano={tamanoIcono.l} color={colores.texto} />
        <View style={styles.enCursoTextos}>
          <Text style={styles.enCursoTexto}>
            En curso: {enCurso.pedidos} {enCurso.pedidos === 1 ? 'pedido' : 'pedidos'} por {formatoPesos(enCurso.valor)}.
          </Text>
          <Text style={styles.enCursoNota}>Cuentan como venta al entregarlos.</Text>
        </View>
      </View>
    </View>
  );
}

function Indicador({ titulo, valor, destacado, icono, testID }) {
  return (
    <View style={destacado ? styles.indicadorDestacado : styles.indicador} testID={testID} accessibilityLabel={`${titulo}: ${valor}`}>
      <View style={styles.indicadorCabeza}>
        {icono ? <Icono nombre={icono} tamano={tamanoIcono.s} color={destacado ? colores.primarioOscuro : colores.textoSecundario} /> : null}
        <Text style={[styles.indicadorTitulo, destacado && styles.indicadorTituloDestacado]}>{titulo}</Text>
      </View>
      <Text style={[styles.indicadorValor, destacado && styles.indicadorValorDestacado]}>{valor}</Text>
    </View>
  );
}

/**
 * Barras de ingresos del periodo (una serie: un solo tono, sin leyenda; el título la nombra).
 * Barras delgadas con 2 px de separación y extremo redondeado sobre la línea base.
 * AT-08-001 (accesibilidad): con 30 días cada barra mide menos de 48 dp, así que las barras no son botones sueltos.
 * Todo el gráfico es una sola zona táctil (un toque elige la barra más cercana) y dos botones de 48 dp recorren los
 * días o meses; la fecha y el monto elegidos se leen arriba y los anuncia el lector de pantalla.
 */
function Grafico({ serie, agrupacion, seleccion, onSeleccion }) {
  const [ancho, setAncho] = useState(0);
  const maximo = Math.max(...serie.map((d) => d.ingresos), 1);
  const elegido = seleccion !== null ? serie[seleccion] : null;
  const unidadTiempo = agrupacion === 'dia' ? 'Día' : 'Mes';
  const mover = (paso) => {
    const actual = seleccion === null ? (paso > 0 ? -1 : serie.length) : seleccion;
    onSeleccion(Math.min(serie.length - 1, Math.max(0, actual + paso)));
  };
  const tocar = (e) => {
    if (!ancho) return;
    const x = e.nativeEvent.locationX;
    onSeleccion(Math.min(serie.length - 1, Math.max(0, Math.floor((x / ancho) * serie.length))));
  };
  const lectura = elegido
    ? `${etiquetaFecha(elegido.fecha)}: ${formatoPesos(elegido.ingresos)}, ${elegido.pedidos} ${elegido.pedidos === 1 ? 'pedido' : 'pedidos'}`
    : `Máximo ${pesosCortos(maximo)}. Toque el gráfico o use las flechas para ver cada ${unidadTiempo.toLowerCase()}`;
  return (
    <View style={styles.seccion} testID="grafico-ventas">
      <Text style={styles.subtitulo}>Ingresos por {agrupacion === 'dia' ? 'día' : 'mes'}</Text>
      <View style={styles.lecturaFila}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${unidadTiempo} anterior`} onPress={() => mover(-1)} style={styles.flecha}>
          <Icono nombre="atras" tamano={tamanoIcono.m} color={colores.primario} />
        </Pressable>
        <Text style={styles.lectura} accessibilityLiveRegion="polite" testID="lectura-grafico">{lectura}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${unidadTiempo} siguiente`} onPress={() => mover(1)} style={styles.flecha}>
          <Icono nombre="siguiente" tamano={tamanoIcono.m} color={colores.primario} />
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Gráfico de ingresos por ${agrupacion === 'dia' ? 'día' : 'mes'}, ${serie.length} barras. ${lectura}`}
        onPress={tocar}
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
        style={styles.barras}
      >
        {serie.map((d, i) => (
          <View key={d.fecha} style={styles.barraToque}>
            <View style={[styles.barra, { height: `${(d.ingresos / maximo) * 100}%` }, d.ingresos > 0 && styles.barraMinima, i === seleccion && styles.barraElegida]} />
          </View>
        ))}
      </Pressable>
      {/* Eje con tres marcas (inicio, mitad y fin): con letra grande una etiqueta por barra no cabe. */}
      <View style={styles.ejeX}>
        {[0, Math.floor((serie.length - 1) / 2), serie.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
          <Text key={serie[i].fecha} style={styles.ejeEtiqueta}>{etiquetaFecha(serie[i].fecha)}</Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cargando: { marginTop: espacio.xl },
  panel: { gap: espacio.m },
  rango: { ...tipo.pequenoFuerte, color: colores.textoSecundario },
  indicadores: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  indicador: {
    flexGrow: 1, flexBasis: medida.columnaTexto, borderRadius: radio.control, padding: espacio.m, backgroundColor: colores.fondo,
    borderWidth: grosor.fino, borderColor: colores.divisor, gap: espacio.xs,
  },
  indicadorDestacado: { borderRadius: radio.tarjeta, padding: espacio.m, backgroundColor: colores.primarioClaro, gap: espacio.xs },
  indicadorCabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  indicadorValorDestacado: { ...tipo.precio, color: colores.primarioOscuro },
  indicadorValor: { ...tipo.titulo },
  indicadorTitulo: { ...tipo.pequeno, flexShrink: 1 },
  indicadorTituloDestacado: { ...tipo.pequenoFuerte, color: colores.primarioOscuro },
  seccion: {
    padding: espacio.m, borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor,
    backgroundColor: colores.fondo, gap: espacio.xs,
  },
  subtitulo: { ...tipo.titulo },
  lecturaFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, marginBottom: espacio.s },
  lectura: { ...tipo.pequeno, color: colores.texto, flex: 1, minWidth: 0, textAlign: 'center' },
  flecha: {
    width: toque.minimo, height: toque.minimo, borderRadius: radio.pastilla, borderWidth: grosor.control, borderColor: colores.primario,
    alignItems: 'center', justifyContent: 'center',
  },
  barras: { flexDirection: 'row', alignItems: 'flex-end', height: medida.grafico, borderBottomWidth: grosor.fino, borderBottomColor: colores.borde },
  barraToque: { flex: 1, height: '100%', justifyContent: 'flex-end', paddingHorizontal: espacio.xxs / 2 },
  barra: { backgroundColor: colores.primario, borderTopLeftRadius: radio.tablilla, borderTopRightRadius: radio.tablilla },
  barraMinima: { minHeight: medida.barraMinima },
  barraElegida: { backgroundColor: colores.primarioOscuro },
  ejeX: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: espacio.s, marginTop: espacio.xxs },
  ejeEtiqueta: { ...tipo.pequeno },
  top: { marginTop: espacio.s, gap: espacio.xxs },
  topFila: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: espacio.s },
  topNombre: { ...tipo.cuerpoFuerte, flexShrink: 1 },
  topValor: { ...tipo.cuerpoFuerte },
  topBarraFondo: { height: medida.barraProgreso, backgroundColor: colores.superficie, borderRadius: radio.pastilla },
  topBarra: { height: medida.barraProgreso, backgroundColor: colores.primario, borderRadius: radio.pastilla },
  topDetalle: { ...tipo.pequeno },
  enCurso: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.m, borderRadius: radio.tarjeta, padding: espacio.m,
    backgroundColor: colores.maizClaro, borderLeftWidth: grosor.franja, borderLeftColor: colores.maiz,
  },
  enCursoTextos: { flex: 1, gap: espacio.xxs },
  enCursoTexto: { ...tipo.cuerpoFuerte },
  enCursoNota: { ...tipo.pequeno },
});
