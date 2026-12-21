import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BotonReportar } from '../../componentes/BotonReportar';
import { BotonGrande } from '../../componentes/BotonGrande';
import { Aviso } from '../../componentes/Aviso';
import { Cantidad } from '../../componentes/Cantidad';
import { EtiquetaEstado } from '../../componentes/EtiquetaEstado';
import { Icono } from '../../componentes/Icono';
import { OrigenPortada } from '../../componentes/OrigenPortada';
import { Precio } from '../../componentes/Precio';
import { FotoProducto } from '../../componentes/TarjetaProducto';
import { useCarrito } from '../../carrito/CarritoContext';
import { api } from '../../api/cliente';
import { guardarProductos, productoLocal } from '../../local/cache';
import { categoria as datosCategoria, unidad as datosUnidad } from '../../datos/catalogo';
import { formatoCantidad, leerNumero } from '../../utilidades/formato';
import { mensajeDeError } from '../../validacion/cuenta';
import { colores, elevacion, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../../tema/tema';

/**
 * CU-03 paso 3 · Detalle: foto, precio, cantidad, productor y su calificación. Agotado no se puede pedir (A3).
 * La ruta es src/app/consumidor/producto/[id].js, que reexporta esta pantalla (AT-07-001).
 * Orden de lectura: qué es, cuánto vale (la tablilla), cuánto hay y dónde, quién lo cultiva; la compra queda fija abajo.
 */
export default function DetalleProducto() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const carrito = useCarrito();
  const [producto, setProducto] = useState(null);
  const [error, setError] = useState(null);
  const [cantidad, setCantidad] = useState('1');
  const [agregado, setAgregado] = useState(null);
  const [errorCantidad, setErrorCantidad] = useState(null);

  useEffect(() => {
    // Sin señal se muestra la copia del teléfono (CU-17); con señal se actualiza esa copia.
    api.producto(id)
      .then((r) => { setProducto(r.producto); guardarProductos([r.producto]).catch(() => {}); })
      .catch(async (err) => {
        const local = err.codigo === 'SIN_CONEXION' ? await productoLocal(id).catch(() => null) : null;
        if (local) setProducto(local);
        else setError(mensajeDeError(err));
      });
  }, [id]);

  if (!producto) {
    return (
      <View style={styles.centro}>
        {error ? <Aviso mensaje={error} /> : <ActivityIndicator size="large" color={colores.primario} />}
      </View>
    );
  }

  const u = datosUnidad(producto.unidad);
  const c = datosCategoria(producto.categoria);
  const agotado = producto.estado !== 'ACTIVA' || producto.stock <= 0;
  const { calificacion } = producto.productor;
  const enCarrito = carrito.cantidadDe(producto.id);

  function agregar() {
    const n = leerNumero(cantidad, { decimales: true });
    if (!(n > 0) || Math.round(n * 100) !== n * 100) return setErrorCantidad('Escriba una cantidad mayor que 0.');
    if (n + enCarrito > producto.stock) {
      return setErrorCantidad(`Solo hay ${formatoCantidad(producto.stock - enCarrito)} ${u.plural} disponibles.`);
    }
    carrito.agregar(producto, n);
    return setAgregado(`Agregó ${formatoCantidad(n)} ${n === 1 ? u.singular : u.plural} de ${producto.nombre}.`);
  }

  return (
    <View style={styles.pantalla}>
      <ScrollView contentContainerStyle={styles.contenido}>
        <View style={styles.fotoMarco}>
          {/* Con nombre, la foto se anuncia como imagen y dice si no hay foto (AT-08-002). */}
          <FotoProducto uri={producto.fotoUrl} codigoCategoria={producto.categoria} style={styles.foto} nombre={producto.nombre} />
        </View>

        <View style={styles.bloque}>
          <OrigenPortada origen={producto.origenFoto} />
          {['IA', 'IA_SIMULADA'].includes(producto.origenFoto) ? (
            <Text style={tipo.pequeno}>Imagen representativa. Puede diferir del producto entregado.</Text>
          ) : null}
          <View style={styles.categoriaFila}>
            <Icono nombre={c.icono} tamano={tamanoIcono.s} color={colores.textoSecundario} />
            <Text style={styles.categoria}>{c.nombre}</Text>
          </View>
          <Text style={styles.nombre} accessibilityRole="header">{producto.nombre}</Text>
          <View style={styles.precio}>
            <Precio valor={producto.precio} unidad={u.singular} tamano="grande" />
          </View>

          {agotado ? <Aviso mensaje="Agotado: el productor no tiene cantidad disponible por ahora." testID="aviso-agotado" /> : null}

          <View style={styles.datos}>
            <Dato icono="producto" etiqueta="Disponible" valor={`${formatoCantidad(producto.stock)} ${producto.stock === 1 ? u.singular : u.plural}`} />
            <Dato icono="lugar" etiqueta="Municipio" valor={producto.municipio} />
          </View>
        </View>

        <View style={styles.productor}>
          <View style={styles.productorFila}>
            <View style={styles.productorIcono}>
              <Icono nombre="productor" tamano={tamanoIcono.l} color={colores.primarioOscuro} />
            </View>
            <View style={styles.productorTexto}>
              <Text style={styles.productorRotulo}>Lo cultiva</Text>
              <Text style={styles.productorNombre}>{producto.productor.nombre}</Text>
            </View>
          </View>
          {producto.productor.verificado ? <EtiquetaEstado tipo="exito" icono="verificado" texto="Productor verificado" /> : null}
          <View style={styles.calificacion} accessible accessibilityLabel={calificacion.total ? `Calificación ${String(calificacion.promedio).replace('.', ',')} de 5, ${calificacion.total} ${calificacion.total === 1 ? 'opinión' : 'opiniones'}` : 'Aún sin calificaciones'}>
            <Icono nombre="estrella" tamano={tamanoIcono.m} color={calificacion.total ? colores.sinSenalTexto : colores.textoSecundario} />
            <Text style={styles.calificacionTexto}>
              {calificacion.total ? `${String(calificacion.promedio).replace('.', ',')} de 5 (${calificacion.total})` : 'Aún sin calificaciones'}
            </Text>
          </View>
          {calificacion.total ? (
            <BotonGrande titulo={`Ver opiniones (${calificacion.total})`} variante="secundario" onPress={() => router.push(`/consumidor/productor/${producto.productor.id}`)} />
          ) : null}
        </View>

        {producto.descripcion ? (
          <View style={styles.bloque}>
            <Text style={styles.subtitulo} accessibilityRole="header">Sobre el producto</Text>
            <Text style={styles.descripcion}>{producto.descripcion}</Text>
          </View>
        ) : null}

        <View style={styles.bloque}>
          <BotonReportar tipo="PRODUCTO" id={producto.id} titulo={producto.nombre} etiqueta="Reportar esta publicación" />
        </View>
      </ScrollView>

      {!agotado ? (
        <View style={styles.barraCompra}>
          {agregado ? (
            <Aviso tipo="exito" mensaje={agregado} testID="aviso-agregado">
              <BotonGrande titulo="Ver carrito" icono="carrito" onPress={() => router.push('/consumidor/carrito')} />
            </Aviso>
          ) : null}
          <View style={styles.compraFila}>
            <Cantidad
              compacto
              etiquetaAccesible={`¿Cuántos ${u.plural}?`}
              valor={cantidad}
              onCambiar={(t) => { setCantidad(t); setErrorCantidad(null); }}
              error={errorCantidad}
              minimo={0}
            />
            <View style={styles.compraBoton}>
              <BotonGrande titulo="Agregar al carrito" icono="agregarCarrito" compacto onPress={agregar} />
            </View>
          </View>
          {errorCantidad ? <Text style={styles.error} accessibilityLiveRegion="polite">{errorCantidad}</Text> : null}
          {enCarrito > 0 ? (
            <Text style={styles.nota}>Ya tiene {formatoCantidad(enCarrito)} {u.plural} en el carrito.</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Dato({ icono, etiqueta, valor }) {
  return (
    <View style={styles.dato}>
      <Icono nombre={icono} tamano={tamanoIcono.m} color={colores.textoSecundario} />
      <Text style={styles.datoEtiqueta}>{etiqueta}</Text>
      <Text style={styles.datoValor}>{valor}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  centro: { flex: 1, justifyContent: 'center', padding: espacio.l, backgroundColor: colores.fondo },
  contenido: { paddingBottom: espacio.l },
  fotoMarco: { backgroundColor: colores.superficie },
  foto: { width: '100%', aspectRatio: 4 / 3, maxHeight: medida.fichaFotoMax },
  bloque: { paddingHorizontal: espacio.m, paddingTop: espacio.m },
  categoriaFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  categoria: { ...tipo.pequenoFuerte, color: colores.textoSecundario, flexShrink: 1 },
  nombre: { ...tipo.grande, marginTop: espacio.xs },
  precio: { marginTop: espacio.s, marginBottom: espacio.m },
  datos: { borderTopWidth: grosor.fino, borderBottomWidth: grosor.fino, borderColor: colores.divisor },
  // Con la letra grande el valor baja debajo de la etiqueta en vez de salirse por la derecha.
  dato: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.s, paddingVertical: espacio.s + espacio.xs },
  datoEtiqueta: { ...tipo.cuerpo, color: colores.textoSecundario, flexGrow: 1 },
  datoValor: { ...tipo.cuerpoFuerte, flexShrink: 1, textAlign: 'right', marginLeft: 'auto' },
  productor: {
    marginHorizontal: espacio.m, marginTop: espacio.m, padding: espacio.m, borderRadius: radio.tarjeta,
    backgroundColor: colores.superficie, gap: espacio.xs,
  },
  productorFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.s + espacio.xs },
  productorIcono: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla,
    backgroundColor: colores.primarioClaro, alignItems: 'center', justifyContent: 'center',
  },
  productorTexto: { flex: 1 },
  productorRotulo: { ...tipo.pequeno },
  productorNombre: { ...tipo.titulo },
  calificacion: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, marginTop: espacio.xs },
  calificacionTexto: { ...tipo.cuerpo },
  subtitulo: { ...tipo.titulo, marginBottom: espacio.xs },
  descripcion: { ...tipo.cuerpo },
  barraCompra: {
    backgroundColor: colores.fondo, paddingHorizontal: espacio.m, paddingTop: espacio.s + espacio.xs, paddingBottom: espacio.m,
    borderTopWidth: grosor.fino, borderTopColor: colores.divisor, ...elevacion.barra,
  },
  compraFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, flexWrap: 'wrap' },
  compraBoton: { flexGrow: 1, flexShrink: 1, flexBasis: medida.botonCompraMin, maxWidth: '100%' },
  error: { ...tipo.pequenoFuerte, color: colores.error, marginTop: espacio.xs },
  nota: { ...tipo.pequeno, textAlign: 'center', marginTop: espacio.xs },
});
