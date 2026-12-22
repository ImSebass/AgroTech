import { ZonaTeclado } from '../../componentes/ZonaTeclado';
import { OrigenPortada } from '../../componentes/OrigenPortada';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { BotonGrande } from '../../componentes/BotonGrande';
import { CampoTexto } from '../../componentes/CampoTexto';
import { Opciones } from '../../componentes/Opciones';
import { Aviso } from '../../componentes/Aviso';
import { EtiquetaEstado } from '../../componentes/EtiquetaEstado';
import { Icono } from '../../componentes/Icono';
import { FotoConRespaldo } from '../../componentes/FotoConRespaldo';
import { Estrellas } from '../../componentes/Calificacion';
import { ESTADOS_REPORTE } from '../../componentes/PantallaMisReportes';
import { api } from '../../api/cliente';
import { fechaCorta } from '../../componentes/TarjetaPedido';
import { formatoPesos, textoDeCodigo } from '../../utilidades/formato';
import { mensajeDeError } from '../../validacion/cuenta';
import { marco } from '../../tema/pantalla';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../../tema/tema';

const DECISIONES = {
  DESESTIMAR: { texto: 'Desestimar', icono: 'desestimar', resultado: 'Reporte desestimado' },
  OCULTAR: { texto: 'Ocultar contenido', icono: 'ocultar', resultado: 'Contenido ocultado' },
  SUSPENDER: { texto: 'Suspender cuenta', icono: 'suspender', resultado: 'Cuenta suspendida' },
};
/** Resultado de un reporte ya decidido, en palabras (AT-08-001, ERR-40: sin el código de la API en mayúsculas). */
export const textoResultado = ({ decision, resolucion }) => {
  const titulo = (DECISIONES[decision] && DECISIONES[decision].resultado) || textoDeCodigo(decision);
  return resolucion ? `${titulo}. ${resolucion}` : titulo;
};

/**
 * CU-18 pasos 2-3 · Revisar un reporte: contenido, historial del usuario reportado y del reportante;
 * decidir desestimar (A1: marcar malintencionado), ocultar o suspender (A2: confirmar si hay pedidos en curso).
 * Orden de lectura: qué se reportó → quiénes → decisión, para decidir con la evidencia a la vista.
 */
export default function RevisarReporte() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [d, setD] = useState(null);
  const [decision, setDecision] = useState(null);
  const [resolucion, setResolucion] = useState('');
  const [malintencionado, setMalintencionado] = useState('no');
  const [confirmacion, setConfirmacion] = useState(null);
  const [errores, setErrores] = useState({});
  const [aviso, setAviso] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useFocusEffect(useCallback(() => {
    api.admin.reporte(id).then(setD).catch((err) => setAviso({ tipo: 'error', mensaje: mensajeDeError(err) }));
  }, [id]));

  if (!d) return <View style={marco.centro}>{aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} /> : <ActivityIndicator size="large" color={colores.primario} />}</View>;

  const { reporte, contenido, reportado, reportante } = d;
  const abierto = ['PENDIENTE', 'EN_REVISION'].includes(reporte.estado);
  const estado = ESTADOS_REPORTE[reporte.estado] || ESTADOS_REPORTE.PENDIENTE;

  async function resolver(confirmar = false) {
    const e = {};
    if (!decision) e.decision = 'Elija una decisión.';
    if (resolucion.trim().length < 5) e.resolucion = 'Explique la decisión (mínimo 5 caracteres). El usuario la verá.';
    setErrores(e);
    setAviso(null);
    if (Object.keys(e).length) return;
    setEnviando(true);
    try {
      const r = await api.admin.resolver(id, { decision, resolucion: resolucion.trim(), malintencionado: decision === 'DESESTIMAR' && malintencionado === 'si', confirmar });
      setConfirmacion(null);
      setD((x) => ({ ...x, reporte: r.reporte }));
      setAviso({ tipo: 'exito', mensaje: `Decisión registrada en la bitácora.${r.reportesCerrados > 1 ? ` Se cerraron ${r.reportesCerrados} reportes del mismo contenido.` : ''}${r.pedidosCancelados ? ` Se cancelaron ${r.pedidosCancelados} pedido(s) en curso.` : ''} Se avisó a los involucrados.` });
    } catch (err) {
      if (err.codigo === 'REQUIERE_CONFIRMACION') setConfirmacion(err.message);
      else setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <ZonaTeclado>
      <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" style={marco.pantallaSuperficie} contentContainerStyle={marco.contenido}>
        {aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} testID="aviso-reporte-admin" /> : null}

        <View style={styles.cabecera}>
          <View style={styles.cabeceraIcono}>
            <Icono nombre="reportar" tamano={tamanoIcono.l} color={colores.errorTexto} />
          </View>
          <View style={styles.cabeceraTexto}>
            <Text style={styles.titulo} accessibilityRole="header">{reporte.motivoTexto}</Text>
            <View style={styles.fila}>
              <EtiquetaEstado tipo={estado.tipo} icono={estado.icono} texto={estado.texto} />
              <EtiquetaEstado tipo="neutro" icono="calendario" texto={fechaCorta(reporte.fecha)} />
            </View>
          </View>
        </View>
        {reporte.descripcion ? (
          <View style={styles.cita}>
            <Text style={styles.citaTexto}>“{reporte.descripcion}”</Text>
            <Text style={styles.citaAutor}>Palabras del reportante</Text>
          </View>
        ) : null}

        <Seccion icono="documento" titulo="Contenido reportado">
          {!contenido ? <Text style={styles.dato}>El contenido ya no existe.</Text> : null}
          {contenido && contenido.tipo === 'PRODUCTO' ? (
            <View style={styles.filaContenido} testID="contenido-producto">
              <FotoConRespaldo
                uri={contenido.miniaturaUrl} style={styles.foto} accessibilityLabel={`Foto de ${contenido.nombre}`} testID="foto-reporte"
                respaldo={<View style={[styles.foto, styles.sinFoto]} testID="foto-reporte-respaldo"><Icono nombre="producto" tamano={tamanoIcono.xl} color={colores.textoSecundario} /></View>}
              />
              <OrigenPortada origen={contenido.origenFoto} />
              <View style={styles.flexible}>
                <Text style={styles.datoFuerte}>{contenido.nombre}</Text>
                <Text style={styles.dato}>{formatoPesos(contenido.precio)} por {contenido.unidad}</Text>
                <Text style={styles.dato}>{contenido.municipio}, publicación {contenido.estado.toLowerCase()}</Text>
                {contenido.descripcion ? <Text style={styles.dato}>{contenido.descripcion}</Text> : null}
              </View>
            </View>
          ) : null}
          {contenido && contenido.tipo === 'CALIFICACION' ? (
            <View style={styles.bloque}>
              <Estrellas promedio={contenido.puntuacion} />
              <Text style={styles.dato}>“{contenido.comentario || '(sin texto)'}”{contenido.oculta ? ', oculto' : ''}</Text>
            </View>
          ) : null}
          {contenido && contenido.tipo === 'PEDIDO' ? (
            <Text style={styles.dato}>Pedido N.º {contenido.id.slice(0, 8).toUpperCase()}, {contenido.estado.toLowerCase()}, {formatoPesos(contenido.total)}{contenido.motivoCancelacion ? `. ${contenido.motivoCancelacion}` : ''}</Text>
          ) : null}
        </Seccion>

        <View style={styles.personas}>
          {reportado ? (
            <Seccion icono="perfil" titulo="Usuario reportado" nombre={`${reportado.nombres} ${reportado.apellidos}`}>
              <Historial u={reportado} />
              <BotonGrande titulo="Ver usuario" icono="siguiente" variante="secundario" compacto onPress={() => router.push(`/administrador/usuario/${reportado.id}`)} />
            </Seccion>
          ) : null}
          <Seccion icono="reportar" titulo="Reportante" nombre={`${reportante.nombres} ${reportante.apellidos}`}>
            <Text style={styles.dato}>Reportes hechos: {reportante.historial.reportesHechos}</Text>
            <Text style={styles.dato}>Malintencionados: {reportante.historial.reportesMalintencionados}</Text>
          </Seccion>
        </View>

        {abierto ? (
          <View style={styles.decision}>
            <Text style={styles.decisionTitulo} accessibilityRole="header">Decisión</Text>
            <Opciones opciones={d.decisionesPosibles.map((x) => ({ valor: x, ...DECISIONES[x] }))} valor={decision} onCambiar={setDecision} error={errores.decision} />
            {decision === 'DESESTIMAR' ? (
              <Opciones etiqueta="¿El reporte fue malintencionado?" opciones={[{ valor: 'no', texto: 'No' }, { valor: 'si', texto: 'Sí, advertir al reportante' }]} valor={malintencionado} onCambiar={setMalintencionado} />
            ) : null}
            <CampoTexto etiqueta="Explicación para los usuarios" value={resolucion} onChangeText={setResolucion} error={errores.resolucion} multiline maxLength={300} />
            {confirmacion ? (
              <Aviso mensaje={confirmacion} testID="confirmar-suspension">
                <BotonGrande titulo="Confirmar suspensión" icono="suspender" variante="peligro" onPress={() => resolver(true)} deshabilitado={enviando} />
                <BotonGrande titulo="Volver" variante="secundario" onPress={() => setConfirmacion(null)} />
              </Aviso>
            ) : (
              <BotonGrande titulo={enviando ? 'Guardando…' : 'Registrar decisión'} icono="aceptar" onPress={() => resolver(false)} deshabilitado={enviando} />
            )}
          </View>
        ) : (
          <Seccion icono="aprobado" titulo="Resultado">
            <Text style={styles.dato} testID="resultado-reporte">{textoResultado(reporte)}</Text>
          </Seccion>
        )}
      </ScrollView>
    </ZonaTeclado>
  );
}

function Historial({ u }) {
  const h = u.historial;
  return (
    <View style={styles.bloque}>
      <View style={styles.fila}>
        <EtiquetaEstado tipo="neutro" icono={u.rol === 'PRODUCTOR' ? 'productor' : 'carrito'} texto={u.rol === 'PRODUCTOR' ? 'Productor' : 'Consumidor'} />
        {u.verificado ? <EtiquetaEstado tipo="exito" icono="verificado" texto="Verificado" /> : null}
        {u.estado !== 'ACTIVA' ? <EtiquetaEstado tipo="error" icono="suspender" texto={`Cuenta ${u.estado.toLowerCase()}`} /> : null}
      </View>
      <Text style={styles.dato}>{u.municipio}, desde {fechaCorta(u.fechaRegistro)}</Text>
      <Text style={styles.dato}>Reportes recibidos: {h.reportesRecibidos} (confirmados {h.reportesConfirmados})</Text>
      <Text style={styles.dato}>Pedidos: {h.pedidosEntregados} entregados, {h.pedidosCancelados} cancelados, {h.pedidosEnCurso} en curso</Text>
      {h.calificacion ? <Estrellas promedio={h.calificacion.promedio} total={h.calificacion.total} /> : null}
    </View>
  );
}

function Seccion({ icono, titulo, nombre, children }) {
  return (
    <View style={styles.seccion}>
      <View style={styles.seccionCabeza}>
        <Icono nombre={icono} tamano={tamanoIcono.m} color={colores.textoSecundario} />
        <Text style={styles.seccionTitulo} accessibilityRole="header">{titulo}</Text>
      </View>
      {nombre ? <Text style={styles.nombre}>{nombre}</Text> : null}
      {children}
    </View>
  );
}

const tarjeta = {
  backgroundColor: colores.fondo, borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor, padding: espacio.m,
};

const styles = StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: espacio.m },
  cabeceraIcono: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla, backgroundColor: colores.errorClaro,
    alignItems: 'center', justifyContent: 'center',
  },
  cabeceraTexto: { flex: 1, gap: espacio.xxs },
  titulo: { ...tipo.titulo },
  fila: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espacio.s },
  cita: { borderLeftWidth: grosor.franja, borderLeftColor: colores.maiz, backgroundColor: colores.maizClaro, borderRadius: radio.control, padding: espacio.m },
  citaTexto: { ...tipo.cuerpo, fontStyle: 'italic' },
  citaAutor: { ...tipo.pequeno, marginTop: espacio.xxs },
  // En pantalla ancha, reportado y reportante van lado a lado; en teléfono (o con letra grande) se apilan y se encogen.
  seccion: { ...tarjeta, flexGrow: 1, flexShrink: 1, flexBasis: medida.anchoEstrecho, minWidth: 0, gap: espacio.xs },
  seccionCabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
  seccionTitulo: { ...tipo.pequenoFuerte, color: colores.textoSecundario, flex: 1 },
  nombre: { ...tipo.titulo },
  personas: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.m },
  filaContenido: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.m },
  flexible: { flexGrow: 1, flexShrink: 1, flexBasis: medida.columnaTexto, minWidth: 0, gap: espacio.xxs },
  bloque: { gap: espacio.xxs },
  foto: { width: medida.fotoMediana, height: medida.fotoMediana, borderRadius: radio.control },
  sinFoto: { backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center' },
  dato: { ...tipo.pequeno, color: colores.texto },
  datoFuerte: { ...tipo.cuerpoFuerte },
  decision: {
    ...tarjeta, borderWidth: grosor.control, borderColor: colores.primario, gap: espacio.s,
  },
  decisionTitulo: { ...tipo.titulo },
});
