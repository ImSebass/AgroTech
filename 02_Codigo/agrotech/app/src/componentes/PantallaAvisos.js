import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Aviso } from './Aviso';
import { BotonGrande } from './BotonGrande';
import { CargarMas } from './CargarMas';
import { usePaginado } from '../hooks/usePaginado';
import { api } from '../api/cliente';
import { useBase } from '../hooks/useBase';
import { useTiempoReal } from '../tiempoReal/TiempoRealContext';
import { fechaCorta } from './TarjetaPedido';
import { mensajeDeError } from '../validacion/cuenta';
import { textoDeAviso } from '../utilidades/formato';
import { EstadoVacio } from './EstadoVacio';
import { Icono } from './Icono';
import { colores, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo } from '../tema/tema';

// El id de pedido de un aviso solo puede formar la ruta del pedido (mismo criterio que los avisos push, O-1).
const ID_SEGURO = /^[A-Za-z0-9-]{1,64}$/;

/**
 * CU-16 A1/A3 · Bandeja interna de avisos (RF-16): lo que llegó por push o mientras no había permiso.
 * Tocar un aviso de pedido abre el pedido o el chat (paso 3). Al entrar se marcan todos como leídos.
 */
export function PantallaAvisos() {
  const router = useRouter();
  const base = useBase();
  const { versionNotificaciones } = useTiempoReal();
  const [error, setError] = useState(null);
  // R-29: la API entrega de a 30 avisos.
  const pedir = useCallback(async (pagina) => {
    const r = await api.notificaciones(pagina);
    if (pagina === 1 && r.sinLeer) api.marcarNotificacionesLeidas().catch(() => {});
    return { items: r.notificaciones, hayMas: r.hayMas };
  }, []);
  const { items: lista, hayMas, cargando, cargandoMas, recargar, cargarMas } = usePaginado(pedir);

  const cargar = useCallback(async () => {
    try {
      await recargar();
      setError(null);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  }, [recargar]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- versionNotificaciones solo dispara la recarga
  useFocusEffect(useCallback(() => { cargar(); }, [cargar, versionNotificaciones]));

  const abrir = (n) => {
    const id = n.datos && n.datos.idPedido;
    if (typeof id === 'string' && ID_SEGURO.test(id)) router.push(`${base}/${n.datos.abrir === 'CHAT' ? 'chat' : 'pedido'}/${id}`);
    else if (n.datos && n.datos.idReporte) router.push(`${base}/reportes`);
  };

  return (
    <FlatList
      style={styles.pantalla}
      contentContainerStyle={styles.lista}
      data={lista || []}
      keyExtractor={(n) => n.id}
      refreshControl={<RefreshControl refreshing={cargando} onRefresh={cargar} colors={[colores.primario]} />}
      ListHeaderComponent={error ? <Aviso tipo="sinSenal" mensaje={error} /> : null}
      renderItem={({ item }) => {
        const abre = item.datos && (item.datos.idPedido || item.datos.idReporte);
        const titulo = textoDeAviso(item.titulo);
        const cuerpo = textoDeAviso(item.cuerpo);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.leida ? '' : 'Nuevo. '}${titulo}. ${cuerpo}`}
            onPress={() => abrir(item)}
            style={({ pressed }) => [styles.tarjeta, !item.leida && styles.noLeida, pressed && styles.presionada]}
          >
            <View style={[styles.icono, !item.leida && styles.iconoNuevo]}>
              <Icono nombre={iconoDe(item)} tamano={tamanoIcono.m} color={item.leida ? colores.textoSecundario : colores.textoSobrePrimario} />
            </View>
            <View style={styles.cuerpoBloque}>
              <View style={styles.fila}>
                <Text style={[styles.titulo, !item.leida && styles.tituloNuevo]}>{titulo}</Text>
                <Text style={styles.fecha}>{fechaCorta(item.fecha)}</Text>
              </View>
              <Text style={styles.cuerpo}>{cuerpo}</Text>
            </View>
            {abre ? <Icono nombre="siguiente" tamano={tamanoIcono.m} color={colores.textoSecundario} /> : null}
          </Pressable>
        );
      }}
      ListFooterComponent={<CargarMas hayMas={hayMas} cargando={cargandoMas} onPress={() => cargarMas().catch((err) => setError(mensajeDeError(err)))} />}
      ListEmptyComponent={lista ? (
        <EstadoVacio testID="avisos-vacio" icono="avisos" titulo="No tiene avisos todavía." mensaje="Aquí verá los cambios de sus pedidos, los mensajes nuevos y las respuestas a sus reportes.">
          <BotonGrande titulo="Volver" icono="atras" variante="secundario" onPress={() => router.back()} />
        </EstadoVacio>
      ) : null}
    />
  );
}

/** Icono según lo que abre el aviso: chat, pedido, reporte o un aviso general. */
function iconoDe(n) {
  const d = n.datos || {};
  if (d.abrir === 'CHAT') return 'mensajes';
  if (d.idPedido) return 'pedidos';
  if (d.idReporte) return 'reportar';
  return 'avisos';
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  lista: { padding: espacio.m, gap: espacio.s, width: '100%', maxWidth: medida.contenidoMax, alignSelf: 'center' },
  tarjeta: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.m, borderWidth: grosor.fino, borderColor: colores.divisor,
    borderRadius: radio.tarjeta, padding: espacio.m, backgroundColor: colores.fondo,
  },
  // No leído: fondo brote, borde verde y título fuerte, además de «Nuevo» para el lector de pantalla.
  noLeida: { borderWidth: grosor.control, borderColor: colores.primario, backgroundColor: colores.primarioClaro },
  presionada: { opacity: movimiento.opacidadPresionado },
  icono: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla, backgroundColor: colores.superficie,
    alignItems: 'center', justifyContent: 'center',
  },
  iconoNuevo: { backgroundColor: colores.primario },
  cuerpoBloque: { flex: 1, gap: espacio.xxs },
  fila: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: espacio.s },
  titulo: { ...tipo.cuerpo, flexShrink: 1 },
  tituloNuevo: { ...tipo.cuerpoFuerte },
  fecha: { ...tipo.pequeno },
  cuerpo: { ...tipo.pequeno, color: colores.texto },
});
