import { comportamientoTeclado } from '../../tema/pantalla';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BotonGrande } from '../../componentes/BotonGrande';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Cantidad } from '../../componentes/Cantidad';
import { Opciones } from '../../componentes/Opciones';
import { Aviso } from '../../componentes/Aviso';
import { EstadoVacio } from '../../componentes/EstadoVacio';
import { Icono } from '../../componentes/Icono';
import { Precio } from '../../componentes/Precio';
import { FotoProducto } from '../../componentes/TarjetaProducto';
import { OrigenPortada } from '../../componentes/OrigenPortada';
import { api } from '../../api/cliente';
import { useCarrito } from '../../carrito/CarritoContext';
import { useConexion } from '../../hooks/useConexion';
import { unidad as datosUnidad } from '../../datos/catalogo';
import { formatoCantidad, formatoPesos, leerNumero } from '../../utilidades/formato';
import { mensajeDeError } from '../../validacion/cuenta';
import { colores, elevacion, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../../tema/tema';

const FRANJAS = [{ valor: 'MANANA', texto: 'Mañana', icono: 'manana' }, { valor: 'TARDE', texto: 'Tarde', icono: 'tarde' }];
const METODOS = [
  { valor: 'CONTRA_ENTREGA', texto: 'Contra entrega', icono: 'efectivo', detalle: 'Paga al productor cuando reciba el pedido.' },
  { valor: 'EN_LINEA', texto: 'En línea (tarjeta, PSE, Nequi)', icono: 'tarjeta', detalle: 'En la página segura de Wompi, después de confirmar. El productor acepta el pedido cuando el pago esté aprobado.' },
];

/**
 * CU-04 · Confirmar pedido (wireframe 4). Muestra un bloque por productor (se crea un pedido por cada uno),
 * pide punto y franja de entrega y método de pago (RF-21), y confirma con la clave de idempotencia del carrito.
 * El total y «Confirmar pedido» quedan fijos abajo: siempre se ve cuánto se paga antes de confirmar.
 */
export default function Carrito() {
  const router = useRouter();
  const carrito = useCarrito();
  const { enLinea } = useConexion();
  const scrollRef = useRef(null);
  const [punto, setPunto] = useState('');
  const [franja, setFranja] = useState(null);
  const [metodo, setMetodo] = useState('CONTRA_ENTREGA');
  const [errores, setErrores] = useState({});
  const [aviso, setAviso] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const subir = () => scrollRef.current && scrollRef.current.scrollTo({ y: 0, animated: true });

  async function confirmar() {
    const e = {};
    if (punto.trim().length < 3) e.puntoEntrega = 'Escriba dónde recibe el pedido.';
    if (!franja) e.franjaEntrega = 'Elija mañana o tarde.';
    setErrores(e);
    setAviso(null);
    if (Object.keys(e).length) return;
    setEnviando(true);
    try {
      const r = await api.confirmarPedido(carrito.claveIdempotencia(), {
        items: carrito.lineas.map((l) => ({ idProducto: l.producto.id, cantidad: l.cantidad })),
        puntoEntrega: punto.trim(),
        franjaEntrega: franja,
        metodoPago: metodo,
      });
      carrito.vaciar();
      if (r.pedidos.length === 1) router.replace({ pathname: `/consumidor/pedido/${r.pedidos[0].id}`, params: { nuevo: '1' } });
      else router.replace({ pathname: '/consumidor/pedidos', params: { nuevos: String(r.pedidos.length) } });
    } catch (err) {
      setEnviando(false);
      subir();
      if (err.codigo === 'STOCK_INSUFICIENTE' && err.detalles) {
        carrito.ajustarDisponibles(err.detalles.productos);
        const lista = err.detalles.productos.map((p) => `${p.nombre || 'Un producto'}: hay ${formatoCantidad(p.disponible)}`).join('; ');
        return setAviso({ tipo: 'error', mensaje: `${err.message} ${lista}. Ya ajustamos su carrito.` });
      }
      if (err.codigo === 'SIN_CONEXION') {
        return setAviso({ tipo: 'sinSenal', mensaje: 'No se pudo confirmar por falta de señal. Su carrito sigue aquí: confirme de nuevo cuando tenga conexión (no se duplicará).' });
      }
      return setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
    }
    return undefined;
  }

  if (!carrito.cantidadProductos) {
    return (
      <View style={styles.vacio}>
        <EstadoVacio icono="carrito" titulo="Su carrito está vacío." mensaje="Elija productos del catálogo y agréguelos aquí.">
          <BotonGrande titulo="Ver catálogo" icono="buscar" onPress={() => router.replace('/consumidor')} />
        </EstadoVacio>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.pantalla} behavior={comportamientoTeclado}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.contenido} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        {!enLinea ? <Aviso tipo="sinSenal" mensaje="Sin señal. Puede revisar el carrito; para confirmar necesita conexión." /> : null}
        {aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} testID="aviso-carrito" /> : null}
        {carrito.grupos.length > 1 ? (
          <Aviso tipo="info" mensaje={`Sus productos son de ${carrito.grupos.length} productores: se crea un pedido para cada uno.`} />
        ) : null}

        {carrito.grupos.map((g, i) => (
          <View key={g.productor.id} style={styles.tarjeta}>
            <View style={styles.grupoCabecera} accessible accessibilityRole="header" accessibilityLabel={`Pedido ${i + 1} de ${g.productor.nombre}`}>
              <Icono nombre="productor" tamano={tamanoIcono.m} color={colores.primarioOscuro} />
              <View style={styles.grupoTexto}>
                <Text style={styles.grupoRotulo}>Pedido {i + 1}</Text>
                <Text style={styles.grupoTitulo}>{g.productor.nombre}</Text>
              </View>
            </View>
            {g.lineas.map((l) => {
              const u = datosUnidad(l.producto.unidad);
              return (
                <View key={l.producto.id} style={styles.linea}>
                  <FotoProducto uri={l.producto.miniaturaUrl} codigoCategoria={l.producto.categoria} style={styles.foto} />
                  <View style={styles.lineaCuerpo}>
                    <View style={styles.lineaTitulo}>
                  <Text style={styles.nombre}>{l.producto.nombre}</Text>
                  <OrigenPortada origen={l.producto.origenFoto} />
                      <Text style={styles.lineaTotal}>{formatoPesos(l.cantidad * l.producto.precio)}</Text>
                    </View>
                    <Text style={styles.detalle}>{formatoPesos(l.producto.precio)} por {u.singular}</Text>
                    <Cantidad
                      etiqueta={`Cantidad (${u.plural})`}
                      etiquetaAccesible={`Cantidad de ${l.producto.nombre} en ${u.plural}`}
                      valor={formatoCantidad(l.cantidad)}
                      onCambiar={(t) => {
                        const n = leerNumero(t, { decimales: true });
                        if (Number.isFinite(n)) carrito.cambiarCantidad(l.producto.id, n); // 0 lo quita del carrito
                      }}
                      minimo={0}
                    />
                  </View>
                </View>
              );
            })}
            <View style={styles.subtotal}>
              <Text style={styles.subtotalEtiqueta}>Subtotal</Text>
              <Text style={styles.subtotalValor}>{formatoPesos(g.subtotal)}</Text>
            </View>
          </View>
        ))}

        <View style={styles.tarjeta}>
          <Text style={styles.seccion} accessibilityRole="header">Entrega</Text>
          <CampoTexto etiqueta="Punto de entrega" value={punto} onChangeText={setPunto} error={errores.puntoEntrega} placeholder="Ej.: Parque principal de Pamplonita" />
          <Opciones etiqueta="Franja" opciones={FRANJAS} valor={franja} onCambiar={setFranja} error={errores.franjaEntrega} />
        </View>

        <View style={styles.tarjeta}>
          <Text style={styles.seccion} accessibilityRole="header">Pago</Text>
          <Opciones opciones={METODOS} valor={metodo} onCambiar={setMetodo} apilado />
          <View style={styles.nota}>
            <Icono nombre="seguro" tamano={tamanoIcono.m} color={colores.primarioOscuro} />
            <Text style={styles.ayuda}>AgroTech no ve ni guarda los datos de su tarjeta.</Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.barra}>
        <View style={styles.barraTotal}>
          <Text style={styles.totalEtiqueta}>Total</Text>
          <Precio valor={carrito.total} tamano="grande" testID="total-carrito" />
        </View>
        <BotonGrande titulo={enviando ? 'Confirmando…' : 'Confirmar pedido'} icono="aprobado" onPress={confirmar} deshabilitado={enviando || !enLinea} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.superficie },
  contenido: { padding: espacio.m, paddingBottom: espacio.l, gap: espacio.m },
  vacio: { flex: 1, justifyContent: 'center', padding: espacio.m, backgroundColor: colores.fondo },
  tarjeta: { backgroundColor: colores.fondo, borderRadius: radio.tarjeta, padding: espacio.m },
  grupoCabecera: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingBottom: espacio.s + espacio.xs, marginBottom: espacio.s + espacio.xs,
    borderBottomWidth: grosor.fino, borderBottomColor: colores.divisor,
  },
  grupoTexto: { flex: 1 },
  grupoRotulo: { ...tipo.pequeno },
  grupoTitulo: { ...tipo.titulo },
  linea: { flexDirection: 'row', gap: espacio.m, marginBottom: espacio.s },
  foto: { width: medida.fotoMiniatura, height: medida.fotoMiniatura, borderRadius: radio.control },
  lineaCuerpo: { flex: 1, minWidth: 0 },
  lineaTitulo: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: espacio.s },
  nombre: { ...tipo.cuerpoFuerte, flexShrink: 1 },
  lineaTotal: { ...tipo.cuerpoFuerte },
  detalle: { ...tipo.pequeno, marginBottom: espacio.xs },
  subtotal: {
    flexDirection: 'row', justifyContent: 'space-between', paddingTop: espacio.s + espacio.xs,
    borderTopWidth: grosor.fino, borderTopColor: colores.divisor,
  },
  subtotalEtiqueta: { ...tipo.cuerpo, color: colores.textoSecundario },
  subtotalValor: { ...tipo.cuerpoFuerte },
  seccion: { ...tipo.titulo, marginBottom: espacio.s + espacio.xs },
  nota: { flexDirection: 'row', gap: espacio.s, alignItems: 'flex-start' },
  ayuda: { ...tipo.pequeno, flex: 1 },
  barra: {
    backgroundColor: colores.fondo, paddingHorizontal: espacio.m, paddingTop: espacio.s, paddingBottom: espacio.s,
    borderTopWidth: grosor.fino, borderTopColor: colores.divisor, ...elevacion.barra,
  },
  barraTotal: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espacio.xs, paddingTop: espacio.xs },
  totalEtiqueta: { ...tipo.cuerpoFuerte, color: colores.textoSecundario },
});
