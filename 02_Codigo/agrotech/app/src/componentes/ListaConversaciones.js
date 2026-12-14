import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AvisoSinSenal } from './AvisoSinSenal';
import { Aviso } from './Aviso';
import { EstadoVacio } from './EstadoVacio';
import { ESTADOS_PEDIDO } from './EstadoPedido';
import { Icono } from './Icono';
import { fechaCorta } from './TarjetaPedido';
import { api } from '../api/cliente';
import { guardarMeta, leerMeta } from '../local/baseLocal';
import { useTiempoReal } from '../tiempoReal/TiempoRealContext';
import { useSesion } from '../sesion/SesionContext';
import { mensajeDeError } from '../validacion/cuenta';
import { iniciales } from '../utilidades/formato';
import { colores, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo } from '../tema/tema';

/**
 * Bandeja «Mensajes» (CU-05): un chat por pedido, con el último mensaje y los no leídos.
 * Cada fila: avatar con iniciales, nombre, fecha, último mensaje y el estado del pedido con su icono.
 * Se actualiza en tiempo real; sin señal muestra la última copia guardada.
 */
export function ListaConversaciones({ rol }) {
  const router = useRouter();
  const { suscribir, versionPedidos } = useTiempoReal();
  const { usuario } = useSesion();
  const [conversaciones, setConversaciones] = useState(null);
  const [desdeCache, setDesdeCache] = useState(false);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const r = await api.conversaciones();
      setConversaciones(r.conversaciones);
      setDesdeCache(false);
      setError(null);
      guardarMeta('conversaciones', JSON.stringify(r.conversaciones)).catch(() => {});
    } catch (err) {
      if (err.codigo === 'SIN_CONEXION') {
        const guardadas = await leerMeta('conversaciones').catch(() => null);
        setConversaciones(guardadas ? JSON.parse(guardadas) : []);
        setDesdeCache(true);
      } else {
        setError(mensajeDeError(err));
      }
    } finally {
      setCargando(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    cargar();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- versionPedidos solo dispara la recarga
  }, [cargar, versionPedidos]));

  // Un mensaje nuevo sube la conversación y suma un no leído sin volver a pedir la lista.
  useEffect(() => suscribir((e) => {
    if (e.tipo !== 'mensaje') return;
    const propio = e.mensaje.idEmisor === usuario.id;
    if (!conversaciones || !conversaciones.some((x) => x.idPedido === e.mensaje.idPedido)) {
      cargar(); // conversación nueva: se pide la lista
      return;
    }
    setConversaciones((lista) => {
      const c = lista.find((x) => x.idPedido === e.mensaje.idPedido);
      if (!c) return lista;
      const actualizada = { ...c, ultimoMensaje: { contenido: e.mensaje.contenido, fecha: e.mensaje.fecha, propio }, sinLeer: c.sinLeer + (propio ? 0 : 1) };
      return [actualizada, ...lista.filter((x) => x.idPedido !== c.idPedido)];
    });
  }), [suscribir, cargar, conversaciones, usuario.id]);

  const base = rol === 'PRODUCTOR' ? '/productor' : '/consumidor';
  return (
    <FlatList
      style={styles.pantalla}
      contentContainerStyle={styles.lista}
      data={conversaciones || []}
      keyExtractor={(c) => c.idPedido}
      refreshControl={<RefreshControl refreshing={cargando} onRefresh={cargar} colors={[colores.primario]} />}
      ListHeaderComponent={(
        <>
          {desdeCache ? <AvisoSinSenal /> : null}
          {error ? <Aviso tipo="sinSenal" mensaje={error} /> : null}
        </>
      )}
      renderItem={({ item: c }) => {
        const estado = ESTADOS_PEDIDO[c.estadoPedido];
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Chat con ${c.contraparte}${c.sinLeer ? `, ${c.sinLeer} sin leer` : ''}${c.ultimoMensaje ? `. Último: ${c.ultimoMensaje.contenido}` : ''}`}
            onPress={() => router.push(`${base}/chat/${c.idPedido}`)}
            style={({ pressed }) => [styles.fila, pressed && styles.presionada]}
          >
            <View style={styles.avatar}><Text style={styles.avatarTexto}>{iniciales(c.contraparte)}</Text></View>
            <View style={styles.cuerpo}>
              <View style={styles.encabezado}>
                <Text style={[styles.nombre, c.sinLeer ? styles.nombreNuevo : null]}>{c.contraparte}</Text>
                {c.ultimoMensaje ? <Text style={styles.fecha}>{fechaCorta(c.ultimoMensaje.fecha)}</Text> : null}
              </View>
              <Text style={[styles.ultimo, c.sinLeer ? styles.ultimoNuevo : null]}>
                {c.ultimoMensaje ? `${c.ultimoMensaje.propio ? 'Usted: ' : ''}${c.ultimoMensaje.contenido}` : 'Sin mensajes todavía'}
              </Text>
              <View style={styles.pedido}>
                <Icono nombre={estado.simbolo} tamano={tamanoIcono.s} color={colores.textoSecundario} />
                <Text style={styles.pedidoTexto}>Pedido {estado.texto.toLowerCase()}{c.abierto ? '' : ', solo lectura'}</Text>
              </View>
            </View>
            {c.sinLeer ? <View style={styles.insignia}><Text style={styles.insigniaTexto}>{c.sinLeer}</Text></View> : null}
          </Pressable>
        );
      }}
      ListEmptyComponent={conversaciones ? (
        <EstadoVacio testID="conversaciones-vacio" icono="mensajes" titulo="No tiene conversaciones." mensaje="El chat se abre desde cada pedido." />
      ) : null}
    />
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  lista: { padding: espacio.m, width: '100%', maxWidth: medida.contenidoMax, alignSelf: 'center' },
  fila: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.m,
    borderBottomWidth: grosor.fino, borderBottomColor: colores.divisor,
  },
  presionada: { opacity: movimiento.opacidadPresionado },
  avatar: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla, backgroundColor: colores.primarioClaro,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarTexto: { ...tipo.cuerpoFuerte, color: colores.primarioOscuro },
  cuerpo: { flex: 1, minWidth: 0, gap: espacio.xxs },
  encabezado: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: espacio.s },
  nombre: { ...tipo.cuerpo, flexShrink: 1 },
  nombreNuevo: { ...tipo.cuerpoFuerte },
  fecha: { ...tipo.pequeno },
  ultimo: { ...tipo.pequeno, color: colores.texto },
  ultimoNuevo: { ...tipo.pequenoFuerte },
  pedido: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  pedidoTexto: { ...tipo.pequeno, flexShrink: 1 },
  insignia: {
    minWidth: medida.contador, height: medida.contador, borderRadius: radio.pastilla, backgroundColor: colores.error,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.xs,
  },
  insigniaTexto: { ...tipo.pequenoFuerte, color: colores.textoSobrePrimario },
});
