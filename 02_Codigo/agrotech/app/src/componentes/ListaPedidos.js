import { useCallback, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Aviso } from './Aviso';
import { AvisoSinSenal } from './AvisoSinSenal';
import { guardarPedidos, pedidosLocal } from '../local/cache';
import { useTiempoReal } from '../tiempoReal/TiempoRealContext';
import { BarraFiltros, PanelFiltros, RadiosFiltro, SelectorFiltro } from './FiltrosCompactos';
import { TarjetaPedido } from './TarjetaPedido';
import { api } from '../api/cliente';
import { BotonGrande } from './BotonGrande';
import { CargarMas } from './CargarMas';
import { EstadoVacio } from './EstadoVacio';
import { PERIODOS, haceDias } from '../datos/fase2';
import { mensajeDeError } from '../validacion/cuenta';
import { colores, espacio, medida } from '../tema/tema';

const FILTROS = [{ valor: 'activos', texto: 'Activos' }, { valor: 'finalizados', texto: 'Finalizados' }, { valor: 'todos', texto: 'Todos' }];
const OPCIONES_PERIODO = PERIODOS.map((p) => ({ valor: p.valor === null ? 'siempre' : String(p.valor), texto: p.texto }));

/**
 * Lista de pedidos compartida por ambos roles (la API filtra según el rol del token).
 * RF-15 · CU-15: del más reciente al más antiguo, separando activos y finalizados, con filtro por fechas (paso 2).
 * Sin pedidos ofrece ir al catálogo (A1); sin señal muestra los guardados en el teléfono (A2).
 * Se recarga al volver a la pantalla y al deslizar hacia abajo.
 */
export function ListaPedidos({ contraparteDe, onAbrir, encabezado, vacio, accionVacio }) {
  const [filtro, setFiltro] = useState('activos');
  const [periodo, setPeriodo] = useState('siempre');
  const [borrador, setBorrador] = useState(null);
  const [pedidos, setPedidos] = useState(null);
  const [error, setError] = useState(null);
  const [desdeCache, setDesdeCache] = useState(false);
  const { versionPedidos } = useTiempoReal();
  const [cargando, setCargando] = useState(false);
  // R-29: la API entrega de a 30; «Cargar más» pide la página siguiente con los mismos filtros.
  const [pagina, setPagina] = useState(1);
  const [hayMas, setHayMas] = useState(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const turno = useRef(0);
  const masEnCurso = useRef(null);
  const consultaDe = (f, p, n) => {
    const desde = p && p !== 'siempre' ? haceDias(Number(p)) : undefined;
    return { estado: f, ...(desde ? { desde } : {}), ...(n > 1 ? { pagina: n } : {}) };
  };

  const cargarMas = async () => {
    const actual = turno.current;
    if (!hayMas || cargando || masEnCurso.current === actual || desdeCache) return;
    masEnCurso.current = actual;
    setCargandoMas(true);
    try {
      const r = await api.pedidos(consultaDe(filtro, periodo, pagina + 1));
      guardarPedidos(r.pedidos).catch(() => {});
      if (actual !== turno.current) return;
      setPedidos((previos) => {
        const vistos = new Set((previos || []).map((x) => x.id));
        return [...(previos || []), ...r.pedidos.filter((x) => !vistos.has(x.id))];
      });
      setPagina(pagina + 1);
      setHayMas(!!r.hayMas);
    } catch (err) {
      if (actual === turno.current) setError(mensajeDeError(err));
    } finally {
      if (actual === turno.current) {
        masEnCurso.current = null;
        setCargandoMas(false);
      }
    }
  };

  const cargar = useCallback(async (f, p) => {
    const actual = ++turno.current;
    setCargando(true);
    setCargandoMas(false);
    const desde = p && p !== 'siempre' ? haceDias(Number(p)) : undefined;
    try {
      const r = await api.pedidos(desde ? { estado: f, desde } : f);
      guardarPedidos(r.pedidos).catch(() => {});
      if (actual !== turno.current) return;
      setPedidos(r.pedidos);
      setPagina(1);
      setHayMas(!!r.hayMas);
      setError(null);
      setDesdeCache(false);
    } catch (err) {
      if (actual !== turno.current) return;
      // CU-15 / CU-17: sin señal se muestran los pedidos guardados en el teléfono.
      if (err.codigo === 'SIN_CONEXION') {
        const locales = await pedidosLocal({ grupo: f, desde }).catch(() => []);
        if (actual !== turno.current) return;
        setPedidos(locales);
        setHayMas(false);
        setDesdeCache(true);
        setError(null);
      } else {
        setError(mensajeDeError(err));
      }
    } finally {
      if (actual === turno.current) setCargando(false);
    }
  }, []);

  // Se recarga sola cuando llega un pedido nuevo o cambia uno (tiempo real, CA-06 y CA-08).
  useFocusEffect(useCallback(() => {
    cargar(filtro, periodo);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- versionPedidos solo dispara la recarga
  }, [cargar, filtro, periodo, versionPedidos]));

  const cambiar = (fn) => (valor) => {
    ++turno.current;
    setPedidos(null);
    setHayMas(false);
    fn(valor);
  };
  const cambiarPeriodo = (valor) => { if (periodo !== valor) cambiar(setPeriodo)(valor); };
  const criterios = periodo === 'siempre' ? [] : [{
    id: 'fecha', texto: OPCIONES_PERIODO.find((p) => p.valor === periodo).texto, quitar: () => cambiarPeriodo('siempre'),
  }];

  return (
    <FlatList
      style={styles.pantalla}
      data={pedidos || []}
      keyExtractor={(p) => p.id}
      contentContainerStyle={styles.lista}
      refreshControl={<RefreshControl refreshing={cargando} onRefresh={() => cargar(filtro, periodo)} colors={[colores.primario]} />}
      ListHeaderComponent={(
        <>
          {encabezado}
          {desdeCache ? <AvisoSinSenal /> : null}
          {error ? <Aviso tipo="sinSenal" mensaje={error} /> : null}
          <BarraFiltros principal={<SelectorFiltro etiqueta="Estado de los pedidos" opciones={FILTROS} valor={filtro}
            onCambiar={(valor) => { if (valor !== filtro) cambiar(setFiltro)(valor); }} />}
            criterios={criterios} onAbrir={() => setBorrador(periodo)} />
          {borrador !== null ? (
            <PanelFiltros testID="filtro-periodo" onCerrar={() => setBorrador(null)} onLimpiar={() => setBorrador('siempre')}
              onAplicar={() => { cambiarPeriodo(borrador); setBorrador(null); }}>
              <RadiosFiltro etiqueta="Fecha del pedido" opciones={OPCIONES_PERIODO} valor={borrador} onCambiar={setBorrador} />
            </PanelFiltros>
          ) : null}
        </>
      )}
      renderItem={({ item }) => <TarjetaPedido pedido={item} contraparte={contraparteDe(item)} onPress={() => onAbrir(item)} />}
      ListFooterComponent={<CargarMas hayMas={hayMas && !cargando && !desdeCache} cargando={cargandoMas} onPress={cargarMas} />}
      ListEmptyComponent={pedidos && !cargando && !error ? (
        <EstadoVacio
          testID="pedidos-vacio"
          icono="pedidos"
          titulo={periodo !== 'siempre' ? 'No hay pedidos en ese periodo.' : filtro === 'activos' ? vacio : filtro === 'finalizados' ? 'Aún no hay pedidos entregados o cancelados.' : 'Todavía no hay pedidos.'}
        >
          {periodo !== 'siempre' ? <BotonGrande titulo="Quitar filtros de fecha" variante="secundario" onPress={() => cambiarPeriodo('siempre')} /> : null}
          {accionVacio && filtro !== 'finalizados' && periodo === 'siempre' ? <BotonGrande titulo={accionVacio.titulo} icono={accionVacio.icono} onPress={accionVacio.onPress} /> : null}
        </EstadoVacio>
      ) : null}
    />
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  lista: { padding: espacio.m, width: '100%', maxWidth: medida.contenidoMax, alignSelf: 'center' },});
