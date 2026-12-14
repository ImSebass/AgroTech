import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BotonGrande } from './BotonGrande';
import { estilosCampo } from './CampoTexto';
import { ICONOS, Icono } from './Icono';
import { sinTildes } from '../datos/municipios';
import { colores, espacio, grosor, movimiento, tamanoIcono, tipo, toque } from '../tema/tema';

/**
 * Lista de opciones a pantalla completa para los filtros del catálogo (wireframe 3: municipio, categoría y orden).
 * opciones: [{ valor, texto, icono? }] con `icono` del sistema; la primera opción «Todos» tiene valor null.
 * La elegida se marca con fondo brote, texto fuerte y el icono de aprobado (no solo color).
 */
export function HojaSeleccion({ visible, titulo, opciones, valor, onElegir, onCerrar, buscador = false }) {
  const [filtro, setFiltro] = useState('');
  const lista = useMemo(() => {
    const f = sinTildes(filtro);
    return f ? opciones.filter((o) => o.valor === null || sinTildes(o.texto).includes(f)) : opciones;
  }, [filtro, opciones]);

  const elegir = (v) => {
    setFiltro('');
    onElegir(v);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCerrar}>
      <SafeAreaView style={styles.modal}>
        <Text style={styles.titulo} accessibilityRole="header">{titulo}</Text>
        {buscador ? (
          <View style={[estilosCampo.caja, styles.buscadorCaja]}>
            <Icono nombre="buscar" tamano={tamanoIcono.m} color={colores.textoSecundario} style={styles.lupa} />
            <TextInput
              accessibilityLabel={`Buscar en ${titulo}`}
              placeholder="Buscar…"
              placeholderTextColor={colores.textoSecundario}
              value={filtro}
              onChangeText={setFiltro}
              style={styles.buscador}
              autoCorrect={false}
            />
          </View>
        ) : null}
        <FlatList
          data={lista}
          keyExtractor={(o) => String(o.valor)}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const elegida = item.valor === valor;
            const color = elegida ? colores.primarioOscuro : colores.texto;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.texto}
                accessibilityState={{ selected: elegida }}
                onPress={() => elegir(item.valor)}
                style={({ pressed }) => [styles.opcion, elegida && styles.elegida, pressed && styles.presionada]}
              >
                {item.icono && ICONOS[item.icono] ? <Icono nombre={item.icono} tamano={tamanoIcono.m} color={color} /> : null}
                <Text style={[styles.opcionTexto, elegida && styles.opcionTextoElegida]}>{item.texto}</Text>
                {elegida ? <Icono nombre="aprobado" tamano={tamanoIcono.m} color={color} /> : null}
              </Pressable>
            );
          }}
        />
        <BotonGrande titulo="Cerrar" variante="secundario" onPress={onCerrar} />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1, backgroundColor: colores.fondo, padding: espacio.m },
  titulo: { ...tipo.titulo, marginBottom: espacio.m },
  buscadorCaja: { marginBottom: espacio.s, flexDirection: 'row', alignItems: 'center' },
  lupa: { marginLeft: espacio.m },
  buscador: { ...tipo.cuerpo, flex: 1, minWidth: 0, paddingHorizontal: espacio.s, minHeight: toque.boton },
  opcion: {
    minHeight: toque.boton, flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingHorizontal: espacio.m,
    borderBottomWidth: grosor.fino, borderBottomColor: colores.divisor,
  },
  elegida: { backgroundColor: colores.primarioClaro },
  presionada: { opacity: movimiento.opacidadPresionado },
  opcionTexto: { ...tipo.cuerpo, flex: 1 },
  opcionTextoElegida: { ...tipo.cuerpoFuerte, color: colores.primarioOscuro },
});
