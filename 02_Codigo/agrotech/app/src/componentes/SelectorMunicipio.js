import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MUNICIPIOS, sinTildes } from '../datos/municipios';
import { estilosCampo } from './CampoTexto';
import { BotonGrande } from './BotonGrande';
import { Icono } from './Icono';
import { colores, espacio, grosor, movimiento, tamanoIcono, tipo, toque } from '../tema/tema';

/**
 * Selector de municipio (wireframes UCD: "selectores en lugar de texto libre").
 * Abre una lista de los 40 municipios con buscador que ignora tildes.
 */
export function SelectorMunicipio({ valor, onCambiar, error }) {
  const [abierto, setAbierto] = useState(false);
  const [filtro, setFiltro] = useState('');

  const lista = useMemo(() => {
    const f = sinTildes(filtro);
    return f ? MUNICIPIOS.filter((m) => sinTildes(m).includes(f)) : MUNICIPIOS;
  }, [filtro]);

  const elegir = (m) => {
    onCambiar(m);
    setAbierto(false);
    setFiltro('');
  };

  return (
    <View style={styles.contenedor}>
      <Text style={styles.etiqueta}>Municipio</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={valor ? `Municipio: ${valor}. Cambiar` : 'Elegir municipio'}
        onPress={() => setAbierto(true)}
        style={[estilosCampo.caja, error && estilosCampo.cajaError, styles.campo]}
      >
        <Icono nombre="lugar" tamano={tamanoIcono.m} color={colores.textoSecundario} />
        <Text style={[styles.valor, !valor && styles.vacio]}>{valor || 'Elegir municipio'}</Text>
        <Icono nombre="desplegar" tamano={tamanoIcono.m} color={colores.primario} />
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal visible={abierto} animationType="slide" onRequestClose={() => setAbierto(false)}>
        <SafeAreaView style={styles.modal}>
          <Text style={styles.tituloModal} accessibilityRole="header">¿En qué municipio está?</Text>
          <View style={[estilosCampo.caja, styles.buscadorCaja]}>
            <Icono nombre="buscar" tamano={tamanoIcono.m} color={colores.textoSecundario} />
            <TextInput
              accessibilityLabel="Buscar municipio"
              placeholder="Buscar…"
              placeholderTextColor={colores.textoSecundario}
              value={filtro}
              onChangeText={setFiltro}
              style={styles.buscador}
              autoCorrect={false}
            />
          </View>
          <FlatList
            data={lista}
            keyExtractor={(m) => m}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item}
                accessibilityState={{ selected: item === valor }}
                onPress={() => elegir(item)}
                style={({ pressed }) => [styles.opcion, item === valor && styles.opcionElegida, pressed && styles.presionada]}
              >
                <Text style={[styles.opcionTexto, item === valor && styles.opcionTextoElegida]}>{item}</Text>
                {item === valor ? <Icono nombre="aprobado" tamano={tamanoIcono.m} color={colores.primarioOscuro} /> : null}
              </Pressable>
            )}
            ListEmptyComponent={<Text style={styles.vacioLista}>No hay municipios con ese nombre.</Text>}
          />
          <BotonGrande titulo="Cancelar" variante="secundario" onPress={() => setAbierto(false)} />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { marginBottom: espacio.m },
  etiqueta: { ...tipo.cuerpoFuerte, marginBottom: espacio.xs },
  campo: { paddingHorizontal: espacio.m, gap: espacio.s, flexDirection: 'row', alignItems: 'center' },
  valor: { ...tipo.cuerpo, flex: 1 },
  vacio: { color: colores.textoSecundario },
  error: { ...tipo.pequenoFuerte, color: colores.errorTexto, marginTop: espacio.xs },
  modal: { flex: 1, backgroundColor: colores.fondo, padding: espacio.m },
  tituloModal: { ...tipo.titulo, marginBottom: espacio.m },
  buscadorCaja: { flexDirection: 'row', alignItems: 'center', paddingLeft: espacio.m, marginBottom: espacio.s },
  buscador: { ...tipo.cuerpo, flex: 1, minWidth: 0, paddingHorizontal: espacio.s, minHeight: toque.boton },
  opcion: {
    minHeight: toque.boton, flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingHorizontal: espacio.m,
    borderBottomWidth: grosor.fino, borderBottomColor: colores.divisor,
  },
  opcionElegida: { backgroundColor: colores.primarioClaro },
  presionada: { opacity: movimiento.opacidadPresionado },
  opcionTexto: { ...tipo.cuerpo, flex: 1 },
  opcionTextoElegida: { ...tipo.cuerpoFuerte, color: colores.primarioOscuro },
  vacioLista: { ...tipo.cuerpo, color: colores.textoSecundario, padding: espacio.m },
});
