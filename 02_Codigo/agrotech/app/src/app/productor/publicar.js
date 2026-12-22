import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { BotonGrande } from '../../componentes/BotonGrande';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Cantidad } from '../../componentes/Cantidad';
import { Aviso } from '../../componentes/Aviso';
import { PanelFiltros } from '../../componentes/FiltrosCompactos';
import { SelectorMunicipio } from '../../componentes/SelectorMunicipio';
import { Icono } from '../../componentes/Icono';
import { api } from '../../api/cliente';
import { CATEGORIAS, UNIDADES, unidad } from '../../datos/catalogo';
import { ErrorFoto, obtenerFoto } from '../../fotos/prepararFoto';
import { useSesion } from '../../sesion/SesionContext';
import { useConexion } from '../../hooks/useConexion';
import { useAsistenciaProducto } from '../../hooks/useAsistenciaProducto';
import { useSincronizacion } from '../../sync/SincronizacionContext';
import { borrarBorradorPublicacion, guardarBorradorPublicacion, leerBorradorPublicacion } from '../../local/borradorPublicacion';
import { formatoPesos, leerNumero } from '../../utilidades/formato';
import { leerCantidadPublicacion, validarPublicacion } from '../../validacion/producto';
import { mensajeDeError } from '../../validacion/cuenta';
import { anchoUtil } from '../../hooks/useEstrecho';
import { comportamientoTeclado } from '../../tema/pantalla';
import { colores, espacio, medida, tipo } from '../../tema/tema';
import { Accion, CabeceraPublicacion, InterruptorPublicacion, MAX_PUBLICACION, PortadaPublicacion, ResumenProducto, SelectorVenta, VistaVenta } from '../../pantallas/productor/PublicacionUI';

const PASOS = ['Producto', 'Datos de venta', 'Vista previa'];
const DATOS_PRODUCTO = ['nombre', 'foto', 'descripcion'];
const SUGERIBLES = ['descripcion', 'categoria', 'unidad'];
const CATEGORIAS_VENTA = CATEGORIAS.map(({ codigo, nombre }) => ({ valor: codigo, texto: nombre }));
const UNIDADES_VENTA = UNIDADES.map(({ codigo, nombre }) => ({
  valor: codigo, texto: codigo === 'kg' ? 'Kilogramo (kg)' : nombre[0].toUpperCase() + nombre.slice(1),
}));
const claveNombre = (valor) => valor.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-CO');
const fuentes = { ia: 'Sugerencia de IA', local: 'Sugerencia local', simulada: 'Sugerencia simulada' };
const mensajesTexto = {
  ambiguo: 'Escriba el nombre del producto que vende, por ejemplo, tomate chonto.',
  no_agricola: 'La asistencia está prevista para productos agroalimentarios. Puede completar los datos manualmente.',
  sin_sugerencia: 'No hay una sugerencia para este nombre. Puede completar los datos manualmente.',
};

/** Una sola publicación y un solo identificador durante todo el borrador, incluso si se pierde la red. */
export default function Publicar() {
  const router = useRouter();
  const navigation = useNavigation();
  const { usuario } = useSesion();
  const { enLinea } = useConexion();
  const sync = useSincronizacion();
  const estrecho = anchoUtil(useWindowDimensions()) < 310;
  const scrollRef = useRef(null);
  const idRef = useRef(null);
  if (!idRef.current) idRef.current = Crypto.randomUUID();
  const bloqueo = useRef(false);
  const salidaRef = useRef(null);
  const sugeridos = useRef({});
  const manuales = useRef({});
  const [restauracion, setRestauracion] = useState(undefined);
  const [fotos, setFotos] = useState(null);
  const [form, setForm] = useState({
    nombre: '', categoria: null, unidad: null, cantidad: '1', precio: '', descripcion: '', municipio: usuario.municipio,
  });
  const [marcas, setMarcas] = useState({});
  const [paso, setPaso] = useState(1);
  const [panel, setPanel] = useState(null);
  const [accionSalida, setAccionSalida] = useState(null);
  const [permitirSalir, setPermitirSalir] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [reutilizar, setReutilizar] = useState(false);
  const [precioEnfocado, setPrecioEnfocado] = useState(false);
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState(null);
  const [estadoImagen, setEstadoImagen] = useState(null);
  const [biblioteca, setBiblioteca] = useState({ imagenes: [], siguiente: null, cargando: false, error: null });
  const [cambiarMunicipio, setCambiarMunicipio] = useState(false);

  const asistencia = useAsistenciaProducto({
    idRef, enLinea, propietario: usuario.id, restauracion,
    alRestaurar: (nombre) => setForm((actual) => ({ ...actual, nombre })),
    alSugerir: (resultado) => {
      const fuente = fuentes[resultado.fuente] || (resultado.local ? fuentes.local : fuentes.ia);
      const nuevos = Object.fromEntries(SUGERIBLES.filter((campo) => !manuales.current[campo] && resultado[campo])
        .map((campo) => [campo, resultado[campo]]));
      sugeridos.current = { ...sugeridos.current, ...nuevos };
      setMarcas((actual) => ({ ...actual, ...Object.fromEntries(Object.keys(nuevos).map((campo) => [campo, fuente])) }));
      setForm((actual) => ({ ...actual, ...nuevos }));
    },
  });

  useEffect(() => {
    let vigente = true;
    leerBorradorPublicacion(usuario.id).catch(() => null).then((copia) => {
      if (!vigente) return;
      if (copia) {
        idRef.current = copia.id;
        const fallas = validarPublicacion({ ...copia.form, fotos: copia.fotos || copia.portada });
        setForm(copia.form);
        setFotos(copia.fotos);
        const origenes = copia.marcas || {};
        setMarcas(origenes);
        const pasoValido = Object.keys(fallas).some((campo) => DATOS_PRODUCTO.includes(campo)) ? 1 : Object.keys(fallas).length ? 2 : 3;
        setPaso(Math.min(copia.paso, pasoValido));
        manuales.current = copia.manuales || Object.fromEntries(SUGERIBLES.filter((campo) => !origenes[campo] && copia.form[campo])
          .map((campo) => [campo, true]));
        sugeridos.current = Object.fromEntries(SUGERIBLES.filter((campo) => origenes[campo]).map((campo) => [campo, copia.form[campo]]));
      }
      setRestauracion(copia);
    });
    return () => { vigente = false; };
  }, [usuario.id]);

  const fotoLista = fotos || asistencia.portada;
  const portadaVisible = fotos ? null : asistencia.vista || asistencia.portada;
  const uriSeleccionada = fotos?.foto.uri || asistencia.portada?.uri;
  const hayDatos = Boolean(restauracion || form.nombre || form.descripcion || fotoLista || asistencia.vista || form.precio
    || form.categoria || form.unidad || form.cantidad !== '1' || form.municipio !== usuario.municipio);
  const bloqueado = restauracion === undefined || enviando || ocupado || asistencia.guardarEnCurso;
  const u = form.unidad && unidad(form.unidad);
  const precioNum = leerNumero(form.precio);
  const habilitarIA = asistencia.activa && enLinea && form.nombre.trim().length >= 2 && !bloqueado;

  const irPaso = useCallback((destino) => {
    Keyboard.dismiss();
    setPanel(null);
    setErrorGeneral(null);
    setPaso(destino);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, []);

  const atras = useCallback(() => {
    if (bloqueado) return;
    if (paso > 1) irPaso(paso - 1);
    else if (router.canGoBack()) router.back();
    else router.replace('/productor');
  }, [bloqueado, paso, irPaso, router]);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return undefined;
    const subscripcion = BackHandler.addEventListener('hardwareBackPress', () => { atras(); return true; });
    return () => subscripcion.remove();
  }, [atras]));

  usePreventRemove(!permitirSalir && (hayDatos || paso > 1 || bloqueado), ({ data }) => {
    if (bloqueado) return;
    if (paso > 1) irPaso(paso - 1);
    else setAccionSalida(data.action);
  });

  useEffect(() => {
    if (permitirSalir) salidaRef.current?.();
  }, [permitirSalir]);

  function salir(accion) {
    salidaRef.current = accion;
    setPermitirSalir(true);
  }

  function cambiar(campo, valor) {
    asistencia.marcarCambio();
    if (SUGERIBLES.includes(campo)) {
      manuales.current[campo] = true;
      delete sugeridos.current[campo];
      setMarcas((actual) => ({ ...actual, [campo]: null }));
    }
    let limpiar = [];
    if (campo === 'nombre' && claveNombre(valor) !== claveNombre(form.nombre)) {
      asistencia.cambiarNombre(valor);
      setReutilizar(false);
      setEstadoImagen(null);
      limpiar = Object.keys(sugeridos.current);
      sugeridos.current = {};
      setMarcas({});
    }
    setForm((f) => ({
      ...f, ...Object.fromEntries(limpiar.map((s) => [s, s === 'descripcion' ? '' : null])), [campo]: valor,
    }));
    setErrores((e) => ({ ...e, [campo === 'cantidad' ? 'stock' : campo]: undefined }));
  }

  async function foto(origen) {
    setPanel(null);
    asistencia.marcarCambio();
    try {
      const r = await obtenerFoto(origen);
      if (r) {
        asistencia.fotoPropia();
        setFotos(r);
        setEstadoImagen(null);
        setErrores((e) => ({ ...e, foto: undefined }));
      }
    } catch (err) {
      setErrores((e) => ({ ...e, foto: err instanceof ErrorFoto ? err.message : 'No se pudo preparar la foto. Intente de nuevo.' }));
    }
  }

  async function cargarBiblioteca(pagina = 0) {
    setPanel('biblioteca');
    setBiblioteca((actual) => ({ ...actual, imagenes: pagina ? actual.imagenes : [], cargando: true, error: null }));
    try {
      const r = await api.asistencia.biblioteca(pagina);
      setBiblioteca((actual) => ({ imagenes: [...actual.imagenes, ...r.imagenes], siguiente: r.siguiente, cargando: false, error: null }));
    } catch (err) {
      setBiblioteca((actual) => ({ ...actual, cargando: false, error: mensajeDeError(err) }));
    }
  }

  async function usarBiblioteca(imagen) {
    if (await asistencia.cargarGuardada(imagen, (nombre) => cambiar('nombre', nombre))) {
      setPanel(null);
      setEstadoImagen('Imagen guardada disponible para revisar.');
    }
  }

  async function resolverSalida(conservar) {
    if (bloqueo.current) return;
    bloqueo.current = true;
    setOcupado(true);
    try {
      if (conservar) {
        await guardarBorradorPublicacion(usuario.id, {
          id: idRef.current, form, paso, fotos, portada: asistencia.portada, marcas, manuales: manuales.current,
        });
      } else {
        await borrarBorradorPublicacion(usuario.id);
        await asistencia.quitarPortada();
      }
      const navegar = accionSalida;
      setAccionSalida(null);
      salir(() => navigation.dispatch(navegar));
    } catch {
      setAccionSalida(null);
      setErrorGeneral('No se pudo actualizar el borrador en el dispositivo. Puede seguir editándolo.');
    } finally {
      setOcupado(false);
      bloqueo.current = false;
    }
  }

  const datos = {
    id: idRef.current, nombre: form.nombre.trim(), categoria: form.categoria, unidad: form.unidad,
    stock: leerCantidadPublicacion(form.cantidad), precio: precioNum,
    descripcion: form.descripcion.trim() || undefined, municipio: form.municipio,
    ...(!fotos && asistencia.portada ? { portadaIA: asistencia.portada.id, origenPortadaIA: asistencia.portada.origen } : {}),
  };

  function avanzar() {
    Keyboard.dismiss();
    const e = validarPublicacion({ ...form, fotos: fotoLista });
    const dePaso = Object.fromEntries(Object.entries(e).filter(([campo]) => paso === 2 || DATOS_PRODUCTO.includes(campo)));
    if (paso === 1 && asistencia.vista) {
      setErrorGeneral('Apruebe o descarte la vista previa de imagen antes de continuar.');
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    if (Object.keys(dePaso).length) {
      setErrores(dePaso);
      setErrorGeneral('Revise los campos marcados para continuar.');
      if (paso === 2 && dePaso.municipio) setCambiarMunicipio(true);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    if (paso === 1 && asistencia.imagenEnCurso) asistencia.cancelarImagen();
    if (paso === 2 && asistencia.textoEnCurso) asistencia.cancelarTexto();
    irPaso(paso + 1);
  }

  async function publicar() {
    if (paso !== 3 || bloqueo.current) return;
    const e = validarPublicacion({ ...form, fotos: fotoLista });
    if (Object.keys(e).length) {
      irPaso(Object.keys(e).some((campo) => DATOS_PRODUCTO.includes(campo)) ? 1 : 2);
      setErrores(e);
      setErrorGeneral('Revise los campos marcados para publicar.');
      return;
    }
    bloqueo.current = true;
    setEnviando(true);
    setErrorGeneral(null);
    const terminar = async (estado) => {
      await borrarBorradorPublicacion(usuario.id).catch(() => {});
      if (asistencia.portada) await asistencia.limpiarCopia();
      salir(() => router.replace({ pathname: '/productor/productos', params: { [estado]: datos.nombre } }));
    };
    const guardarEnCola = async () => {
      await sync.publicarDespues(datos, fotos);
      await terminar('enCola');
    };
    try {
      if (enLinea) {
        await api.publicarProducto(datos, fotos);
        await terminar('publicado');
      } else {
        await guardarEnCola();
      }
    } catch (err) {
      if (enLinea && err.codigo === 'SIN_CONEXION') {
        try { await guardarEnCola(); return; } catch { /* conserva los datos para reintentar */ }
      }
      const { miniatura, ...campos } = err.detalles?.campos || {};
      if (miniatura) campos.foto = miniatura;
      if (err.codigo === 'FOTO_MUY_GRANDE') campos.foto = 'La foto quedó muy pesada. Tome otra con menos detalle.';
      if (Object.keys(campos).length) {
        irPaso(Object.keys(campos).some((campo) => DATOS_PRODUCTO.includes(campo)) ? 1 : 2);
        setErrores(campos);
      }
      setErrorGeneral(err.codigo === 'SIN_CONEXION'
        ? 'No se pudo enviar ni guardar en el teléfono. Sus datos y la foto siguen aquí.' : mensajeDeError(err));
      setEnviando(false);
      bloqueo.current = false;
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }

  const elegir = (campo, valor) => { cambiar(campo, valor); setPanel(null); };
  const generarOtra = () => {
    setEstadoImagen(null);
    setReutilizar(false);
    asistencia.solicitar('imagen', form, { variante: true });
  };
  function generarImagen() {
    asistencia.solicitar('imagen', form, { reintentar: !!asistencia.errorImagen });
  }

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.pantalla}>
      <KeyboardAvoidingView behavior={comportamientoTeclado} style={styles.pantalla}>
        <CabeceraPublicacion paso={paso} onAtras={atras} />
        <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={styles.contenido}
          keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={tipo.grande}>{paso}. {PASOS[paso - 1]}</Text>
          {!enLinea ? <Aviso tipo="sinSenal" mensaje="Sin conexión. Puede publicar y dejar el envío pendiente hasta recuperar la señal." /> : null}
          {errorGeneral ? <Aviso mensaje={errorGeneral} testID="error-publicar" /> : null}
          {restauracion === undefined ? <ActivityIndicator accessibilityLabel="Recuperando borrador" color={colores.primario} /> : null}

          {paso === 1 ? (
            <>
              <CampoTexto compacto etiqueta="Nombre del producto" value={form.nombre} onChangeText={(v) => cambiar('nombre', v)}
                error={errores.nombre} placeholder="Ej.: Tomate chonto" maxLength={80} autoCapitalize="sentences" editable={!bloqueado} />
              <InterruptorPublicacion titulo="Sugerir con IA" icono="auto-fix" disabled={bloqueado}
                activo={asistencia.activa} onCambiar={asistencia.activar} />
              {asistencia.activa ? (
                <>
                  <View style={styles.acciones}>
                    <Text style={styles.ayudaIA}>Cloudflare recibe el nombre del producto.</Text>
                    <Accion titulo="Más información" icono="info" soloIcono onPress={() => setPanel('privacidad')} />
                    <Accion titulo={asistencia.errorTexto || asistencia.texto?.aviso ? 'Reintentar sugerencias' : 'Sugerir datos'}
                      icono="auto-fix" disabled={!habilitarIA || asistencia.textoEnCurso || !!(asistencia.texto && !asistencia.texto.aviso)}
                      onPress={() => { asistencia.solicitar('texto', form, { reintentar: !!(asistencia.errorTexto || asistencia.texto?.aviso) }); }} />
                  </View>
                  {asistencia.textoEnCurso ? <Text accessibilityLiveRegion="polite" style={tipo.pequeno}>Preparando descripción…</Text> : null}
                </>
              ) : null}
              <PortadaPublicacion uri={fotos?.foto.uri || portadaVisible?.uri} origen={portadaVisible?.origen} />
              {asistencia.vista || (!fotos && asistencia.activa && !asistencia.imagenEnCurso) ? (
                <View style={[styles.acciones, estrecho && styles.apiladas]}>
                {asistencia.vista ? <View style={estrecho ? null : styles.columna}>
                  <BotonGrande compacto titulo={asistencia.guardarEnCurso ? 'Guardando…' : 'Usar imagen'} icono="aceptar"
                    deshabilitado={bloqueado || !enLinea || asistencia.imagenEnCurso}
                    onPress={() => asistencia.aceptar(reutilizar).then((aceptada) => { if (aceptada) setErrores((e) => ({ ...e, foto: undefined })); })} />
                </View> : null}
                {!fotos && asistencia.activa && !asistencia.imagenEnCurso ? (
                  <View style={estrecho ? null : styles.columna}>
                    <BotonGrande compacto titulo={portadaVisible ? 'Generar otra' : asistencia.errorImagen ? 'Reintentar imagen' : 'Generar imagen'}
                      icono={portadaVisible || asistencia.errorImagen ? 'reintentar' : 'galeria'} variante="secundario" deshabilitado={!habilitarIA}
                      onPress={portadaVisible ? generarOtra : generarImagen} />
                  </View>
                ) : null}
                </View>
              ) : null}
              {asistencia.imagenEnCurso ? (
                <View style={styles.acciones}>
                  <ActivityIndicator accessibilityLabel="Generando imagen" color={colores.primario} />
                  <Text style={tipo.pequeno} accessibilityLiveRegion="polite">Generando imagen…</Text>
                  <Accion titulo="Cancelar imagen" onPress={asistencia.cancelarImagen} />
                </View>
              ) : null}
              {asistencia.errorImagen ? <Aviso mensaje={asistencia.errorImagen} testID="error-ia-imagen" /> : null}
              {asistencia.vista ? (
                <View style={styles.acciones}>
                  <InterruptorPublicacion titulo="Guardar para reutilizar" activo={reutilizar} disabled={bloqueado} onCambiar={setReutilizar} />
                  <Accion titulo="Descartar" etiqueta="Descartar vista previa" disabled={bloqueado}
                    onPress={() => { asistencia.cancelarImagen(); setEstadoImagen('Imagen descartada.'); }} />
                </View>
              ) : null}
              {asistencia.portada && !asistencia.vista ? <Text style={tipo.pequenoFuerte} accessibilityLiveRegion="polite">Imagen aprobada</Text> : null}
              {estadoImagen ? <Text style={tipo.pequeno} accessibilityLiveRegion="polite">{estadoImagen}</Text> : null}
              <BotonGrande compacto titulo="Subir foto propia" icono="foto" variante="secundario" deshabilitado={bloqueado} onPress={() => setPanel('foto')} />
              {!fotos ? <Accion titulo="Imágenes guardadas" icono="inventario" disabled={bloqueado || !enLinea || asistencia.imagenEnCurso} onPress={() => cargarBiblioteca()} /> : null}
              {errores.foto ? <Text style={styles.error} accessibilityLiveRegion="polite">{errores.foto}</Text> : null}
              <CampoTexto compacto etiqueta={marcas.descripcion ? 'Descripción sugerida' : 'Descripción (opcional)'} multiline
                value={form.descripcion} onChangeText={(v) => cambiar('descripcion', v)} error={errores.descripcion}
                editable={!bloqueado} maxLength={500} placeholder="Describa el producto para el comprador" />
              {marcas.descripcion ? <Text style={tipo.pequeno}>{marcas.descripcion}</Text> : null}
              {asistencia.errorTexto ? <Aviso mensaje={asistencia.errorTexto} testID="error-ia-texto" /> : null}
              {asistencia.texto?.aviso ? <Aviso tipo="info" mensaje={asistencia.texto.aviso} testID="aviso-ia-texto" /> : null}
              {!asistencia.texto?.aviso && mensajesTexto[asistencia.texto?.estado] ? <Text style={tipo.pequeno} accessibilityLiveRegion="polite">
                {mensajesTexto[asistencia.texto.estado]}
              </Text> : null}
            </>
          ) : null}

          {paso === 2 ? (
            <>
              <ResumenProducto nombre={datos.nombre} uri={uriSeleccionada} onEditar={() => irPaso(1)} />
              <SelectorVenta titulo="Categoría" opciones={CATEGORIAS_VENTA} valor={form.categoria} error={errores.categoria}
                fuente={marcas.categoria} abierto={panel === 'categoria'} onAbrir={() => setPanel('categoria')} onCerrar={() => setPanel(null)}
                onElegir={(v) => elegir('categoria', v)} onDescartar={() => cambiar('categoria', null)} />
              <SelectorVenta titulo="Unidad de venta" opciones={UNIDADES_VENTA} valor={form.unidad} error={errores.unidad}
                fuente={marcas.unidad} abierto={panel === 'unidad'} onAbrir={() => setPanel('unidad')} onCerrar={() => setPanel(null)}
                onElegir={(v) => elegir('unidad', v)} onDescartar={() => cambiar('unidad', null)} />
              <Cantidad integrado etiqueta="Cantidad disponible" valor={form.cantidad} onCambiar={(v) => cambiar('cantidad', v)}
                leer={leerCantidadPublicacion} error={errores.stock} sufijo={u?.nombre} />
              <CampoTexto compacto etiqueta={u ? 'Precio por ' + u.singular : 'Precio por unidad'} sufijo="COP" keyboardType="number-pad"
                value={precioEnfocado || !form.precio ? form.precio : formatoPesos(precioNum)} onFocus={() => setPrecioEnfocado(true)}
                onBlur={() => setPrecioEnfocado(false)} onChangeText={(v) => cambiar('precio', v.replace(/[^\d]/g, ''))}
                error={errores.precio} placeholder="Ej.: 4.500" maxLength={11} />
              {cambiarMunicipio ? <SelectorMunicipio valor={form.municipio} error={errores.municipio}
                onCambiar={(v) => { cambiar('municipio', v); setCambiarMunicipio(false); }} /> : (
                <View style={styles.acciones}>
                  <Icono nombre="lugar" color={colores.primarioOscuro} />
                  <Text style={styles.municipio}>{form.municipio || 'Sin municipio'}</Text>
                  <Accion titulo="Cambiar ubicación" onPress={() => setCambiarMunicipio(true)} />
                </View>
              )}
            </>
          ) : null}

          {paso === 3 ? (
            <>
              <VistaVenta datos={datos} uri={uriSeleccionada} origen={datos.origenPortadaIA} />
              <View style={styles.centrar}><Accion titulo="Editar datos" icono="editar" disabled={enviando} onPress={() => irPaso(2)} /></View>
            </>
          ) : null}
        </ScrollView>

        <View style={styles.pie}>
          <BotonGrande compacto titulo={enviando ? 'Publicando…' : ['Continuar', 'Ver vista previa', 'Publicar producto'][paso - 1]}
            icono={paso === 3 ? 'aceptar' : 'arrow-right'} iconoAlFinal={paso !== 3}
            deshabilitado={bloqueado} onPress={paso === 3 ? publicar : avanzar} />
        </View>
      </KeyboardAvoidingView>

      {panel === 'privacidad' ? (
        <PanelFiltros titulo="Datos enviados a la IA" onCerrar={() => setPanel(null)}>
          <Text style={tipo.cuerpo}>AgroTech envía únicamente el nombre que escribió al solicitar una sugerencia. Escriba solo el producto. Las fotos propias y los datos de venta permanecen en AgroTech.</Text>
          <Text style={tipo.cuerpo}>Revise las sugerencias antes de publicar. La imagen generada es representativa y puede diferir de su cosecha.</Text>
        </PanelFiltros>
      ) : null}
      {panel === 'foto' ? (
        <PanelFiltros titulo="Subir foto propia" onCerrar={() => setPanel(null)}>
          <BotonGrande compacto titulo="Tomar foto" icono="foto" variante="secundario" onPress={() => foto('camara')} />
          <BotonGrande compacto titulo="Elegir de la galería" icono="galeria" variante="secundario" onPress={() => foto('galeria')} />
        </PanelFiltros>
      ) : null}
      {panel === 'biblioteca' ? (
        <PanelFiltros titulo="Imágenes guardadas" onCerrar={() => setPanel(null)}>
          {biblioteca.imagenes.map((i) => <Accion key={i.id} titulo={i.nombre} icono="galeria" disabled={bloqueado}
            etiqueta={'Revisar imagen de ' + i.nombre} onPress={() => usarBiblioteca(i.id)} />)}
          {biblioteca.cargando ? <ActivityIndicator accessibilityLabel="Cargando imágenes guardadas" color={colores.primario} /> : null}
          {!biblioteca.cargando && !biblioteca.imagenes.length && !biblioteca.error ? <Text style={tipo.cuerpo}>Todavía no hay imágenes guardadas.</Text> : null}
          {biblioteca.error || asistencia.errorImagen ? <Aviso mensaje={biblioteca.error || asistencia.errorImagen} /> : null}
          {biblioteca.siguiente !== null ? <Accion titulo="Cargar más" disabled={biblioteca.cargando} onPress={() => cargarBiblioteca(biblioteca.siguiente)} /> : null}
        </PanelFiltros>
      ) : null}
      {accionSalida ? (
        <PanelFiltros titulo="¿Salir de la publicación?" onCerrar={() => { if (!ocupado) setAccionSalida(null); }}>
          <Text style={tipo.cuerpo}>Puede conservar los datos y la portada aprobada para continuar después.</Text>
          <BotonGrande compacto titulo="Conservar borrador" deshabilitado={ocupado} onPress={() => resolverSalida(true)} />
          <BotonGrande compacto titulo="Descartar borrador" variante="peligro" deshabilitado={ocupado} onPress={() => resolverSalida(false)} />
          <BotonGrande compacto titulo="Seguir editando" variante="secundario" deshabilitado={ocupado} onPress={() => setAccionSalida(null)} />
        </PanelFiltros>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  scroll: { flex: 1, backgroundColor: colores.fondo },
  contenido: { width: '100%', maxWidth: MAX_PUBLICACION, alignSelf: 'center', gap: espacio.s, padding: espacio.m, paddingBottom: espacio.l },
  pie: { width: '100%', maxWidth: MAX_PUBLICACION, alignSelf: 'center', paddingHorizontal: espacio.m, paddingVertical: espacio.s },
  acciones: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espacio.s },
  apiladas: { flexDirection: 'column', alignItems: 'stretch' },
  columna: { flexGrow: 1, flexBasis: 125, flexShrink: 1, minWidth: 0 },
  ayudaIA: { ...tipo.pequeno, flex: 1, minWidth: medida.fotoFila },
  error: { ...tipo.pequenoFuerte, color: colores.errorTexto },
  municipio: { ...tipo.cuerpoFuerte, flex: 1, minWidth: medida.columnaTexto / 2 },
  centrar: { alignItems: 'center' },
});
