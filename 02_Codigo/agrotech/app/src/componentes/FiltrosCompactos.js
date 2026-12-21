import { useMemo, useState } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BotonGrande } from './BotonGrande';
import { Icono } from './Icono';
import { ZonaTeclado } from './ZonaTeclado';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo, toque } from '../tema/tema';

export function BotonFiltro({ texto, icono, final, activo, etiqueta, onPress, testID }) {
  const color = activo ? colores.primarioOscuro : colores.texto;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiqueta || texto} onPress={onPress}
      testID={testID} style={[styles.control, activo && styles.activo]}>
      {icono ? <Icono nombre={icono} color={color} tamano={tamanoIcono.m} /> : null}
      <Text style={[styles.controlTexto, { color }]}>{texto}</Text>
      {final}
    </Pressable>
  );
}

export function BarraFiltros({ principal, criterios, onAbrir }) {
  const cantidad = criterios.length;
  return (
    <View style={styles.barra}>
      <View style={styles.fila}>
        {principal}
        <BotonFiltro texto="Filtros" icono="filtros" onPress={onAbrir}
          etiqueta={cantidad ? `Filtros, ${cantidad} ${cantidad === 1 ? 'criterio activo' : 'criterios activos'}` : 'Filtros'}
          final={cantidad ? <Text style={styles.insignia} testID="cantidad-filtros">{cantidad}</Text> : null} />
      </View>
      {cantidad ? (
        <View style={styles.fila}>
          {criterios.slice(0, 2).map(({ id, texto, quitar }) => (
            <BotonFiltro key={id} activo texto={texto} etiqueta={`Quitar ${texto}`} onPress={quitar}
              final={<Icono nombre="cerrar" color={colores.primarioOscuro} tamano={tamanoIcono.s} />} />
          ))}
          {cantidad > 2 ? <BotonFiltro texto={`+${cantidad - 2}`} etiqueta="Ver más filtros aplicados" onPress={onAbrir} /> : null}
        </View>
      ) : null}
    </View>
  );
}

export function SelectorFiltro({ etiqueta, opciones, valor, onCambiar }) {
  const [abierto, setAbierto] = useState(false);
  const seleccion = opciones.find((o) => o.valor === valor);
  return (
    <>
      <BotonFiltro activo texto={seleccion?.texto || etiqueta} etiqueta={`${etiqueta}: ${seleccion?.texto || ''}`.trim()}
        onPress={() => setAbierto(true)} final={<Icono nombre="desplegar" color={colores.primarioOscuro} tamano={tamanoIcono.s} />} />
      {abierto ? (
        <PanelFiltros titulo={etiqueta} onCerrar={() => setAbierto(false)}>
          <RadiosFiltro opciones={opciones} valor={valor} onCambiar={(v) => { onCambiar(v); setAbierto(false); }} />
        </PanelFiltros>
      ) : null}
    </>
  );
}

export function RadiosFiltro({ etiqueta, opciones, valor, onCambiar }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={etiqueta}>
      {etiqueta ? <Text style={styles.subtitulo} accessibilityRole="header">{etiqueta}</Text> : null}
      {opciones.map((o) => {
        const checked = o.valor === valor;
        return (
          <Pressable key={String(o.valor)} accessibilityRole="radio" accessibilityState={{ checked }} aria-checked={checked}
            onPress={() => onCambiar(o.valor)} style={styles.radio}>
            <Icono nombre={checked ? 'radioMarcado' : 'radioVacio'} tamano={tamanoIcono.m}
              color={checked ? colores.primario : colores.textoSecundario} />
            <Text style={styles.controlTexto}>{o.texto}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PanelFiltros({ titulo = 'Filtros', onCerrar, onLimpiar, onAplicar, children, testID }) {
  const gesto = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) => dy > 10 && dy > Math.abs(dx),
    onPanResponderRelease: (_, { dy, vy }) => { if (dy > 45 || vy > 0.7) onCerrar(); },
  }), [onCerrar]);

  return (
    <Modal transparent animationType="slide" onRequestClose={onCerrar}>
      <ZonaTeclado>
        <View style={styles.fondo}>
          <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={onCerrar} />
          <SafeAreaView style={styles.panel} edges={['bottom', 'left', 'right']} accessibilityViewIsModal testID={testID}>
            <View {...gesto.panHandlers} style={styles.agarradera}><View style={styles.linea} /></View>
            <View style={styles.cabecera}>
              <Text accessibilityRole="header" style={styles.titulo}>{titulo}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Cerrar ${titulo.toLowerCase()}`} onPress={onCerrar} style={styles.cerrar}>
                <Icono nombre="cerrar" tamano={tamanoIcono.l} color={colores.texto} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
              {children}
              {onAplicar ? (
                <View style={styles.acciones}>
                  <BotonGrande titulo="Limpiar" variante="secundario" onPress={onLimpiar} />
                  <BotonGrande titulo="Aplicar filtros" onPress={onAplicar} />
                </View>
              ) : null}
            </ScrollView>
          </SafeAreaView>
        </View>
      </ZonaTeclado>
    </Modal>
  );
}

const styles = StyleSheet.create({
  barra: { gap: espacio.s, marginVertical: espacio.s },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  control: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.xs, maxWidth: '100%', minHeight: toque.minimo,
    paddingHorizontal: espacio.m, paddingVertical: espacio.xs, borderWidth: grosor.control,
    borderColor: colores.borde, borderRadius: radio.control, backgroundColor: colores.fondo,
  },
  activo: { borderColor: colores.primario, backgroundColor: colores.primarioClaro, borderRadius: radio.pastilla },
  controlTexto: { ...tipo.cuerpoFuerte, flexShrink: 1 },
  insignia: { ...tipo.pequenoFuerte, color: colores.textoSobrePrimario, backgroundColor: colores.primario, borderRadius: radio.pastilla, paddingHorizontal: espacio.xs },
  fondo: { flex: 1, justifyContent: 'flex-end', backgroundColor: colores.fondoModal },
  panel: { width: '100%', maxWidth: medida.contenidoMax, maxHeight: '90%', alignSelf: 'center', backgroundColor: colores.fondo, borderTopLeftRadius: radio.tarjeta, borderTopRightRadius: radio.tarjeta },
  agarradera: { alignItems: 'center', justifyContent: 'center', height: espacio.l },
  linea: { width: toque.minimo, height: grosor.control * 2, borderRadius: radio.pastilla, backgroundColor: colores.borde },
  cabecera: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: espacio.m },
  titulo: { ...tipo.titulo, flex: 1 },
  cerrar: { height: toque.minimo, width: toque.minimo, justifyContent: 'center', alignItems: 'center' },
  contenido: { padding: espacio.m, gap: espacio.m },
  subtitulo: { ...tipo.cuerpoFuerte, marginBottom: espacio.xs },
  acciones: { gap: espacio.s, marginTop: espacio.s },
  radio: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: toque.minimo, paddingVertical: espacio.s, borderBottomWidth: grosor.fino, borderBottomColor: colores.divisor },
});
