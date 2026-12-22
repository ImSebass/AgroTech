import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { Aviso } from './Aviso';
import { AvisoSinSenal } from './AvisoSinSenal';
import { api } from '../api/cliente';
import { guardarMensajes, mensajesLocal, pedidoLocal } from '../local/cache';
import { useConexion } from '../hooks/useConexion';
import { useSesion } from '../sesion/SesionContext';
import { useSincronizacion } from '../sync/SincronizacionContext';
import { useTiempoReal } from '../tiempoReal/TiempoRealContext';
import { mensajeDeError } from '../validacion/cuenta';
import { Icono } from './Icono';
import { MarcoChat } from './MarcoChat';
import { colores, elevacion, espacio, grosor, medida, movimiento, radio, tamanoIcono, tipo, toque } from '../tema/tema';

export const MAX_CARACTERES = 500;
const CERRADOS = ['ENTREGADO', 'CANCELADO'];
const hora = (iso) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Une el historial del servidor con lo que sigue en la cola del teléfono, sin repetir, en orden de fecha. */
function unir(servidor, ops, idPedido, idUsuario) {
  const ids = new Set(servidor.map((m) => m.id));
  const enCola = ops
    .filter((o) => o.entidad === 'MENSAJE' && o.payload.idPedido === idPedido && !ids.has(o.idEntidad))
    .map((o) => ({ id: o.idEntidad, idPedido, idEmisor: idUsuario, contenido: o.payload.contenido, fecha: o.creadoEn, leido: false, cola: o.estado, error: o.error }));
  return [...servidor, ...enCola].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
}

/**
 * CU-05 · Chat sobre un pedido (wireframe 5). Mismo componente para productor y consumidor.
 * - Historial del servidor (o del teléfono sin señal); mensajes nuevos en tiempo real por WebSocket (CA-09).
 * - Sin señal el mensaje queda «Pendiente» (reloj de arena) y se reenvía solo, con el mismo id (A1).
 * - Al abrir se marcan leídos los recibidos; el emisor ve «Leído» con doble marca (paso 4).
 * - Pedido entregado o cancelado: solo lectura (A2). Vacío o más de 500 caracteres: no se envía (A3).
 */
export function PantallaChat({ idPedido }) {
  const { usuario } = useSesion();
  const { enLinea } = useConexion();
  const sync = useSincronizacion();
  const { operaciones, version: versionSync } = sync;
  const { suscribir } = useTiempoReal();
  const [servidor, setServidor] = useState(null);
  const [ops, setOps] = useState([]);
  const [pedido, setPedido] = useState(null);
  const [abierto, setAbierto] = useState(true);
  const [desdeCache, setDesdeCache] = useState(false);
  const [error, setError] = useState(null);
  const [borrador, setBorrador] = useState('');
  const scroll = useRef(null);
  const entrada = useRef(null);
  const recuperarFoco = useRef(false);
  const sigueAlFinal = useRef(true);
  const enFoco = useRef(false);
  const irAlFinal = () => {
    if (sigueAlFinal.current) scroll.current?.scrollToEnd({ animated: false });
  };

  const marcarLeidos = useCallback(() => { api.marcarLeidos(idPedido).catch(() => {}); }, [idPedido]);

  const cargar = useCallback(async () => {
    const p = await api.pedido(idPedido).then((r) => r.pedido).catch(() => pedidoLocal(idPedido).catch(() => null));
    if (p) setPedido(p);
    try {
      const r = await api.mensajes(idPedido);
      setServidor(r.mensajes);
      setAbierto(r.abierto);
      setDesdeCache(false);
      setError(null);
      guardarMensajes(r.mensajes).catch(() => {});
      if (r.mensajes.some((m) => m.idEmisor !== usuario.id && !m.leido)) marcarLeidos();
    } catch (err) {
      if (err.codigo === 'SIN_CONEXION') {
        setServidor(await mensajesLocal(idPedido).catch(() => []));
        setDesdeCache(true);
        if (p) setAbierto(!CERRADOS.includes(p.estado));
      } else {
        setError(mensajeDeError(err));
        setServidor([]);
      }
    }
    setOps(await operaciones().catch(() => []));
  }, [idPedido, usuario.id, operaciones, marcarLeidos]);

  // Al abrir, al volver a la pantalla y al terminar cada sincronización (los mensajes pendientes pasan a enviados).
  useFocusEffect(useCallback(() => {
    enFoco.current = true;
    cargar();
    return () => { enFoco.current = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- versionSync solo dispara la recarga
  }, [cargar, versionSync]));

  // Tiempo real: mensajes nuevos y confirmaciones de lectura de este pedido.
  useEffect(() => suscribir((e) => {
    if (e.tipo === 'mensaje' && e.mensaje.idPedido === idPedido) {
      setServidor((lista) => (lista && !lista.some((m) => m.id === e.mensaje.id) ? [...lista, e.mensaje] : lista));
      guardarMensajes([e.mensaje]).catch(() => {});
      if (e.mensaje.idEmisor !== usuario.id && enFoco.current) marcarLeidos();
    }
    if (e.tipo === 'mensajes_leidos' && e.idPedido === idPedido && e.idLector !== usuario.id) {
      const leidos = new Set(e.ids);
      setServidor((lista) => lista && lista.map((m) => (leidos.has(m.id) ? { ...m, leido: true } : m)));
    }
    if (e.tipo === 'pedido_actualizado' && e.idPedido === idPedido && CERRADOS.includes(e.estado)) setAbierto(false);
  }), [suscribir, idPedido, usuario.id, marcarLeidos]);

  const mensajes = useMemo(() => (servidor ? unir(servidor, ops, idPedido, usuario.id) : null), [servidor, ops, idPedido, usuario.id]);

  async function enviar() {
    const contenido = borrador.trim();
    if (!contenido || contenido.length > MAX_CARACTERES) return;
    if (recuperarFoco.current) entrada.current?.focus();
    const mensaje = { id: Crypto.randomUUID(), contenido };
    setBorrador('');
    const aCola = async () => {
      await sync.mensajeDespues(idPedido, mensaje);
      setOps(await operaciones());
    };
    try {
      if (!enLinea) return await aCola();
      const r = await api.enviarMensaje(idPedido, mensaje);
      setServidor((lista) => (lista.some((m) => m.id === r.mensaje.id) ? lista : [...lista, r.mensaje]));
      guardarMensajes([r.mensaje]).catch(() => {});
    } catch (err) {
      let fallo = err;
      if (enLinea && err.codigo === 'SIN_CONEXION') {
        try { return await aCola(); } catch (errCola) { fallo = errCola; }
      }
      if (fallo.codigo === 'CHAT_CERRADO') setAbierto(false);
      setError(mensajeDeError(fallo));
      setBorrador((actual) => actual || contenido);
    }
    return undefined;
  }

  if (!mensajes) {
    return <View style={styles.centro}><ActivityIndicator size="large" color={colores.primario} /></View>;
  }

  const contraparte = pedido ? (pedido.consumidor.id === usuario.id ? pedido.productor.nombre : pedido.consumidor.nombre) : '';
  const restantes = MAX_CARACTERES - borrador.length;
  const puedeEnviar = borrador.trim().length > 0 && restantes >= 0;

  return (
    <MarcoChat>
      {desdeCache ? <View style={styles.franja}><AvisoSinSenal detalle="Lo que escriba se enviará al volver la señal." /></View> : null}
      {error ? <View style={styles.franja}><Aviso mensaje={error} testID="error-chat" /></View> : null}
      <ScrollView
        ref={scroll}
        style={styles.lista}
        contentContainerStyle={styles.listaContenido}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={({ nativeEvent: { contentSize, contentOffset, layoutMeasurement } }) => {
          sigueAlFinal.current = contentSize.height - contentOffset.y - layoutMeasurement.height <= toque.minimo;
        }}
        onLayout={irAlFinal}
        onContentSizeChange={irAlFinal}
        accessibilityLabel={`Conversación con ${contraparte}`}
      >
        <View style={styles.privacidad}>
          <Icono nombre="candado" tamano={tamanoIcono.s} color={colores.textoSecundario} />
          <Text style={styles.privacidadTexto}>Acuerden aquí la entrega. No hace falta compartir su teléfono.</Text>
        </View>
        {!mensajes.length ? <Text style={styles.vacio} testID="chat-vacio">Aún no hay mensajes. Escriba el primero.</Text> : null}
        {mensajes.map((m) => <Burbuja key={m.id} mensaje={m} propio={m.idEmisor === usuario.id} contraparte={contraparte} />)}
      </ScrollView>

      {abierto ? (
        <View style={styles.redactar}>
          <View style={styles.campoCaja}>
            <TextInput
              ref={entrada}
              accessibilityLabel="Escriba un mensaje"
              value={borrador}
              onChangeText={setBorrador}
              placeholder="Escriba un mensaje"
              placeholderTextColor={colores.textoSecundario}
              multiline
              scrollEnabled
              submitBehavior="newline"
              style={styles.campo}
            />
            {restantes < 100 ? <Text style={[styles.contador, restantes < 0 && styles.contadorError]}>{restantes < 0 ? `Sobran ${-restantes} caracteres` : `Quedan ${restantes}`}</Text> : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enviar"
            accessibilityState={{ disabled: !puedeEnviar }}
            disabled={!puedeEnviar}
            onPressIn={() => { recuperarFoco.current = !!entrada.current?.isFocused(); }}
            onPress={enviar}
            style={({ pressed }) => [styles.enviar, !puedeEnviar && styles.enviarInactivo, pressed && styles.presionado]}
          >
            <Icono nombre="enviar" tamano={tamanoIcono.l} color={puedeEnviar ? colores.textoSobrePrimario : colores.deshabilitadoTexto} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.cerrado} testID="chat-cerrado">
          <Icono nombre="candado" tamano={tamanoIcono.m} color={colores.textoSecundario} />
          <Text style={styles.cerradoTexto}>El pedido terminó: el chat quedó en solo lectura.</Text>
        </View>
      )}
    </MarcoChat>
  );
}

/** Estado de entrega de un mensaje propio: icono y palabra (el lector de pantalla oye la palabra). */
function estadoEntrega(m) {
  if (m.cola === 'CON_ERROR') return { icono: 'alerta', texto: `No se envió: ${m.error ? m.error.mensaje : ''}`, error: true };
  if (m.cola) return { icono: 'espera', texto: 'Pendiente' };
  return m.leido ? { icono: 'leido', texto: 'Leído' } : { icono: 'aceptar', texto: 'Enviado' };
}

function Burbuja({ mensaje: m, propio, contraparte }) {
  const estado = propio ? estadoEntrega(m) : null;
  const color = estado && estado.error ? colores.errorTexto : colores.textoSecundario;
  return (
    <View
      style={[styles.burbuja, propio ? styles.propia : styles.ajena]}
      accessibilityLabel={`${propio ? 'Usted' : contraparte}, ${hora(m.fecha)}: ${m.contenido}${estado ? ` · ${estado.texto}` : ''}`}
      testID={propio ? 'mensaje-propio' : 'mensaje-ajeno'}
    >
      <Text style={styles.burbujaTexto}>{m.contenido}</Text>
      <View style={styles.burbujaPie}>
        <Text style={styles.burbujaHora}>{hora(m.fecha)}</Text>
        {estado ? <Icono nombre={estado.icono} tamano={tamanoIcono.s} color={color} /> : null}
        {estado ? <Text style={[styles.burbujaHora, estado.error && styles.burbujaError]}>{estado.texto}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, justifyContent: 'center', backgroundColor: colores.fondo },
  franja: { paddingHorizontal: espacio.m, paddingTop: espacio.s },
  lista: { flex: 1 },
  listaContenido: { padding: espacio.m, gap: espacio.s, width: '100%', maxWidth: medida.contenidoMax, alignSelf: 'center' },
  privacidad: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espacio.xs, alignSelf: 'center',
    backgroundColor: colores.fondo, borderRadius: radio.pastilla, paddingHorizontal: espacio.m, paddingVertical: espacio.xs,
    marginBottom: espacio.s, maxWidth: '100%',
  },
  privacidadTexto: { ...tipo.pequeno, flexShrink: 1, textAlign: 'center' },
  vacio: { ...tipo.cuerpo, color: colores.textoSecundario, textAlign: 'center', marginTop: espacio.l },
  // Burbujas: esquinas de tarjeta, con la esquina de origen recortada a la de la tablilla (de quién viene el mensaje).
  burbuja: { maxWidth: '82%', borderRadius: radio.tarjeta, paddingHorizontal: espacio.m, paddingVertical: espacio.s },
  propia: { alignSelf: 'flex-end', backgroundColor: colores.primarioClaro, borderBottomRightRadius: radio.tablilla },
  ajena: {
    alignSelf: 'flex-start', backgroundColor: colores.fondo, borderWidth: grosor.fino, borderColor: colores.divisor,
    borderBottomLeftRadius: radio.tablilla,
  },
  burbujaTexto: { ...tipo.cuerpo },
  burbujaPie: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espacio.xs, marginTop: espacio.xxs },
  burbujaHora: { ...tipo.pequeno },
  burbujaError: { color: colores.errorTexto },
  redactar: {
    flexDirection: 'row', alignItems: 'flex-end', gap: espacio.s, padding: espacio.s, backgroundColor: colores.fondo,
    borderTopWidth: grosor.fino, borderTopColor: colores.divisor, ...elevacion.barra,
  },
  campoCaja: { flex: 1, minWidth: 0 },
  campo: {
    ...tipo.cuerpo, minHeight: toque.boton, maxHeight: medida.entradaChatMax, textAlignVertical: 'top', borderWidth: grosor.control, borderColor: colores.borde,
    borderRadius: radio.control, paddingHorizontal: espacio.m, paddingVertical: espacio.s, backgroundColor: colores.fondo,
  },
  contador: { ...tipo.pequeno, marginTop: espacio.xxs },
  contadorError: { ...tipo.pequenoFuerte, color: colores.error },
  enviar: {
    width: toque.boton, height: toque.boton, borderRadius: radio.pastilla, backgroundColor: colores.primario,
    alignItems: 'center', justifyContent: 'center',
  },
  enviarInactivo: { backgroundColor: colores.deshabilitado },
  presionado: { opacity: movimiento.opacidadPresionado },
  cerrado: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espacio.s, padding: espacio.m,
    backgroundColor: colores.fondo, borderTopWidth: grosor.fino, borderTopColor: colores.divisor,
  },
  cerradoTexto: { ...tipo.cuerpo, color: colores.textoSecundario, textAlign: 'center', flexShrink: 1 },
});
