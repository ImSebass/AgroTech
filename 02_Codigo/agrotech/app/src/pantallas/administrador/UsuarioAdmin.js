import { ZonaTeclado } from '../../componentes/ZonaTeclado';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { BotonGrande } from '../../componentes/BotonGrande';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Aviso } from '../../componentes/Aviso';
import { EtiquetaEstado } from '../../componentes/EtiquetaEstado';
import { Icono } from '../../componentes/Icono';
import { api } from '../../api/cliente';
import { fechaCorta } from '../../componentes/TarjetaPedido';
import { mensajeDeError } from '../../validacion/cuenta';
import { cantidadDePedidos, iniciales } from '../../utilidades/formato';
import { marco, partible } from '../../tema/pantalla';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../../tema/tema';

/**
 * CU-18 paso 4 y A2: verificar al productor, suspender (con confirmación si hay pedidos en curso) o reactivar.
 * Ficha: identidad y estado arriba, el historial que justifica la decisión en medio y las medidas al final.
 */
export default function UsuarioAdmin() {
  const { id } = useLocalSearchParams();
  const [d, setD] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [suspendiendo, setSuspendiendo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [confirmacion, setConfirmacion] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(() => {
    api.admin.usuario(id).then(setD).catch((err) => setAviso({ tipo: 'error', mensaje: mensajeDeError(err) }));
  }, [id]);
  useFocusEffect(cargar);

  async function hacer(fn, ok) {
    setOcupado(true);
    setAviso(null);
    try {
      const r = await fn();
      setD((x) => ({ ...x, usuario: r.usuario }));
      setAviso({ tipo: 'exito', mensaje: ok(r) });
      setSuspendiendo(false);
      setConfirmacion(null);
    } catch (err) {
      if (err.codigo === 'REQUIERE_CONFIRMACION') setConfirmacion(err.message);
      else setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
    } finally {
      setOcupado(false);
    }
  }
  const suspender = (confirmar) => {
    if (motivo.trim().length < 5) { setAviso({ tipo: 'error', mensaje: 'Escriba el motivo de la suspensión (mínimo 5 caracteres).' }); return; }
    hacer(() => api.admin.suspender(id, motivo.trim(), confirmar), (r) => `Cuenta suspendida y sesión cerrada.${r.pedidosCancelados ? ` Se cancelaron ${r.pedidosCancelados} pedido(s) en curso y se avisó a la otra parte.` : ''}`);
  };

  if (!d) return <View style={marco.centro}>{aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} /> : <ActivityIndicator size="large" color={colores.primario} />}</View>;
  const u = d.usuario;
  const h = u.historial;
  const nombre = `${u.nombres} ${u.apellidos}`;
  const activa = u.estado === 'ACTIVA';

  return (
    <ZonaTeclado>
      <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" style={marco.pantallaSuperficie} contentContainerStyle={marco.contenido}>
        {aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} testID="aviso-usuario-admin" /> : null}

        <View style={styles.ficha}>
          <View style={[styles.avatar, !activa && styles.avatarSuspendido]}>
            <Text style={[styles.iniciales, !activa && styles.inicialesSuspendido]}>{iniciales(nombre)}</Text>
          </View>
          <View style={styles.fichaTexto}>
            <Text style={styles.titulo} accessibilityRole="header">{nombre}</Text>
            <View style={styles.etiquetas}>
              <EtiquetaEstado tipo="neutro" icono={u.rol === 'PRODUCTOR' ? 'productor' : 'carrito'} texto={u.rol === 'PRODUCTOR' ? 'Productor' : 'Consumidor'} />
              {u.verificado ? <EtiquetaEstado tipo="exito" icono="verificado" texto="Verificado" testID="sello-verificado" /> : null}
            </View>
          </View>
        </View>

        <View style={[styles.estado, !activa && styles.estadoSuspendida]} testID="estado-cuenta" accessible>
          <Icono nombre={activa ? 'aprobado' : 'suspender'} tamano={tamanoIcono.m} color={activa ? colores.enLineaTexto : colores.errorTexto} />
          <Text style={[styles.estadoTexto, !activa && styles.estadoTextoSuspendida]}>Cuenta {u.estado.toLowerCase()}{u.motivoEstado ? `: ${u.motivoEstado}` : ''}</Text>
        </View>

        <View style={styles.caja}>
          <Text style={styles.subtitulo}>Contacto</Text>
          <Dato icono="lugar" texto={u.municipio} />
          <Dato icono="correo" texto={u.correo} />
          <Dato icono="telefono" texto={u.telefono} />
          <Dato icono="calendario" texto={`Registrado el ${fechaCorta(u.fechaRegistro)}`} />
        </View>

        <View style={styles.caja}>
          <Text style={styles.subtitulo}>Historial</Text>
          <View style={styles.cifras}>
            <Cifra valor={h.pedidosEntregados} etiqueta="entregados" singular="entregado" />
            <Cifra valor={h.pedidosCancelados} etiqueta="cancelados" singular="cancelado" />
            <Cifra valor={h.pedidosEnCurso} etiqueta="en curso" singular="en curso" />
          </View>
          <Text style={styles.dato}>Reportes recibidos: {h.reportesRecibidos} (confirmados {h.reportesConfirmados}). Reportes hechos: {h.reportesHechos}.</Text>
          {h.calificacion ? (
            <View style={styles.datoFila}>
              <Icono nombre="estrella" tamano={tamanoIcono.s} color={colores.estrella} />
              <Text style={styles.dato}>Calificación {String(h.calificacion.promedio).replace('.', ',')} de 5 ({h.calificacion.total})</Text>
            </View>
          ) : null}
          {d.reportesRecibidos.map((r) => (
            <View key={r.id} style={styles.datoFila}>
              <Icono nombre="reportar" tamano={tamanoIcono.s} color={colores.textoSecundario} />
              <Text style={styles.dato}>{fechaCorta(r.fecha)}: {r.motivoTexto}, {r.estado.toLowerCase()}</Text>
            </View>
          ))}
        </View>

        <View style={styles.caja}>
          <Text style={styles.subtitulo}>Medidas</Text>
          {u.rol === 'PRODUCTOR' && activa ? (
            <BotonGrande
              titulo={u.verificado ? 'Quitar verificación' : 'Marcar como productor verificado'}
              icono={u.verificado ? 'cancelado' : 'verificado'}
              variante={u.verificado ? 'secundario' : 'primario'}
              onPress={() => hacer(() => api.admin.verificar(id, !u.verificado), (r) => (r.usuario.verificado ? 'Productor verificado. Sus publicaciones muestran el sello.' : 'Se quitó la verificación.'))}
              deshabilitado={ocupado}
            />
          ) : null}

          {u.estado === 'SUSPENDIDA' ? (
            <BotonGrande titulo="Reactivar cuenta" icono="reactivar" onPress={() => hacer(() => api.admin.reactivar(id), () => 'Cuenta reactivada. Se avisó al usuario.')} deshabilitado={ocupado} />
          ) : suspendiendo ? (
            <View style={styles.peligro}>
              <CampoTexto etiqueta="Motivo de la suspensión" value={motivo} onChangeText={setMotivo} maxLength={200} />
              {confirmacion ? (
                <Aviso mensaje={confirmacion} testID="confirmar-suspension">
                  <BotonGrande titulo="Confirmar suspensión" icono="suspender" variante="peligro" onPress={() => suspender(true)} deshabilitado={ocupado} />
                </Aviso>
              ) : <BotonGrande titulo="Suspender" icono="suspender" variante="peligro" onPress={() => suspender(false)} deshabilitado={ocupado} />}
              <BotonGrande titulo="Cancelar" variante="secundario" onPress={() => { setSuspendiendo(false); setConfirmacion(null); }} />
            </View>
          ) : (
            <BotonGrande titulo="Suspender cuenta" icono="suspender" variante="secundario" onPress={() => setSuspendiendo(true)} deshabilitado={ocupado} />
          )}
        </View>
      </ScrollView>
    </ZonaTeclado>
  );
}

function Dato({ icono, texto }) {
  return (
    <View style={styles.datoFila}>
      <Icono nombre={icono} tamano={tamanoIcono.s} color={colores.textoSecundario} />
      <Text style={styles.dato}>{texto}</Text>
    </View>
  );
}

// ERR-47: concordancia de número en la etiqueta accesible («1 pedido entregado», «3 pedidos entregados»).
function Cifra({ valor, etiqueta, singular }) {
  return (
    <View style={styles.cifra} accessible accessibilityLabel={cantidadDePedidos(valor, etiqueta, singular)}>
      <Text style={styles.cifraValor}>{valor}</Text>
      <Text style={styles.cifraEtiqueta}>{etiqueta}</Text>
    </View>
  );
}

const tarjeta = {
  backgroundColor: colores.fondo, borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor, padding: espacio.m,
};

const styles = StyleSheet.create({
  // Con letra grande el nombre y las etiquetas pasan debajo del avatar (flexWrap) en vez de salirse por el lado.
  ficha: { ...tarjeta, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.m },
  fichaTexto: { flexGrow: 1, flexShrink: 1, flexBasis: medida.columnaTexto, minWidth: 0, gap: espacio.xxs },
  avatar: {
    width: medida.avatarGrande, height: medida.avatarGrande, borderRadius: radio.pastilla, backgroundColor: colores.primario,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarSuspendido: { backgroundColor: colores.deshabilitado },
  iniciales: { ...tipo.grande, color: colores.textoSobrePrimario },
  inicialesSuspendido: { color: colores.deshabilitadoTexto },
  titulo: { ...tipo.titulo },
  etiquetas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espacio.s },
  estado: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.s, backgroundColor: colores.enLinea, borderRadius: radio.control,
    padding: espacio.m,
  },
  estadoSuspendida: { backgroundColor: colores.errorClaro, borderLeftWidth: grosor.franja, borderLeftColor: colores.error },
  estadoTexto: { ...tipo.cuerpoFuerte, color: colores.enLineaTexto, flex: 1 },
  estadoTextoSuspendida: { color: colores.errorTexto },
  caja: { ...tarjeta, gap: espacio.s },
  subtitulo: { ...tipo.titulo },
  datoFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
  dato: { ...tipo.pequeno, color: colores.texto, flex: 1, minWidth: 0, ...partible },
  cifras: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  cifra: { flexGrow: 1, flexBasis: medida.fotoMiniatura, backgroundColor: colores.superficie, borderRadius: radio.control, padding: espacio.s },
  cifraValor: { ...tipo.grande, color: colores.primarioOscuro },
  cifraEtiqueta: { ...tipo.pequeno },
  peligro: {
    borderWidth: grosor.control, borderColor: colores.error, backgroundColor: colores.errorClaro, borderRadius: radio.control,
    padding: espacio.m, gap: espacio.s,
  },
});
