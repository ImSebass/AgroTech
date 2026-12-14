import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Opciones } from '../../componentes/Opciones';
import { Aviso } from '../../componentes/Aviso';
import { EstadoVacio } from '../../componentes/EstadoVacio';
import { EtiquetaEstado } from '../../componentes/EtiquetaEstado';
import { Icono } from '../../componentes/Icono';
import { api } from '../../api/cliente';
import { mensajeDeError } from '../../validacion/cuenta';
import { iniciales } from '../../utilidades/formato';
import { partible } from '../../tema/pantalla';
import { colores, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo, toque } from '../../tema/tema';

const VISTAS = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'verificar', texto: 'Productores por verificar' },
  { valor: 'suspendidos', texto: 'Suspendidos' },
];
const FILTRO = {
  todos: {},
  verificar: { rol: 'PRODUCTOR', estado: 'ACTIVA', verificado: 'false' },
  suspendidos: { estado: 'SUSPENDIDA' },
};

/** CU-18: buscar usuarios por nombre, correo o celular; ver productores por verificar y cuentas suspendidas. */
export default function UsuariosAdmin() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [vista, setVista] = useState(params.vista || 'todos');
  const [q, setQ] = useState('');
  const [buscado, setBuscado] = useState('');
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(null);

  useFocusEffect(useCallback(() => {
    api.admin.usuarios({ ...FILTRO[vista], q: buscado || undefined })
      .then((r) => { setLista(r.usuarios); setError(null); })
      .catch((err) => setError(mensajeDeError(err)));
  }, [vista, buscado]));

  return (
    <FlatList
      style={styles.pantalla}
      contentContainerStyle={styles.lista}
      data={lista || []}
      keyExtractor={(u) => u.id}
      ListHeaderComponent={(
        <>
          {error ? <Aviso mensaje={error} /> : null}
          <View style={styles.buscador}>
            <Icono nombre="buscarUsuario" tamano={tamanoIcono.m} color={colores.textoSecundario} />
            <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => setBuscado(q.trim())} placeholder="Nombre, correo o celular"
              accessibilityLabel="Buscar usuarios" returnKeyType="search" style={styles.entrada} placeholderTextColor={colores.textoSecundario} />
            <Pressable accessibilityRole="button" accessibilityLabel="Buscar" onPress={() => setBuscado(q.trim())} style={styles.boton}>
              <Icono nombre="buscar" tamano={tamanoIcono.m} color={colores.textoSobrePrimario} />
            </Pressable>
          </View>
          <Opciones etiqueta="Mostrar" opciones={VISTAS} valor={vista} onCambiar={setVista} />
        </>
      )}
      renderItem={({ item }) => {
        const nombre = `${item.nombres} ${item.apellidos}`;
        const productor = item.rol === 'PRODUCTOR';
        const activa = item.estado === 'ACTIVA';
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${nombre}, ${productor ? 'productor' : 'consumidor'}, ${item.estado.toLowerCase()}${item.verificado ? ', verificado' : ''}`}
            onPress={() => router.push(`/administrador/usuario/${item.id}`)}
            style={({ pressed }) => [styles.tarjeta, pressed && styles.presionada]}
          >
            <View style={[styles.avatar, !activa && styles.avatarSuspendido]}>
              <Text style={[styles.iniciales, !activa && styles.inicialesSuspendido]}>{iniciales(nombre)}</Text>
            </View>
            <View style={styles.cuerpo}>
              <View style={styles.nombreFila}>
                <Text style={styles.nombre}>{nombre}</Text>
                {item.verificado ? <Icono nombre="verificado" tamano={tamanoIcono.s} color={colores.primario} etiqueta="verificado" /> : null}
              </View>
              <View style={styles.etiquetas}>
                <EtiquetaEstado tipo="neutro" icono={productor ? 'productor' : 'carrito'} texto={productor ? 'Productor' : 'Consumidor'} />
                {activa ? null : <EtiquetaEstado tipo="error" icono="suspender" texto="Suspendida" />}
              </View>
              <Text style={styles.detalle}>{item.municipio}, {item.correo}, {item.telefono}</Text>
              <Text style={styles.detalle}>Reportes recibidos: {item.historial.reportesRecibidos}</Text>
            </View>
            <Icono nombre="siguiente" tamano={tamanoIcono.m} color={colores.textoSecundario} />
          </Pressable>
        );
      }}
      ListEmptyComponent={lista ? <EstadoVacio icono="usuarios" titulo="No hay usuarios en esta vista." /> : null}
    />
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  lista: { padding: espacio.m, gap: espacio.s, maxWidth: medida.contenidoMax, width: '100%', alignSelf: 'center' },
  buscador: {
    flexDirection: 'row', alignItems: 'center', borderWidth: grosor.control, borderColor: colores.borde, borderRadius: radio.control,
    paddingLeft: espacio.m, marginBottom: espacio.s, overflow: 'hidden',
  },
  // minWidth 0: en la web el campo tiene un ancho propio y, sin esto, empuja el icono fuera de la pantalla.
  entrada: { flex: 1, minWidth: 0, minHeight: toque.minimo, ...tipo.cuerpo, paddingHorizontal: espacio.s },
  boton: {
    minWidth: toque.boton, minHeight: toque.minimo, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colores.primario,
  },
  // Con letra grande el cuerpo pasa debajo del avatar (flexWrap) en vez de quedar en una columna de pocos píxeles.
  tarjeta: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.m, borderWidth: grosor.fino, borderColor: colores.divisor,
    borderRadius: radio.tarjeta, padding: espacio.m, backgroundColor: colores.fondo,
  },
  presionada: { opacity: movimiento.opacidadPresionado, borderColor: colores.primario },
  avatar: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla, backgroundColor: colores.primario,
    alignItems: 'center', justifyContent: 'center',
  },
  // Cuenta suspendida: el avatar se apaga (par de contraste «Deshabilitado») y la etiqueta lo dice en palabras.
  avatarSuspendido: { backgroundColor: colores.deshabilitado },
  iniciales: { ...tipo.cuerpoFuerte, color: colores.textoSobrePrimario },
  inicialesSuspendido: { color: colores.deshabilitadoTexto },
  cuerpo: { flexGrow: 1, flexShrink: 1, flexBasis: medida.columnaTexto, minWidth: 0, gap: espacio.xxs },
  nombreFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, flexWrap: 'wrap' },
  nombre: { ...tipo.cuerpoFuerte },
  etiquetas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espacio.s },
  detalle: { ...tipo.pequeno, ...partible },
});
