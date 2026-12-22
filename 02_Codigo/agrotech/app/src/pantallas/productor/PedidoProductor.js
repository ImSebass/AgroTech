import { ZonaTeclado } from '../../componentes/ZonaTeclado';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { BotonGrande } from '../../componentes/BotonGrande';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Aviso } from '../../componentes/Aviso';
import { DetallePedido } from '../../componentes/DetallePedido';
import { BotonChat } from '../../componentes/BotonChat';
import { CancelarPedido } from '../../componentes/CancelarPedido';
import { BotonReportar } from '../../componentes/BotonReportar';
import { Estrellas } from '../../componentes/Calificacion';
import { Icono } from '../../componentes/Icono';
import { useTiempoReal } from '../../tiempoReal/TiempoRealContext';
import { api } from '../../api/cliente';
import { guardarPedidos, pedidoLocal } from '../../local/cache';
import { AvisoSinSenal } from '../../componentes/AvisoSinSenal';
import { useConexion } from '../../hooks/useConexion';
import { mensajeDeError } from '../../validacion/cuenta';
import { marco } from '../../tema/pantalla';
import { colores, espacio, grosor, radio, tamanoIcono, tipo } from '../../tema/tema';

/** Siguiente paso permitido según el diagrama de estados del pedido. */
const SIGUIENTE = {
  ACEPTADO: { estado: 'EN_CAMINO', titulo: 'Marcar en camino', icono: 'entrega', ayuda: 'Cuando salga a entregar, avísele al consumidor.' },
  EN_CAMINO: { estado: 'ENTREGADO', titulo: 'Marcar entregado', icono: 'entregado', ayuda: 'Al entregarlo, la venta cuenta en «Mis ventas».' },
};

/**
 * CU-13 · Gestionar el pedido: aceptar o rechazar (con motivo) y avanzar el estado. Requiere red (A4).
 * Lo que el productor tiene que hacer va arriba, en un panel de maíz con la acción principal; debajo el chat,
 * el detalle del pedido y, al final y aparte, cancelar y reportar.
 */
export default function PedidoProductor() {
  const { id } = useLocalSearchParams();
  const { enLinea } = useConexion();
  const [pedido, setPedido] = useState(null);
  const [desdeCache, setDesdeCache] = useState(false);
  const { versionPedidos } = useTiempoReal();
  const [aviso, setAviso] = useState(null);
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [errorMotivo, setErrorMotivo] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const { pedido: p } = await api.pedido(id);
      setPedido(p);
      setDesdeCache(false);
      guardarPedidos([p]).catch(() => {});
    } catch (err) {
      const local = err.codigo === 'SIN_CONEXION' ? await pedidoLocal(id).catch(() => null) : null;
      if (local) {
        setPedido(local);
        setDesdeCache(true);
      } else {
        setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
      }
    }
  }, [id]);
  // Se consulta al abrir y cada vez que se vuelve a la pantalla (p. ej. al regresar de la página de pago).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- versionPedidos (tiempo real) solo dispara la recarga
  useFocusEffect(useCallback(() => { cargar(); }, [cargar, versionPedidos]));

  async function cambiar(estado, extra = {}) {
    setOcupado(true);
    setAviso(null);
    try {
      const r = await api.cambiarEstadoPedido(id, { estado, version: pedido.version, ...extra });
      setPedido(r.pedido);
      setRechazando(false);
      setAviso({ tipo: 'exito', mensaje: `Pedido ${estado === 'CANCELADO' ? 'rechazado; el inventario volvió a su publicación' : 'actualizado'}. El consumidor verá el cambio.` });
    } catch (err) {
      setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
      if (err.codigo === 'CONFLICTO_VERSION') cargar();
    } finally {
      setOcupado(false);
    }
  }

  function rechazar() {
    if (motivo.trim().length < 3) return setErrorMotivo('Escriba el motivo para el consumidor.');
    setErrorMotivo(null);
    return cambiar('CANCELADO', { motivo: motivo.trim() });
  }

  if (!pedido) {
    return <View style={marco.centro}>{aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} /> : <ActivityIndicator size="large" color={colores.primario} />}</View>;
  }

  const esperaPago = pedido.metodoPago === 'EN_LINEA' && pedido.estadoPago !== 'APROBADO';
  const siguiente = SIGUIENTE[pedido.estado];
  const deshabilitado = ocupado || !enLinea;

  return (
    <ZonaTeclado>
      <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" style={marco.pantallaSuperficie} contentContainerStyle={marco.contenido} refreshControl={<RefreshControl refreshing={false} onRefresh={cargar} />}>
        {desdeCache ? <AvisoSinSenal detalle="Para cambiar el estado del pedido necesita conexión." /> : null}
        {!enLinea && !desdeCache ? <Aviso tipo="sinSenal" mensaje="Sin señal. Para cambiar el estado del pedido necesita conexión." /> : null}
        {aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} testID="aviso-pedido" /> : null}

        {pedido.estado === 'PENDIENTE' ? (
          <View style={styles.acciones}>
            <View style={styles.accionesCabeza}>
              <Icono nombre="pendiente" tamano={tamanoIcono.l} color={colores.texto} />
              <Text style={styles.accionesTitulo} accessibilityRole="header">¿Puede atender este pedido?</Text>
            </View>
            {esperaPago ? (
              <Aviso tipo="sinSenal" mensaje="El consumidor eligió pagar en línea y el pago aún no está aprobado. Podrá aceptarlo cuando se apruebe." testID="aviso-espera-pago" />
            ) : null}
            <BotonGrande titulo="Aceptar pedido" icono="aceptar" onPress={() => cambiar('ACEPTADO')} deshabilitado={deshabilitado || esperaPago} />
            {rechazando ? (
              <View style={styles.rechazo}>
                <CampoTexto etiqueta="Motivo del rechazo" value={motivo} onChangeText={setMotivo} error={errorMotivo} placeholder="Ej.: no alcanzo a cosechar esa cantidad" />
                <BotonGrande titulo="Confirmar rechazo" icono="rechazado" variante="peligro" onPress={rechazar} deshabilitado={deshabilitado} />
                <BotonGrande titulo="No rechazar" variante="secundario" onPress={() => { setRechazando(false); setErrorMotivo(null); }} />
              </View>
            ) : (
              <BotonGrande titulo="Rechazar" icono="rechazado" variante="secundario" onPress={() => setRechazando(true)} deshabilitado={deshabilitado} />
            )}
          </View>
        ) : null}
        {siguiente ? (
          <View style={styles.siguiente}>
            <Text style={styles.siguienteAyuda}>{siguiente.ayuda}</Text>
            <BotonGrande titulo={siguiente.titulo} icono={siguiente.icono} onPress={() => cambiar(siguiente.estado)} deshabilitado={deshabilitado} />
          </View>
        ) : null}

        {pedido.calificacion ? (
          <View style={styles.calificacion} testID="calificacion-recibida">
            <Text style={styles.calificacionTitulo}>Calificación de {pedido.consumidor.nombre}</Text>
            <Estrellas promedio={pedido.calificacion.puntuacion} />
            {pedido.calificacion.comentario ? <Text style={styles.calificacionTexto}>“{pedido.calificacion.comentario}”</Text> : null}
          </View>
        ) : null}
        <BotonChat pedido={pedido} rol="PRODUCTOR" contraparte={pedido.consumidor.nombre} />
        <DetallePedido pedido={pedido} contraparte={pedido.consumidor.nombre} />
        {/* CU-14: un pedido ya aceptado se cancela con motivo (el pendiente se rechaza arriba). */}
        {pedido.estado !== 'PENDIENTE' ? (
          <CancelarPedido pedido={pedido} rol="PRODUCTOR" enLinea={enLinea && !desdeCache} onCancelado={(r) => { setPedido(r.pedido); setAviso({ tipo: 'exito', mensaje: 'Pedido cancelado. El inventario volvió a su publicación y se avisó al consumidor.' }); }} />
        ) : null}
        <BotonReportar tipo="PEDIDO" id={pedido.id} titulo={`Pedido de ${pedido.consumidor.nombre}`} etiqueta="Reportar un problema con este pedido" />
      </ScrollView>
    </ZonaTeclado>
  );
}

const styles = StyleSheet.create({
  acciones: {
    backgroundColor: colores.maizClaro, borderRadius: radio.tarjeta, padding: espacio.m, gap: espacio.xs,
    borderLeftWidth: grosor.franja, borderLeftColor: colores.maiz,
  },
  accionesCabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginBottom: espacio.xs },
  accionesTitulo: { ...tipo.titulo, flex: 1 },
  rechazo: { gap: espacio.xs },
  siguiente: {
    backgroundColor: colores.fondo, borderRadius: radio.tarjeta, padding: espacio.m, gap: espacio.xs,
    borderWidth: grosor.fino, borderColor: colores.divisor,
  },
  siguienteAyuda: { ...tipo.cuerpo, color: colores.textoSecundario },
  calificacion: { borderRadius: radio.tarjeta, padding: espacio.m, backgroundColor: colores.maizClaro, gap: espacio.xs },
  calificacionTitulo: { ...tipo.cuerpoFuerte },
  calificacionTexto: { ...tipo.cuerpo, fontStyle: 'italic' },
});
