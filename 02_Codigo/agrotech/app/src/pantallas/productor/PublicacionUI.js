import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IndicadorConexion } from '../../componentes/IndicadorConexion';
import { Icono } from '../../componentes/Icono';
import { OrigenPortada } from '../../componentes/OrigenPortada';
import { PanelFiltros, RadiosFiltro } from '../../componentes/FiltrosCompactos';
import { categoria, unidad } from '../../datos/catalogo';
import { anchoUtil } from '../../hooks/useEstrecho';
import { partible } from '../../tema/pantalla';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo, toque } from '../../tema/tema';
import { formatoCantidad, formatoPesos } from '../../utilidades/formato';

export const MAX_PUBLICACION = 520;

export function CabeceraPublicacion({ paso, onAtras }) {
  const estrecho = anchoUtil(useWindowDimensions()) < 310;
  return (
    <SafeAreaView edges={['top']} style={styles.cabecera}>
      <View style={[styles.marco, styles.cabeceraFila, estrecho && styles.cabeceraEstrecha]}>
        <View style={styles.cabeceraTitulo}>
          <Pressable onPress={onAtras} style={styles.icono} accessibilityRole="button" accessibilityLabel="Atrás">
            <Icono nombre="atras" tamano={tamanoIcono.l} />
          </Pressable>
          <Text style={styles.titulo} accessibilityRole="header">Publicar producto</Text>
        </View>
        <IndicadorConexion etiquetaSinConexion="Sin conexión" />
      </View>
      <View style={[styles.marco, styles.progreso]} accessible accessibilityRole="progressbar"
        accessibilityLabel="Progreso de publicación" accessibilityValue={{ min: 1, max: 3, now: paso, text: `Paso ${paso} de 3` }}
        aria-valuemin={1} aria-valuemax={3} aria-valuenow={paso} aria-valuetext={`Paso ${paso} de 3`}>
        {[1, 2, 3].map((i) => (
          <View key={i} style={styles.segmento} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.barra, i <= paso && styles.barraActiva]} />
            <Text style={[tipo.pequenoFuerte, i === paso ? styles.pasoActual : styles.pasoOtro]}>{i}/3</Text>
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}

export function Accion({ titulo, etiqueta, icono, onPress, disabled = false, soloIcono = false }) {
  return (
    <Pressable style={soloIcono ? styles.icono : styles.accion} onPress={onPress} disabled={disabled}
      accessibilityRole="button" accessibilityLabel={etiqueta || titulo} accessibilityState={{ disabled }}>
      {icono ? <Icono nombre={icono} tamano={tamanoIcono.m} color={disabled ? colores.textoSecundario : colores.primarioOscuro} /> : null}
      {!soloIcono ? <Text style={[styles.enlace, disabled && styles.mono]}>{titulo}</Text> : null}
    </Pressable>
  );
}

export function InterruptorPublicacion({ titulo, icono, activo, onCambiar, disabled = false }) {
  return (
    <Pressable onPress={() => onCambiar(!activo)} disabled={disabled}
      accessibilityRole="switch" accessibilityLabel={titulo} accessibilityState={{ checked: activo, disabled }} aria-checked={activo}
      style={[styles.interruptor, icono && styles.interruptorDestacado]}>
      {icono ? <Icono nombre={icono} color={colores.primarioOscuro} /> : null}
      <Text style={styles.interruptorTexto}>{titulo}</Text>
      <View style={[styles.pista, activo && styles.pistaActiva]}>
        <View style={styles.cursor} />
      </View>
    </Pressable>
  );
}

export function PortadaPublicacion({ uri, origen, previa = false }) {
  return (
    <View style={[styles.portada, previa && styles.portadaPrevia]}>
      {uri ? <Image source={{ uri }} style={styles.imagen} resizeMode="cover"
        accessibilityLabel={origen ? 'Imagen representativa del producto' : 'Foto del producto'} /> : (
        <View style={styles.vacia}>
          <Icono nombre="galeria" tamano={tamanoIcono.xl} color={colores.primario} />
          <Text style={tipo.pequenoFuerte}>Sin imagen de portada</Text>
        </View>
      )}
      {origen ? <OrigenPortada origen={origen} style={styles.origen} /> : null}
    </View>
  );
}

export function SelectorVenta({ titulo, opciones, valor, error, fuente, abierto, onAbrir, onCerrar, onElegir, onDescartar }) {
  const nombre = opciones.find((o) => o.valor === valor)?.texto;
  return (
    <View>
      <Text style={styles.etiqueta}>{titulo}</Text>
      <Pressable onPress={onAbrir} accessibilityRole="button" accessibilityLabel={titulo}
        accessibilityHint={error} accessibilityValue={{ text: nombre || 'Sin seleccionar' }}
        accessibilityState={{ expanded: abierto }} aria-expanded={abierto} style={[styles.selector, error && styles.errorBorde]}>
        <Text style={[styles.valor, !nombre && styles.mono]}>{nombre || 'Seleccione una opción'}</Text>
        <Icono nombre="desplegar" color={colores.primarioOscuro} />
      </Pressable>
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
      {fuente ? (
        <View style={styles.sugerencia}>
          <Icono nombre="auto-fix" color={colores.primarioOscuro} tamano={tamanoIcono.s} />
          <Text style={styles.sugerenciaTexto}>{fuente}</Text>
          <Accion titulo={`Descartar ${titulo.toLocaleLowerCase('es-CO')} sugerida`} icono="cerrar" soloIcono onPress={onDescartar} />
        </View>
      ) : null}
      {abierto ? (
        <PanelFiltros titulo={titulo} onCerrar={onCerrar} testID={`panel-${titulo === 'Categoría' ? 'categoria' : 'unidad'}`}>
          <RadiosFiltro etiqueta={`Opciones de ${titulo.toLocaleLowerCase('es-CO')}`} opciones={opciones} valor={valor} onCambiar={onElegir} />
        </PanelFiltros>
      ) : null}
    </View>
  );
}

export function ResumenProducto({ nombre, uri, onEditar }) {
  return (
    <View style={styles.resumen}>
      <Image source={{ uri }} style={styles.miniatura} resizeMode="cover" accessible={false} />
      <Text style={styles.resumenNombre}>{nombre}</Text>
      <Accion titulo="Editar producto" icono="editar" soloIcono onPress={onEditar} />
    </View>
  );
}

export function VistaVenta({ datos, uri, origen }) {
  return (
    <View style={styles.ficha} testID="vista-previa-publicacion">
      <PortadaPublicacion uri={uri} origen={origen} previa />
      <View style={styles.fichaDatos}>
        <Text style={styles.pasoActual}>{categoria(datos.categoria).nombre}</Text>
        <Text accessibilityRole="header" style={styles.nombre}>{datos.nombre}</Text>
        <Text testID="vista-previa-precio" style={styles.precio}>{formatoPesos(datos.precio)} / {unidad(datos.unidad).nombre}</Text>
        <View style={styles.metadatos}>
          <View style={styles.metaItem}><Icono nombre="lugar" color={colores.primarioOscuro} /><Text style={styles.metaTexto}>{datos.municipio}</Text></View>
          <View style={styles.metaItem}><Icono nombre="producto" color={colores.primarioOscuro} /><Text style={styles.metaTexto}>
            {formatoCantidad(datos.stock)} {unidad(datos.unidad).nombre} disponibles
          </Text></View>
        </View>
        {datos.descripcion ? <Text style={styles.descripcion}>{datos.descripcion}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cabecera: { backgroundColor: colores.fondo },
  marco: { width: '100%', maxWidth: MAX_PUBLICACION, alignSelf: 'center', paddingHorizontal: espacio.m },
  cabeceraFila: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.xs, alignItems: 'center', minHeight: toque.boton, justifyContent: 'space-between' },
  cabeceraEstrecha: { justifyContent: 'flex-start' },
  cabeceraTitulo: { flexDirection: 'row', alignItems: 'center', flexGrow: 1, flexShrink: 1,
    minWidth: medida.columnaTexto, marginLeft: -espacio.s },
  titulo: { ...tipo.titulo, flexShrink: 1 },
  icono: { width: toque.minimo, minHeight: toque.minimo, alignItems: 'center', justifyContent: 'center' },
  progreso: { flexDirection: 'row', paddingTop: espacio.xs, paddingBottom: espacio.s, gap: espacio.s },
  segmento: { flex: 1, alignItems: 'center', gap: espacio.xs },
  barra: { height: espacio.s, alignSelf: 'stretch', borderRadius: radio.pastilla, backgroundColor: colores.primarioClaro },
  barraActiva: { backgroundColor: colores.primario },
  pasoActual: { ...tipo.pequenoFuerte, color: colores.primarioOscuro },
  pasoOtro: { color: colores.textoSecundario },
  accion: { flexDirection: 'row', alignItems: 'center', minHeight: toque.minimo, gap: espacio.s, flexShrink: 1 },
  enlace: { ...tipo.pequenoFuerte, color: colores.primarioOscuro, textDecorationLine: 'underline', flexShrink: 1, ...partible },
  interruptor: { flexDirection: 'row', alignItems: 'center', minHeight: toque.minimo, gap: espacio.s, borderRadius: radio.control },
  interruptorDestacado: { backgroundColor: colores.primarioClaro, paddingHorizontal: espacio.s },
  interruptorTexto: { ...tipo.pequenoFuerte, flexShrink: 1, marginRight: 'auto', ...partible },
  pista: { width: toque.minimo, borderRadius: radio.pastilla, backgroundColor: colores.borde,
    flexDirection: 'row', padding: espacio.xs },
  pistaActiva: { backgroundColor: colores.primario, justifyContent: 'flex-end' },
  cursor: { width: tamanoIcono.s, height: tamanoIcono.s, borderRadius: radio.pastilla, backgroundColor: colores.fondo },
  mono: { color: colores.textoSecundario },
  portada: { position: 'relative', overflow: 'hidden', borderRadius: radio.control, backgroundColor: colores.primarioClaro, aspectRatio: 16 / 9,
    alignItems: 'flex-start', justifyContent: 'flex-end' },
  portadaPrevia: { borderRadius: 0, aspectRatio: 3 / 2 },
  imagen: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  vacia: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: espacio.s, paddingHorizontal: espacio.m },
  origen: { backgroundColor: colores.fondo, borderRadius: radio.control, paddingVertical: espacio.xs, paddingHorizontal: espacio.s,
    margin: espacio.s, overflow: 'hidden' },
  etiqueta: { ...tipo.cuerpoFuerte, marginBottom: espacio.xs },
  selector: { minHeight: toque.boton, justifyContent: 'space-between', alignItems: 'center', flexDirection: 'row', gap: espacio.s,
    paddingHorizontal: espacio.m, borderRadius: radio.control, borderWidth: grosor.control, borderColor: colores.borde, backgroundColor: colores.fondo },
  valor: { ...tipo.cuerpo, flexShrink: 1, paddingVertical: espacio.xs, ...partible },
  errorBorde: { borderColor: colores.error },
  error: { ...tipo.pequenoFuerte, color: colores.errorTexto, marginTop: espacio.xs },
  sugerencia: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, backgroundColor: colores.primarioClaro,
    paddingLeft: espacio.s, marginTop: espacio.xs, borderRadius: radio.control },
  sugerenciaTexto: { ...tipo.pequeno, color: colores.primarioOscuro, flex: 1 },
  resumen: { flexDirection: 'row', alignItems: 'center', backgroundColor: colores.primarioClaro,
    padding: espacio.s, gap: espacio.s, borderRadius: radio.control },
  miniatura: { width: medida.fotoMiniatura, aspectRatio: 4 / 3, borderRadius: radio.tablilla, backgroundColor: colores.superficie },
  resumenNombre: { ...tipo.titulo, flex: 1, ...partible },
  ficha: { borderWidth: grosor.fino, borderColor: colores.divisor, backgroundColor: colores.fondo,
    borderRadius: radio.tarjeta, overflow: 'hidden' },
  fichaDatos: { padding: espacio.m, gap: espacio.xs },
  nombre: { ...tipo.grande, ...partible },
  precio: { ...tipo.precio, color: colores.primarioOscuro, ...partible },
  metadatos: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, paddingVertical: espacio.s },
  metaItem: { flexDirection: 'row', gap: espacio.xs, alignItems: 'center', maxWidth: '100%' },
  metaTexto: { ...tipo.pequenoFuerte, flexShrink: 1, ...partible },
  descripcion: { ...tipo.cuerpo, ...partible },
});
