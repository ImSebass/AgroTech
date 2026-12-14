import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Mosaico } from '../../componentes/Mosaico';
import { BotonGrande } from '../../componentes/BotonGrande';
import { useSesion } from '../../sesion/SesionContext';
import { api } from '../../api/cliente';
import { Aviso } from '../../componentes/Aviso';
import { pedidosLocal } from '../../local/cache';
import { useSincronizacion } from '../../sync/SincronizacionContext';
import { useTiempoReal } from '../../tiempoReal/TiempoRealContext';
import { Icono } from '../../componentes/Icono';
import { marco } from '../../tema/pantalla';
import { colores, espacio, grosor, radio, tamanoIcono, tipo } from '../../tema/tema';

/**
 * Inicio del productor (wireframe 1): cada tarea crítica queda a un toque (RNF-02).
 * Arriba el saludo y, si hay pedidos por atender, una franja de maíz con su acción; después los siete accesos.
 */
export default function InicioProductor() {
  const router = useRouter();
  const { usuario, cerrarSesion } = useSesion();
  const sync = useSincronizacion();
  const [pendientes, setPendientes] = useState(0);
  const [sinLeer, setSinLeer] = useState(0);
  const { versionPedidos, versionNotificaciones } = useTiempoReal();
  const [avisos, setAvisos] = useState(0);
  const [confirmarSalida, setConfirmarSalida] = useState(false);

  // Al volver al inicio se cuentan los pedidos por atender (RF-13). Sin red, con la copia del teléfono.
  useFocusEffect(useCallback(() => {
    let vigente = true;
    api.pedidos('activos')
      .then((r) => r.pedidos)
      .catch((err) => (err.codigo === 'SIN_CONEXION' ? pedidosLocal({ soloActivos: true }) : null))
      .then((lista) => {
        if (!vigente || !lista) return;
        setPendientes(lista.filter((p) => p.estado === 'PENDIENTE').length);
        setSinLeer(lista.reduce((n, p) => n + (p.mensajesSinLeer || 0), 0));
      })
      .catch(() => {});
    return () => { vigente = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- versionPedidos (tiempo real) solo dispara la recarga
  }, [versionPedidos]));

  // CU-16 A1: avisos sin leer de la bandeja interna.
  useFocusEffect(useCallback(() => {
    api.notificaciones().then((r) => setAvisos(r.sinLeer)).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps -- versionNotificaciones (tiempo real) solo dispara la recarga
  }, [versionNotificaciones]));

  const enCola = sync.pendientes + sync.conError;
  const detalleProductos = sync.conError ? `${sync.conError} con error` : sync.pendientes ? `${sync.pendientes} sin sincronizar` : null;

  // Cerrar sesión borra la copia local y la cola: si hay cambios sin enviar se pide confirmación.
  const salir = () => {
    if (enCola && !confirmarSalida) setConfirmarSalida(true);
    else cerrarSesion();
  };

  return (
    <ScrollView style={marco.pantalla} contentContainerStyle={marco.contenido}>
      <View style={styles.saludoBloque}>
        <Text style={styles.saludo} accessibilityRole="header">Hola, {usuario.nombres}</Text>
        <View style={styles.dato}>
          <Icono nombre="lugar" tamano={tamanoIcono.s} color={colores.textoSecundario} />
          <Text style={styles.sub}>{usuario.municipio}{usuario.verificado ? ', productor verificado' : ''}</Text>
        </View>
      </View>

      {/* Lo urgente primero: pedidos que esperan respuesta, en maíz (el color de lo pendiente) con su acción. */}
      {pendientes ? (
        <View style={styles.urgente} testID="resumen-por-atender">
          <View style={styles.urgenteFila}>
            <Icono nombre="pendiente" tamano={tamanoIcono.l} color={colores.texto} />
            <Text style={styles.urgenteTexto}>
              {pendientes === 1 ? 'Un pedido espera su respuesta.' : `${pendientes} pedidos esperan su respuesta.`}
            </Text>
          </View>
          <BotonGrande titulo="Atender pedidos" icono="pedidos" compacto onPress={() => router.push('/productor/pedidos')} />
        </View>
      ) : null}

      <View style={styles.rejilla}>
        <Mosaico icono="publicar" titulo="Publicar producto" color={colores.mosaicos.publicar} onPress={() => router.push('/productor/publicar')} />
        <Mosaico
          icono="inventario" titulo="Mis productos" color={colores.mosaicos.productos}
          detalle={detalleProductos} alerta={sync.conError > 0}
          onPress={() => router.push('/productor/productos')} />
        <Mosaico
          icono="pedidos" titulo="Mis pedidos" color={colores.mosaicos.pedidos}
          detalle={pendientes ? `${pendientes} por atender` : null} alerta={pendientes > 0}
          onPress={() => router.push('/productor/pedidos')} />
        <Mosaico icono="ventas" titulo="Mis ventas" color={colores.mosaicos.ventas} onPress={() => router.push('/productor/ventas')} />
        <Mosaico
          icono="mensajes" titulo="Mensajes" color={colores.mosaicos.mensajes}
          detalle={sinLeer ? `${sinLeer} sin leer` : null} alerta={sinLeer > 0}
          onPress={() => router.push('/productor/mensajes')} />
        <Mosaico
          icono={avisos ? 'avisosNuevos' : 'avisos'} titulo="Avisos" color={colores.mosaicos.pedidos}
          detalle={avisos ? `${avisos} sin leer` : null} alerta={avisos > 0}
          onPress={() => router.push('/productor/avisos')} />
        <Mosaico icono="perfil" titulo="Mi cuenta" color={colores.mosaicos.ventas} onPress={() => router.push('/productor/cuenta')} />
      </View>
      {confirmarSalida ? (
        <Aviso
          testID="aviso-salida"
          mensaje={`Tiene ${enCola === 1 ? 'un cambio' : `${enCola} cambios`} sin enviar. Si cierra sesión ahora se perderán. Espere a tener señal o confirme.`}
        >
          <BotonGrande titulo="Cancelar" variante="secundario" onPress={() => setConfirmarSalida(false)} />
        </Aviso>
      ) : null}
      <BotonGrande titulo={confirmarSalida ? 'Cerrar sesión de todos modos' : 'Cerrar sesión'} icono="salir" variante="secundario" onPress={salir} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  saludoBloque: { gap: espacio.xxs, marginTop: espacio.s },
  saludo: { ...tipo.grande },
  dato: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  sub: { ...tipo.pequeno, flexShrink: 1 },
  urgente: {
    backgroundColor: colores.maizClaro, borderRadius: radio.tarjeta, padding: espacio.m, gap: espacio.s,
    borderLeftWidth: grosor.franja, borderLeftColor: colores.maiz,
  },
  urgenteFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
  urgenteTexto: { ...tipo.cuerpoFuerte, flex: 1 },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.m, marginBottom: espacio.s },
});
