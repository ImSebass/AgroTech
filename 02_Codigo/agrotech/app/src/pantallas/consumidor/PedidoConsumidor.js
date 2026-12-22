import { ZonaTeclado } from '../../componentes/ZonaTeclado';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { esExpoGo } from '../../entorno/modo';
import { BotonGrande } from '../../componentes/BotonGrande';
import { Aviso } from '../../componentes/Aviso';
import { DetallePedido } from '../../componentes/DetallePedido';
import { BotonChat } from '../../componentes/BotonChat';
import { CancelarPedido } from '../../componentes/CancelarPedido';
import { BotonReportar } from '../../componentes/BotonReportar';
import { CalificarPedido } from '../../componentes/Calificacion';
import { useSincronizacion } from '../../sync/SincronizacionContext';
import { useTiempoReal } from '../../tiempoReal/TiempoRealContext';
import { api } from '../../api/cliente';
import { guardarPedidos, pedidoLocal } from '../../local/cache';
import { AvisoSinSenal } from '../../componentes/AvisoSinSenal';
import { useConexion } from '../../hooks/useConexion';
import { mensajeDeError } from '../../validacion/cuenta';
import { Icono } from '../../componentes/Icono';
import { Precio } from '../../componentes/Precio';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../../tema/tema';
import {
  idTransaccionDeRetorno, idTransaccionValido, olvidarPagoEnCurso, recordarPagoEnCurso, resultadoDeVerificacion,
} from '../../pagos/resultadoPago';

// Debe coincidir con WOMPI_RETORNO_APP del backend (/pagos/retorno redirige aquí) y con src/app/consumidor/pago.js.
// AT-15-002: en Expo Go no existe el esquema agrotech://; el retorno es exp://<IP>:8081/--/consumidor/pago, que el arranque
// de la demostración configura igual en la API. En el APK no cambia nada.
const RETORNO_APP = 'agrotech://consumidor/pago';
const retornoPago = () => (esExpoGo() ? Linking.createURL('consumidor/pago') : RETORNO_APP);
// Estados del pago que ya no cambian solos: con ellos el aviso deja de decir «pendiente» (ERR-46).
const PAGO_FINAL = ['APROBADO', 'RECHAZADO', 'ANULADO'];
const AVISO_PENDIENTE = resultadoDeVerificacion({ estadoPago: 'PENDIENTE' }).mensaje;

/**
 * Comprobante y seguimiento del pedido (CU-04 paso 4, CU-15) y pago en línea (CU-22).
 * El resultado del pago lo decide el backend (evento firmado de Wompi o consulta activa, AT-05-001); al volver de la
 * página de pago la app solo pide la verificación y muestra lo que responde el servidor.
 * La ruta es src/app/consumidor/pedido/[id].js, que reexporta esta pantalla.
 */
export default function PedidoConsumidor() {
  const { id, nuevo, tx } = useLocalSearchParams();
  const { enLinea } = useConexion();
  const [pedido, setPedido] = useState(null);
  const [desdeCache, setDesdeCache] = useState(false);
  const [calificacionEnCola, setCalificacionEnCola] = useState(null);
  const { operaciones, version: versionSync } = useSincronizacion();
  const { versionPedidos } = useTiempoReal();
  const [aviso, setAviso] = useState(nuevo ? { tipo: 'exito', mensaje: 'Pedido confirmado. El productor ya recibió el aviso.' } : null);
  const [ocupado, setOcupado] = useState(false);
  const pagoPendienteAvisado = useRef(false); // el último aviso de verificación dijo «pendiente» (ERR-46)

  const cargar = useCallback(async () => {
    const ops = await operaciones().catch(() => []);
    setCalificacionEnCola(ops.find((o) => o.entidad === 'CALIFICACION' && o.idEntidad === id) || null);
    try {
      const r = await api.pedido(id);
      setPedido(r.pedido);
      setDesdeCache(false);
      guardarPedidos([r.pedido]).catch(() => {});
      return r.pedido;
    } catch (err) {
      const local = err.codigo === 'SIN_CONEXION' ? await pedidoLocal(id).catch(() => null) : null;
      if (local) {
        setPedido(local);
        setDesdeCache(true);
      } else {
        setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
      }
      return null;
    }
  }, [id, operaciones]);

  // Se consulta al abrir y cada vez que se vuelve a la pantalla (p. ej. al regresar de la página de pago).
  // También cuando el productor cambia el estado (tiempo real) o termina una sincronización.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- las versiones solo disparan la recarga
  useFocusEffect(useCallback(() => { cargar(); }, [cargar, versionPedidos, versionSync]));

  /**
   * AT-05-001: pide al backend que consulte el estado en Wompi (consulta activa). `idTx` viene del enlace de retorno y
   * solo sirve para buscar la transacción. Si sigue pendiente (p. ej. PSE), el consumidor vuelve a verificar con el
   * botón «Verificar pago», y el evento de Wompi o la conciliación lo resuelven en el servidor.
   */
  async function verificar(idTx) {
    setAviso({ tipo: 'info', mensaje: 'Verificando el pago con Wompi…' });
    let respuesta = null;
    let error = null;
    try {
      respuesta = await api.verificarPago(id, idTx);
    } catch (err) {
      error = err;
    }
    const verificado = resultadoDeVerificacion(respuesta, error);
    const actual = await cargar();
    // ERR-46: el evento firmado puede llegar justo después de la consulta. Si el pedido que acaba de dar el servidor ya
    // tiene el resultado, se muestra ese y no «pendiente» (lo sigue decidiendo el servidor, nunca la app).
    const resultado = verificado.estado === 'PENDIENTE' && actual && PAGO_FINAL.includes(actual.estadoPago)
      ? resultadoDeVerificacion({ estadoPago: actual.estadoPago }) : verificado;
    if (!['PENDIENTE', 'SIN_CONEXION', 'ERROR'].includes(resultado.estado)) olvidarPagoEnCurso().catch(() => {});
    pagoPendienteAvisado.current = resultado.estado === 'PENDIENTE';
    setAviso({ tipo: resultado.tipo, mensaje: resultado.mensaje });
  }

  // ERR-46: si el aviso dice «pendiente» y luego el servidor da el resultado (tiempo real, deslizar o volver a la
  // pantalla), el aviso pasa a ese resultado. Solo con datos recién traídos de la API, no con la copia local.
  useEffect(() => {
    if (!pagoPendienteAvisado.current || !pedido || desdeCache || !PAGO_FINAL.includes(pedido.estadoPago)) return;
    pagoPendienteAvisado.current = false;
    const resultado = resultadoDeVerificacion({ estadoPago: pedido.estadoPago });
    olvidarPagoEnCurso().catch(() => {});
    // Solo se sustituye el aviso «pendiente»; si otra acción ya mostró el suyo (cancelar, contra entrega), se respeta.
    setAviso((previo) => (previo && previo.mensaje === AVISO_PENDIENTE ? { tipo: resultado.tipo, mensaje: resultado.mensaje } : previo));
  }, [pedido, desdeCache]);

  async function pagar() {
    setOcupado(true);
    setAviso(null);
    try {
      const { urlCheckout } = await api.iniciarPago(id);
      await recordarPagoEnCurso(id).catch(() => {});
      const res = await WebBrowser.openAuthSessionAsync(urlCheckout, retornoPago());
      await verificar(res && res.type === 'success' ? idTransaccionDeRetorno(res.url) : null);
    } catch (err) {
      setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
    } finally {
      setOcupado(false);
    }
  }

  async function verificarAhora(idTx) {
    setOcupado(true);
    try {
      await verificar(idTx);
    } finally {
      setOcupado(false);
    }
  }

  // Retorno por enlace (agrotech://consumidor/pago?id=… → aquí con ?tx=…): se verifica una sola vez por id.
  const txVerificada = useRef(null);
  useEffect(() => {
    const idTx = idTransaccionValido(Array.isArray(tx) ? tx[0] : tx);
    if (!idTx || txVerificada.current === idTx) return;
    txVerificada.current = idTx;
    verificarAhora(idTx);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar un id nuevo
  }, [tx]);

  async function contraEntrega() {
    setOcupado(true);
    try {
      const r = await api.cambiarAContraEntrega(id);
      setPedido(r.pedido);
      olvidarPagoEnCurso().catch(() => {});
      setAviso({ tipo: 'exito', mensaje: 'Listo: pagará al productor cuando reciba el pedido.' });
    } catch (err) {
      setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
    } finally {
      setOcupado(false);
    }
  }

  if (!pedido) {
    return <View style={styles.centro}>{aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} /> : <ActivityIndicator size="large" color={colores.primario} />}</View>;
  }

  const puedePagar = pedido.estado === 'PENDIENTE' && pedido.metodoPago === 'EN_LINEA' && ['PENDIENTE', 'RECHAZADO'].includes(pedido.estadoPago);

  return (
    <ZonaTeclado>
      <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" style={styles.pantalla} contentContainerStyle={styles.contenido} refreshControl={<RefreshControl refreshing={false} onRefresh={cargar} />}>
        {desdeCache ? <AvisoSinSenal detalle="El pago en línea necesita conexión." /> : null}
        {aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} testID="aviso-pedido" /> : null}
        {puedePagar ? (
          <View style={[styles.pago, pedido.estadoPago === 'RECHAZADO' && styles.pagoRechazado]} testID="tarjeta-pago">
            <View style={styles.pagoCabecera}>
              <View style={styles.pagoIcono}>
                <Icono nombre={pedido.estadoPago === 'RECHAZADO' ? 'rechazado' : 'tarjeta'} tamano={tamanoIcono.l} color={colores.texto} />
              </View>
              <View style={styles.pagoCabeceraTexto}>
                <Text style={styles.pagoTitulo} accessibilityRole="header">
                  {pedido.estadoPago === 'RECHAZADO' ? 'El pago no pasó' : 'Falta pagar este pedido'}
                </Text>
                <Precio valor={pedido.total} />
              </View>
            </View>
            <View style={styles.pagoSeguro}>
              <Icono nombre="seguro" tamano={tamanoIcono.m} color={colores.primarioOscuro} />
              <Text style={styles.pagoTexto}>Pagará en la página segura de Wompi con tarjeta, PSE, Nequi o Daviplata. AgroTech no ve los datos de su tarjeta.</Text>
            </View>
            <BotonGrande
              titulo={ocupado ? 'Abriendo…' : pedido.estadoPago === 'RECHAZADO' ? 'Intentar el pago de nuevo' : 'Pagar en línea'}
              icono={pedido.estadoPago === 'RECHAZADO' ? 'reintentar' : 'candado'}
              onPress={pagar}
              deshabilitado={ocupado || !enLinea}
            />
            {/* Recuperación (p. ej. tras cerrar la app durante el pago): el backend consulta el estado en Wompi. */}
            {pedido.estadoPago === 'PENDIENTE' && pedido.pago ? (
              <BotonGrande titulo="Verificar pago" icono="reintentar" variante="secundario" onPress={() => verificarAhora(null)} deshabilitado={ocupado || !enLinea} />
            ) : null}
            {pedido.estadoPago === 'RECHAZADO' ? (
              <BotonGrande titulo="Mejor pago contra entrega" icono="efectivo" variante="secundario" onPress={contraEntrega} deshabilitado={ocupado || !enLinea} />
            ) : null}
          </View>
        ) : null}
        {/* Pago aprobado: solo cuando el servidor lo dice (evento firmado de Wompi o consulta activa); la app no lo deduce. */}
        {pedido.metodoPago === 'EN_LINEA' && pedido.estadoPago === 'APROBADO' ? (
          <View style={[styles.pago, styles.pagoAprobado]} testID="tarjeta-pago-aprobado">
            <View style={styles.pagoCabecera}>
              <View style={styles.pagoIcono}>
                <Icono nombre="aprobado" tamano={tamanoIcono.l} color={colores.primarioOscuro} />
              </View>
              <View style={styles.pagoCabeceraTexto}>
                <Text style={styles.pagoTitulo} accessibilityRole="header">Pago en línea aprobado</Text>
                <Precio valor={pedido.total} />
              </View>
            </View>
            <Text style={styles.pagoTexto}>Wompi confirmó el pago en línea de este pedido.</Text>
          </View>
        ) : null}
        {pedido.estado === 'ENTREGADO' ? <CalificarPedido pedido={pedido} enCola={calificacionEnCola} onCalificado={cargar} /> : null}
        <BotonChat pedido={pedido} rol="CONSUMIDOR" contraparte={pedido.productor.nombre} />
        <CancelarPedido
          pedido={pedido} rol="CONSUMIDOR" enLinea={enLinea && !desdeCache}
          onCancelado={(r) => { setPedido(r.pedido); setAviso({ tipo: 'exito', mensaje: r.reembolsoPendiente ? 'Pedido cancelado. La asociación le contactará para el reembolso del pago en línea.' : 'Pedido cancelado. Se avisó al productor.' }); }}
        />
        <DetallePedido pedido={pedido} contraparte={pedido.productor.nombre} />
        <BotonReportar tipo="PEDIDO" id={pedido.id} titulo={`Pedido a ${pedido.productor.nombre}`} etiqueta="Reportar un problema con este pedido" />
      </ScrollView>
    </ZonaTeclado>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  contenido: { padding: espacio.m, paddingBottom: espacio.xl },
  centro: { flex: 1, justifyContent: 'center', padding: espacio.l, backgroundColor: colores.fondo },
  // La tarjeta de pago usa el maíz claro de los pendientes; rechazado, el rosa achiote; aprobado, el brote verde.
  // Siempre con icono y título.
  pago: {
    borderWidth: grosor.control, borderColor: colores.maiz, borderRadius: radio.tarjeta, padding: espacio.m, marginBottom: espacio.m,
    backgroundColor: colores.maizClaro, gap: espacio.s,
  },
  pagoRechazado: { borderColor: colores.error, backgroundColor: colores.errorClaro },
  pagoAprobado: { borderColor: colores.primario, backgroundColor: colores.primarioClaro },
  // Con la letra grande el título y el precio pasan debajo del icono en vez de apretarse a su lado.
  pagoCabecera: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.s + espacio.xs },
  pagoIcono: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla, backgroundColor: colores.fondo,
    alignItems: 'center', justifyContent: 'center',
  },
  pagoCabeceraTexto: { flexGrow: 1, flexShrink: 1, flexBasis: medida.columnaTexto, gap: espacio.xs },
  pagoTitulo: { ...tipo.titulo },
  pagoSeguro: { flexDirection: 'row', alignItems: 'flex-start', gap: espacio.s },
  pagoTexto: { ...tipo.pequeno, color: colores.texto, flex: 1 },
});
