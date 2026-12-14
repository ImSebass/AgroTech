import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { BotonGrande } from '../../componentes/BotonGrande';
import { Aviso } from '../../componentes/Aviso';
import { AvisoSinSenal } from '../../componentes/AvisoSinSenal';
import { TarjetaProducto } from '../../componentes/TarjetaProducto';
import { api } from '../../api/cliente';
import { guardarProductos, misProductosLocal } from '../../local/cache';
import { useSesion } from '../../sesion/SesionContext';
import { useSincronizacion } from '../../sync/SincronizacionContext';
import { misProductosConCola } from '../../sync/superponer';
import { mensajeDeError } from '../../validacion/cuenta';
import { EstadoVacio } from '../../componentes/EstadoVacio';
import { EtiquetaEstado } from '../../componentes/EtiquetaEstado';
import { Icono } from '../../componentes/Icono';
import { marco } from '../../tema/pantalla';
import { colores, espacio, medida, tamanoIcono, tipo } from '../../tema/tema';

/**
 * "Mis productos" (CA-03, CA-04, CA-13): publicaciones propias con su estado; un toque abre la edición.
 * Lo hecho sin señal aparece arriba como "Pendiente por sincronizar" o "Con error" (CU-17).
 * Sin red se muestra la copia del teléfono con la fecha de la última sincronización.
 */
export default function MisProductos() {
  const router = useRouter();
  const { publicado, enCola } = useLocalSearchParams();
  const { usuario } = useSesion();
  const sync = useSincronizacion();
  const { operaciones, version: versionSync, sincronizar } = sync;
  const [productos, setProductos] = useState(null);
  const [desdeCache, setDesdeCache] = useState(false);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    let lista;
    let local = false;
    try {
      lista = (await api.misProductos()).productos;
      guardarProductos(lista).catch(() => {});
      setError(null);
    } catch (err) {
      if (err.codigo !== 'SIN_CONEXION') setError(mensajeDeError(err));
      lista = await misProductosLocal(usuario.id).catch(() => []);
      local = err.codigo === 'SIN_CONEXION';
    }
    const ops = await operaciones().catch(() => []);
    setProductos(misProductosConCola(lista, ops, usuario));
    setDesdeCache(local);
    setCargando(false);
  }, [usuario, operaciones]);

  // Se recarga al volver a la pantalla y cuando termina una sincronización.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- versionSync solo dispara la recarga
  useFocusEffect(useCallback(() => { cargar(); }, [cargar, versionSync]));

  const enCambio = productos ? productos.filter((p) => p.sync).length : 0;
  const cuenta = (estado) => (productos || []).filter((p) => p.estado === estado && !(p.sync && p.sync.nueva)).length;
  const resumen = [
    { estado: 'ACTIVA', texto: 'activas', tipo: 'exito', icono: 'aprobado' },
    { estado: 'AGOTADA', texto: 'agotadas', tipo: 'error', icono: 'alerta' },
    { estado: 'PAUSADA', texto: 'pausadas', tipo: 'neutro', icono: 'pausar' },
  ].map((r) => ({ ...r, n: cuenta(r.estado) })).filter((r) => r.n > 0);

  return (
    <View style={marco.pantalla}>
      <FlatList
        data={productos || []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.lista}
        refreshControl={<RefreshControl refreshing={cargando} onRefresh={() => { sincronizar(); cargar(); }} colors={[colores.primario]} />}
        ListHeaderComponent={(
          <>
            {productos && productos.length ? (
              <View style={styles.encabezado}>
                <View style={styles.resumen} testID="resumen-inventario">
                  {resumen.map((r) => <EtiquetaEstado key={r.estado} tipo={r.tipo} icono={r.icono} texto={`${r.n} ${r.texto}`} />)}
                </View>
                <BotonGrande titulo="Publicar producto" icono="publicar" compacto onPress={() => router.push('/productor/publicar')} />
              </View>
            ) : null}
            {publicado ? <Aviso tipo="exito" mensaje={`"${publicado}" quedó publicado y ya aparece en el catálogo.`} testID="aviso-publicado" /> : null}
            {enCola ? (
              <Aviso tipo="sinSenal" mensaje={`"${enCola}" quedó guardado en el teléfono. Se publicará solo cuando vuelva la señal.`} testID="aviso-en-cola" />
            ) : null}
            {desdeCache ? <AvisoSinSenal /> : null}
            {error ? <Aviso tipo="sinSenal" mensaje={error} /> : null}
            {sync.conError ? (
              <Aviso mensaje={`${sync.conError === 1 ? 'Un cambio no se pudo publicar' : `${sync.conError} cambios no se pudieron publicar`}. Toque el producto marcado "Con error" para corregirlo o descartarlo.`} testID="aviso-con-error" />
            ) : null}
            {enCambio && !sync.conError ? (
              <View style={styles.nota}>
                <Icono nombre="espera" tamano={tamanoIcono.s} color={colores.textoSecundario} />
                <Text style={styles.notaTexto}>Los cambios marcados «Pendiente por sincronizar» se envían solos al tener señal.</Text>
              </View>
            ) : null}
          </>
        )}
        renderItem={({ item }) => (
          <TarjetaProducto producto={item} compacta mostrarEstado onPress={() => router.push(`/productor/editar/${item.id}`)} />
        )}
        ListEmptyComponent={productos ? (
          <EstadoVacio icono="inventario" titulo="Aún no tiene productos publicados." mensaje="Publique su cosecha con una foto, el precio y la cantidad que tiene." />
        ) : null}
        ListFooterComponent={productos && !productos.length ? <BotonGrande titulo="Publicar producto" icono="publicar" onPress={() => router.push('/productor/publicar')} /> : null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  lista: { padding: espacio.m, width: '100%', maxWidth: medida.contenidoMax, alignSelf: 'center' },
  encabezado: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espacio.s, marginBottom: espacio.s },
  resumen: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espacio.s, flexShrink: 1 },
  nota: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, marginBottom: espacio.s },
  notaTexto: { ...tipo.pequeno, flex: 1 },
});
