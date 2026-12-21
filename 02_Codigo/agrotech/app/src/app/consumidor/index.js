import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BotonGrande } from '../../componentes/BotonGrande';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Aviso } from '../../componentes/Aviso';
import { AvisoSinSenal } from '../../componentes/AvisoSinSenal';
import { BarraFiltros, BotonFiltro, PanelFiltros, RadiosFiltro } from '../../componentes/FiltrosCompactos';
import { TarjetaProducto } from '../../componentes/TarjetaProducto';
import { EstadoVacio } from '../../componentes/EstadoVacio';
import { Icono } from '../../componentes/Icono';
import { api } from '../../api/cliente';
import { catalogoLocal, guardarProductos } from '../../local/cache';
import { useConexion } from '../../hooks/useConexion';
import { useEstrecho } from '../../hooks/useEstrecho';
import { CATEGORIAS, categoria as datosCategoria } from '../../datos/catalogo';
import { MUNICIPIOS, sinTildes } from '../../datos/municipios';
import { useCarrito } from '../../carrito/CarritoContext';
import { formatoPesos, leerNumero } from '../../utilidades/formato';
import { ORDENES, RADIOS } from '../../datos/fase2';
import { ubicacionDelTelefono } from '../../ubicacion/ubicacion';
import { mensajeDeError } from '../../validacion/cuenta';
import { colores, elevacion, espacio, grosor, movimiento, radio, tamanoIcono, tipo, toque } from '../../tema/tema';

const TAMANO_PAGINA = 20; // RNF-01: primera página de 20 productos con miniaturas
const SIN_FILTROS = { municipio: null, categoria: null, precioMin: null, precioMax: null, q: null, orden: 'recientes', radioKm: null };
const OPCIONES_ORDEN = ORDENES.map((o) => ({ valor: o.valor, texto: o.texto, icono: o.icono }));
const OPCIONES_RADIO = RADIOS.map((r) => ({ valor: r.valor, texto: r.texto }));

const OPCIONES_MUNICIPIO = [{ valor: null, texto: 'Todos los municipios' }, ...MUNICIPIOS.map((m) => ({ valor: m, texto: m }))];
const OPCIONES_CATEGORIA = [{ valor: null, texto: 'Todas las categorías' }, ...CATEGORIAS.map((c) => ({ valor: c.codigo, texto: c.nombre, icono: c.icono }))];

/**
 * CU-03 · Catálogo con filtros (wireframe 3) · CU-11 búsqueda y orden · CU-12 «Cerca de mí».
 * Paginado de a 20; filtros por municipio, categoría y precio; sin resultados ofrece limpiar (A1);
 * sin señal (A2 · CU-17) consulta la copia del teléfono con los mismos filtros y muestra la fecha de sincronización.
 * Búsqueda por texto (≥ 3 letras) sin distinguir tildes; sin coincidencias sugiere categorías (CU-11 A1).
 * «Cerca de mí» usa la ubicación del teléfono con permiso o, si no, la del perfil (CU-12 A1); con radio sin
 * resultados propone ampliarlo (A2); sin señal no está disponible (A3).
 */
export default function Catalogo() {
  const router = useRouter();
  const { cantidadProductos } = useCarrito();
  // Cada cambio de filtro o de página es una "solicitud"; el efecto la atiende y guarda la respuesta.
  const [solicitud, setSolicitud] = useState({ filtros: SIN_FILTROS, pagina: 1, n: 0 });
  const [respondida, setRespondida] = useState(-1);
  const [productos, setProductos] = useState([]);
  const [hayMas, setHayMas] = useState(false);
  const [total, setTotal] = useState(null);
  const [error, setError] = useState(null);
  const [desdeCache, setDesdeCache] = useState(false);
  const { enLinea } = useConexion();
  const estrecho = useEstrecho();
  const enLineaRef = useRef(enLinea);
  useEffect(() => { enLineaRef.current = enLinea; }, [enLinea]);
  const [hoja, setHoja] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [errorBusqueda, setErrorBusqueda] = useState(null);
  const [extra, setExtra] = useState({}); // { sugerencias, ampliarRadio, ubicacion } de la última respuesta
  const ubicacionRef = useRef(null);
  const [avisoUbicacion, setAvisoUbicacion] = useState(null);

  const { filtros, pagina } = solicitud;
  const cargando = respondida !== solicitud.n;
  const pedir = useCallback((f, p) => setSolicitud((s) => ({ filtros: f, pagina: p, n: s.n + 1 })), []);

  useEffect(() => {
    let vigente = true;
    const f = solicitud.filtros;
    const cercania = f.orden === 'cercania';
    // El orden por defecto (recientes) no se envía: la API usa el mismo y la URL queda igual a la del MVP.
    const q = {
      ...f, orden: f.orden === 'recientes' ? undefined : f.orden, pagina: solicitud.pagina, tamano: TAMANO_PAGINA,
      ...(cercania && ubicacionRef.current ? ubicacionRef.current : {}),
    };
    // CU-12 A3: sin señal «Cerca de mí» no está disponible; la copia local se ordena por fecha.
    const local = () => catalogoLocal({ ...q, orden: cercania ? 'recientes' : f.orden }).then((r) => ({ ...r, local: true }));
    const consulta = enLineaRef.current
      ? api.catalogo(q)
        .then((r) => { guardarProductos(r.productos).catch(() => {}); return { ...r, local: false }; })
        .catch((err) => (err.codigo === 'SIN_CONEXION' ? local() : Promise.reject(err)))
      : local();
    consulta
      .then((r) => {
        if (!vigente) return;
        setProductos((prev) => (solicitud.pagina === 1 ? r.productos : [...prev, ...r.productos]));
        setHayMas(r.hayMas);
        setTotal(r.total);
        setError(null);
        setDesdeCache(r.local);
        setExtra({ sugerencias: r.sugerencias, ampliarRadio: r.ampliarRadio, ubicacion: r.ubicacion });
      })
      .catch((err) => {
        if (!vigente) return;
        setError(err);
        if (solicitud.pagina === 1) {
          setProductos([]);
          setHayMas(false);
          setTotal(null);
          setExtra({});
        }
      })
      .finally(() => { if (vigente) setRespondida(solicitud.n); });
    return () => { vigente = false; };
  }, [solicitud]);

  const hayFiltros = ['municipio', 'categoria', 'precioMin', 'precioMax', 'q', 'radioKm'].some((k) => filtros[k] !== null);

  /** CU-11 paso 1: mínimo 3 caracteres; los demás filtros se conservan. */
  const buscar = () => {
    const t = busqueda.trim();
    if (t && t.length < 3) { setErrorBusqueda('Escriba al menos 3 letras.'); return; }
    setErrorBusqueda(null);
    pedir({ ...filtros, q: t || null }, 1);
  };
  const limpiarBusqueda = () => { setBusqueda(''); setErrorBusqueda(null); pedir({ ...filtros, q: null }, 1); };

  /** CU-12 pasos 1-2: con permiso usa el GPS; si se niega, la API usa el municipio del perfil (A1). */
  const aplicarFiltros = async (nuevos) => {
    setHoja(false);
    setAvisoUbicacion(null);
    if (nuevos.orden === 'cercania' && nuevos.orden !== filtros.orden) {
      if (!enLineaRef.current) { setAvisoUbicacion('«Cerca de mí» necesita señal. Mientras tanto se muestran por fecha.'); }
      ubicacionRef.current = enLineaRef.current ? await ubicacionDelTelefono() : null;
      if (enLineaRef.current && !ubicacionRef.current) setAvisoUbicacion('No tenemos permiso para usar su ubicación: ordenamos según el municipio de su perfil.');
    }
    pedir({ ...nuevos, q: filtros.q }, 1);
  };
  const textoOrden = (ORDENES.find((o) => o.valor === filtros.orden) || ORDENES[0]).texto;
  const textoRadio = (RADIOS.find((r) => r.valor === filtros.radioKm) || RADIOS[0]).texto;

  const textoPrecio = filtros.precioMin !== null || filtros.precioMax !== null
    ? `${filtros.precioMin !== null ? formatoPesos(filtros.precioMin) : '$ 0'} – ${filtros.precioMax !== null ? formatoPesos(filtros.precioMax) : 'más'}`
    : 'Precio';

  const avisoError = error ? <Aviso mensaje={mensajeDeError(error)} /> : null;
  const quitar = (cambios) => () => pedir({ ...filtros, ...cambios }, 1);
  const criterios = [
    filtros.municipio && { id: 'municipio', texto: filtros.municipio, quitar: quitar({ municipio: null }) },
    filtros.categoria && { id: 'categoria', texto: datosCategoria(filtros.categoria).nombre, quitar: quitar({ categoria: null }) },
    textoPrecio !== 'Precio' && { id: 'precio', texto: textoPrecio, quitar: quitar({ precioMin: null, precioMax: null }) },
    filtros.orden !== 'recientes' && { id: 'orden', texto: textoOrden, quitar: quitar({ orden: 'recientes', radioKm: null }) },
    filtros.radioKm !== null && { id: 'radio', texto: textoRadio, quitar: quitar({ radioKm: null }) },
  ].filter(Boolean);
  const vigentes = cargando && pagina === 1 ? [] : productos;

  return (
    <View style={styles.pantalla}>
      <View style={styles.cabecera}>
        <View style={[styles.buscador, errorBusqueda && styles.buscadorError]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Buscar" onPress={buscar} style={styles.buscadorBoton}>
            <Icono nombre="buscar" tamano={tamanoIcono.l} color={colores.texto} />
          </Pressable>
          <TextInput
            value={busqueda}
            onChangeText={setBusqueda}
            onSubmitEditing={buscar}
            placeholder="Papa, café, mora…"
            placeholderTextColor={colores.textoSecundario}
            accessibilityLabel="Buscar productos"
            returnKeyType="search"
            style={styles.buscadorEntrada}
          />
          {filtros.q ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Quitar búsqueda" onPress={limpiarBusqueda} style={styles.buscadorBoton}>
              <Icono nombre="cerrar" tamano={tamanoIcono.m} color={colores.textoSecundario} />
            </Pressable>
          ) : null}
        </View>
        {errorBusqueda ? <Text style={styles.errorBusqueda} accessibilityLiveRegion="polite">{errorBusqueda}</Text> : null}
      </View>
      <View style={styles.barraFiltros}><BarraFiltros criterios={criterios} onAbrir={() => setHoja(true)} /></View>

      <FlatList
        data={vigentes}
        keyExtractor={(p) => p.id}
        // Con poco ancho (letra grande o pantalla pequeña) una columna: el nombre del producto no se corta.
        key={estrecho ? 'una-columna' : 'dos-columnas'}
        numColumns={estrecho ? 1 : 2}
        contentContainerStyle={styles.lista}
        onEndReachedThreshold={0.5}
        onEndReached={() => { if (hayMas && !cargando && !error) pedir(filtros, pagina + 1); }}
        refreshControl={<RefreshControl refreshing={cargando && pagina === 1 && productos.length > 0} onRefresh={() => pedir(filtros, 1)} colors={[colores.primario]} />}
        ListHeaderComponent={(
          <>
            {desdeCache ? <AvisoSinSenal detalle={filtros.q ? 'Buscamos en la copia del teléfono: puede estar desactualizada.' : 'Puede agregar al carrito; para comprar necesita conexión.'} /> : null}
            {avisoUbicacion ? <Aviso tipo="sinSenal" mensaje={avisoUbicacion} testID="aviso-ubicacion" /> : null}
            {!desdeCache && extra.ubicacion && filtros.orden === 'cercania' ? (
              <View style={styles.dato}>
                <Icono nombre="lugar" tamano={tamanoIcono.s} color={colores.textoSecundario} />
                <Text style={styles.conteo} testID="origen-cercania">Distancias desde {extra.ubicacion.origen === 'TELEFONO' ? 'su ubicación actual' : `su municipio (${extra.ubicacion.municipio})`}</Text>
              </View>
            ) : null}
            {avisoError}
            {total !== null && vigentes.length ? (
              <Text style={styles.resumen} accessibilityRole="header">
                {total} {total === 1 ? 'producto' : 'productos'}{filtros.municipio ? ` en ${filtros.municipio}` : ''}
              </Text>
            ) : null}
          </>
        )}
        renderItem={({ item }) => (
          <TarjetaProducto producto={item} onPress={() => router.push(`/consumidor/producto/${item.id}`)} />
        )}
        ListEmptyComponent={!cargando && !error ? (
          <EstadoVacio
            testID="catalogo-vacio"
            icono={desdeCache ? 'sinSenal' : hayFiltros ? 'buscar' : 'brote'}
            titulo={filtros.q ? `No encontramos «${filtros.q}».` : filtros.radioKm ? `No hay productores a menos de ${filtros.radioKm} km.` : hayFiltros ? 'No hay productos con esos filtros.' : desdeCache ? 'Aún no hay productos guardados en el teléfono.' : 'Todavía no hay productos publicados.'}
            mensaje={desdeCache && !hayFiltros ? 'Conéctese una vez para descargar el catálogo.' : null}
          >
            {extra.sugerencias && extra.sugerencias.length ? (
              <View style={styles.sugerencias} testID="sugerencias">
                <Text style={styles.sugerenciasTitulo}>Pruebe con estas categorías:</Text>
                {extra.sugerencias.map((c) => (
                  <BotonGrande key={c} titulo={datosCategoria(c).nombre} icono={datosCategoria(c).icono} variante="secundario"
                    onPress={() => { setBusqueda(''); pedir({ ...filtros, q: null, categoria: c }, 1); }} />
                ))}
              </View>
            ) : null}
            {extra.ampliarRadio ? (
              <BotonGrande titulo={`Ampliar a ${extra.ampliarRadio.sugeridoKm} km`} onPress={() => pedir({ ...filtros, radioKm: extra.ampliarRadio.sugeridoKm }, 1)} />
            ) : null}
            {hayFiltros ? <BotonGrande titulo="Limpiar filtros" icono="cerrar" variante="secundario" onPress={() => { setBusqueda(''); pedir(SIN_FILTROS, 1); }} /> : null}
          </EstadoVacio>
        ) : null}
        ListFooterComponent={cargando ? <ActivityIndicator style={styles.pie} color={colores.primario} /> : null}
      />

      <View style={[styles.barraInferior, estrecho && styles.barraInferiorEstrecha]}>
        <Accion estrecho={estrecho} icono="carrito" texto={cantidadProductos ? `Mi carrito (${cantidadProductos})` : 'Mi carrito'} visible="Carrito" contador={cantidadProductos} onPress={() => router.push('/consumidor/carrito')} />
        <Accion estrecho={estrecho} icono="pedidos" texto="Mis pedidos" visible="Pedidos" onPress={() => router.push('/consumidor/pedidos')} />
        <Accion estrecho={estrecho} icono="mensajes" texto="Mensajes" onPress={() => router.push('/consumidor/mensajes')} />
        <Accion estrecho={estrecho} icono="cuenta" texto="Mi cuenta" visible="Cuenta" onPress={() => router.push('/consumidor/cuenta')} />
      </View>

      {hoja ? <FiltrosCatalogo filtros={filtros} onCerrar={() => setHoja(false)} onAplicar={aplicarFiltros} /> : null}
    </View>
  );
}

/**
 * Destino de la barra inferior: icono y palabra corta visible; el nombre accesible es el completo («Mis pedidos»).
 * El carrito muestra cuántos productos lleva en una tablilla maíz, el mismo código que el precio.
 */
function Accion({ icono, texto: t, visible, contador, onPress, estrecho }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t} onPress={onPress} style={({ pressed }) => [styles.accion, estrecho && styles.accionEstrecha, pressed && styles.presionado]}>
      <View>
        <Icono nombre={icono} tamano={tamanoIcono.l} color={colores.texto} />
        {contador ? (
          <View style={styles.contador}><Text style={styles.contadorTexto}>{contador}</Text></View>
        ) : null}
      </View>
      <Text style={styles.accionTexto}>{visible || t}</Text>
    </Pressable>
  );
}

function FiltrosCatalogo({ filtros, onAplicar, onCerrar }) {
  const [borrador, setBorrador] = useState(filtros);
  const [municipios, setMunicipios] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [min, setMin] = useState(filtros.precioMin !== null ? String(filtros.precioMin) : '');
  const [max, setMax] = useState(filtros.precioMax !== null ? String(filtros.precioMax) : '');
  const [error, setError] = useState(null);

  const aplicar = () => {
    const a = min ? leerNumero(min) : null;
    const b = max ? leerNumero(max) : null;
    if ((a !== null && !Number.isFinite(a)) || (b !== null && !Number.isFinite(b))) return setError('Escriba solo números.');
    if (a !== null && b !== null && a > b) return setError('El precio máximo debe ser mayor que el mínimo.');
    return onAplicar({ ...borrador, precioMin: a, precioMax: b, radioKm: borrador.orden === 'cercania' ? borrador.radioKm : null });
  };
  const cambiar = (campo) => (valor) => setBorrador((anterior) => ({ ...anterior, [campo]: valor }));
  const limpiar = () => { setBorrador(SIN_FILTROS); setMin(''); setMax(''); setError(null); };

  return (
    <PanelFiltros onCerrar={onCerrar} onAplicar={aplicar} onLimpiar={limpiar}>
        <BotonFiltro texto={borrador.municipio || 'Municipio'} etiqueta="Elegir municipio" icono="lugar" onPress={() => setMunicipios(!municipios)} />
        {municipios ? (
          <>
            <CampoTexto etiqueta="Buscar municipio" value={busqueda} onChangeText={setBusqueda} />
            <RadiosFiltro etiqueta="Municipio" opciones={OPCIONES_MUNICIPIO.filter((o) => !o.valor || sinTildes(o.texto).includes(sinTildes(busqueda)))}
              valor={borrador.municipio} onCambiar={(v) => { cambiar('municipio')(v); setMunicipios(false); }} />
          </>
        ) : null}
        <RadiosFiltro etiqueta="Categoría" opciones={OPCIONES_CATEGORIA} valor={borrador.categoria} onCambiar={cambiar('categoria')} />
        <Text style={tipo.cuerpoFuerte} accessibilityRole="header">Precio por unidad de venta</Text>
        {error ? <Aviso mensaje={error} /> : null}
        <CampoTexto etiqueta="Desde ($)" value={min} onChangeText={(t) => setMin(t.replace(/[^\d.]/g, ''))} keyboardType="number-pad" placeholder="Ej.: 1000" />
        <CampoTexto etiqueta="Hasta ($)" value={max} onChangeText={(t) => setMax(t.replace(/[^\d.]/g, ''))} keyboardType="number-pad" placeholder="Ej.: 50000" />
        <RadiosFiltro etiqueta="Ordenar por" opciones={OPCIONES_ORDEN} valor={borrador.orden} onCambiar={cambiar('orden')} />
        {borrador.orden === 'cercania' ? <RadiosFiltro etiqueta="¿Qué tan lejos?" opciones={OPCIONES_RADIO}
          valor={borrador.radioKm} onCambiar={cambiar('radioKm')} /> : null}
    </PanelFiltros>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.superficie },
  cabecera: { backgroundColor: colores.fondo, paddingHorizontal: espacio.m, paddingTop: espacio.s },
  buscador: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colores.superficie, borderRadius: radio.pastilla,
    borderWidth: grosor.control, borderColor: colores.superficie, paddingHorizontal: espacio.xs,
  },
  buscadorError: { borderColor: colores.error },
  // Sin interlínea: en Android desplaza el texto dentro del campo.
  buscadorEntrada: { ...tipo.cuerpo, lineHeight: undefined, flex: 1, minWidth: 0, minHeight: toque.boton },
  buscadorBoton: { minWidth: toque.minimo, minHeight: toque.minimo, alignItems: 'center', justifyContent: 'center' },
  errorBusqueda: { ...tipo.pequenoFuerte, color: colores.error, marginTop: espacio.xs, marginHorizontal: espacio.m },
  sugerencias: { alignSelf: 'stretch', marginTop: espacio.s },
  sugerenciasTitulo: { ...tipo.cuerpo, color: colores.textoSecundario, textAlign: 'center', marginBottom: espacio.xs },
  // flexShrink 0: con una lista larga, la vista web aplastaba la barra de filtros (hallado por la suite E2E).
  barraFiltros: { flexShrink: 0, paddingHorizontal: espacio.m, backgroundColor: colores.fondo, borderBottomWidth: grosor.fino, borderBottomColor: colores.divisor },
  presionado: { opacity: movimiento.opacidadPresionado },
  lista: { padding: espacio.s, paddingTop: espacio.m, flexGrow: 1 },
  dato: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, marginHorizontal: espacio.xs, marginBottom: espacio.xs },
  conteo: { ...tipo.pequeno },
  resumen: { ...tipo.titulo, marginHorizontal: espacio.xs, marginBottom: espacio.s },
  pie: { padding: espacio.m },
  barraInferior: {
    flexDirection: 'row', backgroundColor: colores.fondo, borderTopWidth: grosor.fino, borderTopColor: colores.divisor,
    paddingVertical: espacio.xs, ...elevacion.barra,
  },
  // Con poco ancho, dos filas de dos destinos: cada palabra cabe entera.
  barraInferiorEstrecha: { flexWrap: 'wrap' },
  accion: { flex: 1, minHeight: toque.boton, alignItems: 'center', justifyContent: 'center', gap: espacio.xxs },
  accionEstrecha: { flexBasis: '50%', flexGrow: 0 },
  accionTexto: { ...tipo.pequenoFuerte, textAlign: 'center' },
  contador: {
    position: 'absolute', top: -espacio.xs, right: -espacio.s - espacio.xs, minWidth: tamanoIcono.m,
    backgroundColor: colores.maiz, borderRadius: radio.tablilla, paddingHorizontal: espacio.xs, alignItems: 'center',
  },
  contadorTexto: { ...tipo.pequenoFuerte, color: colores.texto },
});
