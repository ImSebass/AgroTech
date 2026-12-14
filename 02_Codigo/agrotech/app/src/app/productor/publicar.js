import { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { BotonGrande } from '../../componentes/BotonGrande';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Cantidad } from '../../componentes/Cantidad';
import { Opciones } from '../../componentes/Opciones';
import { Aviso } from '../../componentes/Aviso';
import { SelectorMunicipio } from '../../componentes/SelectorMunicipio';
import { api } from '../../api/cliente';
import { CATEGORIAS, PRODUCTOS_FRECUENTES, UNIDADES, unidad as datosUnidad } from '../../datos/catalogo';
import { ErrorFoto, obtenerFoto } from '../../fotos/prepararFoto';
import { useSesion } from '../../sesion/SesionContext';
import { useConexion } from '../../hooks/useConexion';
import { useSincronizacion } from '../../sync/SincronizacionContext';
import { formatoPesos, leerNumero } from '../../utilidades/formato';
import { validarPublicacion } from '../../validacion/producto';
import { mensajeDeError } from '../../validacion/cuenta';
import { Icono } from '../../componentes/Icono';
import { Precio } from '../../componentes/Precio';
import { SeccionPaso } from '../../componentes/SeccionPaso';
import { marco } from '../../tema/pantalla';
import { colores, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo, toque } from '../../tema/tema';

/**
 * CU-02 · Publicar un producto (wireframe 2, a un toque desde el inicio).
 * Foto → qué vende → cuánto y cómo → precio → Publicar. El municipio sale del perfil.
 * El id se genera en el teléfono una sola vez: si la red falla y se reintenta, la API no duplica (A3).
 * Sin señal (CU-17, CA-04) la publicación queda en la cola del teléfono y se publica sola al volver la red.
 */
export default function Publicar() {
  const router = useRouter();
  const { usuario } = useSesion();
  const { enLinea } = useConexion();
  const sync = useSincronizacion();
  const scrollRef = useRef(null);
  const idRef = useRef(Crypto.randomUUID());

  const [fotos, setFotos] = useState(null);
  const [form, setForm] = useState({
    nombre: '', categoria: null, unidad: null, cantidad: '1', precio: '', descripcion: '', municipio: usuario.municipio,
  });
  const [cambiarMunicipio, setCambiarMunicipio] = useState(false);
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const u = form.unidad ? datosUnidad(form.unidad) : null;
  const precioNum = leerNumero(form.precio);

  const cambiar = (campo) => (valor) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    const clave = campo === 'cantidad' ? 'stock' : campo;
    if (errores[clave]) setErrores((e) => ({ ...e, [clave]: undefined }));
  };

  const elegirFrecuente = (nombre) => {
    const p = PRODUCTOS_FRECUENTES.find((x) => x.nombre === nombre);
    setForm((f) => ({ ...f, nombre: p.nombre, categoria: p.categoria, unidad: p.unidad }));
    setErrores((e) => ({ ...e, nombre: undefined, categoria: undefined, unidad: undefined }));
  };

  async function foto(origen) {
    try {
      const r = await obtenerFoto(origen);
      if (r) {
        setFotos(r);
        setErrores((e) => ({ ...e, foto: undefined }));
      }
    } catch (err) {
      setErrores((e) => ({ ...e, foto: err instanceof ErrorFoto ? err.message : 'No se pudo preparar la foto. Intente de nuevo.' }));
    }
  }

  async function publicar() {
    const e = validarPublicacion({ ...form, fotos });
    setErrores(e);
    setErrorGeneral(null);
    if (Object.keys(e).length) {
      setErrorGeneral('Falta información. Revise lo marcado en rojo.');
      scrollRef.current && scrollRef.current.scrollTo({ y: 0, animated: true });
      return;
    }
    setEnviando(true);
    const datos = {
      id: idRef.current,
      nombre: form.nombre.trim(),
      categoria: form.categoria,
      unidad: form.unidad,
      stock: leerNumero(form.cantidad, { decimales: true }),
      precio: precioNum,
      descripcion: form.descripcion.trim() || undefined,
      municipio: form.municipio,
    };
    const guardarEnCola = async () => {
      await sync.publicarDespues(datos, fotos);
      router.replace({ pathname: '/productor/productos', params: { enCola: datos.nombre } });
    };
    try {
      if (!enLinea) {
        await guardarEnCola();
        return;
      }
      await api.publicarProducto(datos, fotos);
      router.replace({ pathname: '/productor/productos', params: { publicado: datos.nombre } });
    } catch (err) {
      if (err.codigo === 'SIN_CONEXION') {
        // La señal se cayó durante el envío: el mismo id va a la cola (la API no duplica si sí llegó).
        try {
          await guardarEnCola();
          return;
        } catch {
          // no se pudo guardar en el teléfono: se informa abajo
        }
      }
      if (err.codigo === 'DATOS_INVALIDOS' && err.detalles && err.detalles.campos) setErrores(err.detalles.campos);
      if (err.codigo === 'FOTO_MUY_GRANDE') setErrores({ foto: 'La foto quedó muy pesada. Tome otra con menos detalle.' });
      setErrorGeneral(err.codigo === 'SIN_CONEXION'
        ? 'No se pudo enviar ni guardar en el teléfono. Sus datos y la foto siguen aquí: pulse Publicar de nuevo.'
        : mensajeDeError(err));
      setEnviando(false);
      scrollRef.current && scrollRef.current.scrollTo({ y: 0, animated: true });
    }
  }

  const fotoLista = !!fotos;
  const queLista = !!(form.nombre.trim() && form.categoria);
  const cuantoLista = !!(form.unidad && leerNumero(form.cantidad, { decimales: true }) > 0);
  const precioListo = Number.isInteger(precioNum) && precioNum > 0;

  return (
    <KeyboardAvoidingView style={marco.pantallaSuperficie} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scrollRef} contentContainerStyle={marco.contenido} keyboardShouldPersistTaps="handled">
        {!enLinea ? <Aviso tipo="sinSenal" mensaje="Sin señal. Puede publicar igual: queda guardado en el teléfono y se publica solo cuando vuelva la señal." /> : null}
        {errorGeneral ? <Aviso mensaje={errorGeneral} testID="error-publicar" /> : null}

        <SeccionPaso numero={1} titulo="Foto" completo={fotoLista}>
          {fotos ? (
            <View style={styles.fotoBloque}>
              <Image source={{ uri: fotos.foto.uri }} style={styles.vistaPrevia} accessibilityLabel="Foto del producto" />
              <View style={styles.filaFoto}>
                <View style={styles.mitad}><BotonGrande titulo="Otra foto" icono="foto" variante="secundario" compacto onPress={() => foto('camara')} /></View>
                <View style={styles.mitad}><BotonGrande titulo="Galería" icono="galeria" variante="secundario" compacto onPress={() => foto('galeria')} /></View>
              </View>
            </View>
          ) : (
            <View style={styles.filaFoto}>
              <Pressable accessibilityRole="button" accessibilityLabel="Tomar foto" onPress={() => foto('camara')} style={({ pressed }) => [styles.botonFoto, errores.foto && styles.botonFotoError, pressed && styles.presionado]}>
                <Icono nombre="foto" tamano={tamanoIcono.xl} color={colores.primario} />
                <Text style={styles.textoFoto}>Tomar foto</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Elegir de la galería" onPress={() => foto('galeria')} style={({ pressed }) => [styles.botonFoto, errores.foto && styles.botonFotoError, pressed && styles.presionado]}>
                <Icono nombre="galeria" tamano={tamanoIcono.xl} color={colores.primario} />
                <Text style={styles.textoFoto}>De la galería</Text>
              </Pressable>
            </View>
          )}
          {errores.foto ? <Text style={styles.error}>{errores.foto}</Text> : null}
        </SeccionPaso>

        <SeccionPaso numero={2} titulo="¿Qué va a vender?" completo={queLista}>
          <Opciones
            etiqueta="Los más publicados"
            opciones={PRODUCTOS_FRECUENTES.map((p) => ({ valor: p.nombre, texto: p.nombre }))}
            valor={PRODUCTOS_FRECUENTES.some((p) => p.nombre === form.nombre) ? form.nombre : null}
            onCambiar={elegirFrecuente}
          />
          <CampoTexto etiqueta="Nombre del producto" value={form.nombre} onChangeText={cambiar('nombre')} error={errores.nombre} placeholder="Ej.: Papa pastusa" autoCapitalize="sentences" />
          <Opciones etiqueta="Categoría" opciones={CATEGORIAS.map((c) => ({ valor: c.codigo, texto: c.nombre, icono: c.icono }))} valor={form.categoria} onCambiar={cambiar('categoria')} error={errores.categoria} />
        </SeccionPaso>

        <SeccionPaso numero={3} titulo="¿Cuánto tiene?" completo={cuantoLista}>
          <Opciones etiqueta="Lo vende por" opciones={UNIDADES.map((x) => ({ valor: x.codigo, texto: x.nombre }))} valor={form.unidad} onCambiar={cambiar('unidad')} error={errores.unidad} />
          <Cantidad etiqueta="Cantidad disponible" valor={form.cantidad} onCambiar={cambiar('cantidad')} error={errores.stock} minimo={0} sufijo={u ? u.plural : ''} />
        </SeccionPaso>

        <SeccionPaso numero={4} titulo="Precio" completo={precioListo}>
        <CampoTexto
          etiqueta={u ? `Precio por ${u.singular}` : 'Precio por unidad'}
          value={form.precio}
          onChangeText={(t) => cambiar('precio')(t.replace(/[^\d.]/g, ''))}
          error={errores.precio}
          keyboardType="number-pad"
          placeholder="Ej.: 85000"
          ayuda={Number.isInteger(precioNum) && precioNum > 0 ? `Se mostrará como ${formatoPesos(precioNum)}` : 'En pesos, sin centavos.'}
        />
        {/* Vista previa: así verá el comprador el precio en el catálogo. */}
        {precioListo ? (
          <View style={styles.previa} testID="vista-previa-precio">
            <Text style={styles.previaTexto}>Así se verá en el catálogo:</Text>
            <Precio valor={precioNum} unidad={u ? u.singular : 'unidad'} />
          </View>
        ) : null}
        <CampoTexto etiqueta="Descripción (opcional)" value={form.descripcion} onChangeText={cambiar('descripcion')} error={errores.descripcion} multiline placeholder="Ej.: Cosecha de esta semana, lavada" />
        </SeccionPaso>

        {cambiarMunicipio ? (
          <SelectorMunicipio valor={form.municipio} onCambiar={cambiar('municipio')} error={errores.municipio} />
        ) : (
          <View style={styles.municipio}>
            <Icono nombre="lugar" tamano={tamanoIcono.m} color={colores.textoSecundario} />
            <View style={styles.municipioTextos}>
              <Text style={styles.municipioTexto}>{form.municipio}</Text>
              <Text style={styles.deperfil}>Municipio de su perfil</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cambiar municipio" onPress={() => setCambiarMunicipio(true)} style={styles.enlace}>
              <Text style={styles.enlaceTexto}>Cambiar</Text>
            </Pressable>
          </View>
        )}

        <BotonGrande titulo={enviando ? 'Publicando…' : 'Publicar'} icono="publicar" onPress={publicar} deshabilitado={enviando} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fotoBloque: { gap: espacio.s },
  filaFoto: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.m },
  mitad: { flex: 1, minWidth: medida.columnaTexto },
  botonFoto: {
    flex: 1, minWidth: medida.columnaTexto, minHeight: medida.fotoSubirMin, borderRadius: radio.tarjeta, borderWidth: grosor.control,
    borderStyle: 'dashed', borderColor: colores.primario, backgroundColor: colores.primarioClaro, alignItems: 'center',
    justifyContent: 'center', padding: espacio.s, gap: espacio.xs,
  },
  botonFotoError: { borderColor: colores.error },
  presionado: { opacity: movimiento.opacidadPresionado },
  textoFoto: { ...tipo.cuerpoFuerte, color: colores.primarioOscuro },
  vistaPrevia: { width: '100%', aspectRatio: 4 / 3, borderRadius: radio.control, backgroundColor: colores.superficie },
  error: { ...tipo.pequenoFuerte, color: colores.errorTexto, marginTop: espacio.xs },
  previa: { gap: espacio.s, padding: espacio.m, borderRadius: radio.control, backgroundColor: colores.superficie, marginBottom: espacio.m },
  previaTexto: { ...tipo.pequeno },
  municipio: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.s, padding: espacio.m,
    backgroundColor: colores.fondo, borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor,
  },
  municipioTextos: { flex: 1, minWidth: medida.columnaTexto / 2 },
  municipioTexto: { ...tipo.cuerpoFuerte },
  deperfil: { ...tipo.pequeno },
  enlace: { minHeight: toque.minimo, justifyContent: 'center', paddingHorizontal: espacio.s },
  enlaceTexto: { ...tipo.cuerpoFuerte, color: colores.primario, textDecorationLine: 'underline' },
});
