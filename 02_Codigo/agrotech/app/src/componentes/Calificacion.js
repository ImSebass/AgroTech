import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BotonGrande } from './BotonGrande';
import { CampoTexto } from './CampoTexto';
import { Aviso } from './Aviso';
import { api } from '../api/cliente';
import { useConexion } from '../hooks/useConexion';
import { useSincronizacion } from '../sync/SincronizacionContext';
import { mensajeDeError } from '../validacion/cuenta';
import { Icono } from './Icono';
import { colores, espacio, grosor, radio, tamanoIcono, texto, tipo, toque } from '../tema/tema';

const TEXTOS = ['', 'Muy malo', 'Malo', 'Regular', 'Bueno', 'Excelente'];
export const MAX_COMENTARIO = 300;

/** Cinco iconos para un promedio: llenas, una media si la fracción está entre 0,25 y 0,75, y vacías. */
export function iconosEstrellas(promedio) {
  const p = Math.max(0, Math.min(5, Number(promedio) || 0));
  let llenas = Math.floor(p);
  const fraccion = p - llenas;
  if (fraccion >= 0.75) llenas += 1;
  const media = fraccion >= 0.25 && fraccion < 0.75 ? 1 : 0;
  return [...Array(llenas).fill('estrella'), ...Array(media).fill('estrellaMedia'), ...Array(5 - llenas - media).fill('estrellaVacia')];
}

/**
 * Estrellas de solo lectura: cinco iconos y la cifra «4,5 (12)». El número siempre acompaña al símbolo (RNF-02).
 * La estrella llena va en ámbar tostado (3:1 como gráfico) y la vacía con el color del borde.
 */
export function Estrellas({ promedio, total, tamano = texto.base }) {
  const grande = tamano >= texto.grande;
  const cifra = `${promedio !== undefined && promedio !== null ? String(promedio).replace('.', ',') : ''}${total !== undefined ? ` (${total})` : ''}`.trim();
  return (
    <View
      style={styles.estrellas}
      accessible
      accessibilityRole="text"
      accessibilityLabel={total === 0 ? 'Sin calificaciones' : `${String(promedio).replace('.', ',')} de 5 estrellas${total !== undefined ? `, ${total} opiniones` : ''}`}
    >
      {iconosEstrellas(promedio).map((nombre, i) => (
        <Icono key={i} nombre={nombre} tamano={grande ? tamanoIcono.l : tamanoIcono.s} color={nombre === 'estrellaVacia' ? colores.estrellaVacia : colores.estrella} />
      ))}
      {cifra ? <Text style={[styles.cifra, grande && styles.cifraGrande]}>{cifra}</Text> : null}
    </View>
  );
}

/**
 * CU-06 · Calificar al productor (RF-06), dentro del pedido entregado.
 * Elegir estrellas es obligatorio; el comentario no. Sin señal se guarda y se sincroniza después (A3).
 * Con calificación (o en cola) se muestra en solo lectura (A2).
 */
export function CalificarPedido({ pedido, enCola, onCalificado }) {
  const { enLinea } = useConexion();
  const sync = useSincronizacion();
  const [puntuacion, setPuntuacion] = useState(0);
  const [comentario, setComentario] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const hecha = pedido.calificacion || (enCola && { puntuacion: enCola.payload.puntuacion, comentario: enCola.payload.comentario });
  if (hecha) {
    return (
      <View style={styles.caja} testID="calificacion-hecha">
        <Text style={styles.titulo}>Su calificación</Text>
        <Estrellas promedio={hecha.puntuacion} tamano={texto.grande} />
        {hecha.comentario ? <Text style={styles.comentario}>“{hecha.comentario}”</Text> : null}
        {enCola ? (
          <View style={styles.pendienteFila}>
            <Icono nombre="espera" tamano={tamanoIcono.s} color={colores.sinSenalTexto} />
            <Text style={styles.pendiente}>Se enviará cuando haya señal.</Text>
          </View>
        ) : <Text style={styles.nota}>¡Gracias! Ayuda a otros compradores.</Text>}
      </View>
    );
  }

  async function enviar() {
    if (!puntuacion) return setError('Toque las estrellas para calificar.');
    if (comentario.trim().length > MAX_COMENTARIO) return setError(`Máximo ${MAX_COMENTARIO} caracteres.`);
    setError(null);
    setEnviando(true);
    const datos = { puntuacion, ...(comentario.trim() ? { comentario: comentario.trim() } : {}) };
    try {
      if (!enLinea) {
        await sync.calificarDespues(pedido.id, datos);
      } else {
        try {
          await api.calificar(pedido.id, datos);
        } catch (err) {
          if (err.codigo !== 'SIN_CONEXION') throw err;
          await sync.calificarDespues(pedido.id, datos);
        }
      }
      onCalificado();
    } catch (err) {
      setError(mensajeDeError(err));
      if (err.codigo === 'YA_CALIFICADO') onCalificado();
    } finally {
      setEnviando(false);
    }
    return undefined;
  }

  return (
    <View style={styles.caja} testID="calificar">
      <Text style={styles.titulo}>¿Cómo le fue con {pedido.productor.nombre}?</Text>
      <View style={styles.fila} accessibilityRole="radiogroup" accessibilityLabel="Calificación">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityLabel={`${n} ${n === 1 ? 'estrella' : 'estrellas'}, ${TEXTOS[n]}`}
            accessibilityState={{ checked: puntuacion === n, selected: puntuacion === n }}
            onPress={() => { setPuntuacion(n); setError(null); }}
            style={styles.estrella}
            hitSlop={espacio.xs}
          >
            <Icono nombre={n <= puntuacion ? 'estrella' : 'estrellaVacia'} tamano={tamanoIcono.xl} color={n <= puntuacion ? colores.estrella : colores.estrellaVacia} />
          </Pressable>
        ))}
      </View>
      <Text style={styles.significado}>{puntuacion ? TEXTOS[puntuacion] : 'Toque una estrella'}</Text>
      <CampoTexto etiqueta="Comentario (opcional)" value={comentario} onChangeText={setComentario} multiline placeholder="Ej.: buena papa, llegó a tiempo" />
      {error ? <Aviso mensaje={error} testID="error-calificar" /> : null}
      <BotonGrande titulo={enviando ? 'Enviando…' : 'Enviar calificación'} onPress={enviar} deshabilitado={enviando} />
    </View>
  );
}

const styles = StyleSheet.create({
  estrellas: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espacio.xxs },
  cifra: { ...tipo.pequenoFuerte, marginLeft: espacio.xs },
  cifraGrande: { ...tipo.cuerpoFuerte },
  caja: {
    backgroundColor: colores.maizClaro, borderRadius: radio.tarjeta, padding: espacio.m, marginBottom: espacio.m, gap: espacio.xs,
    borderLeftWidth: grosor.franja, borderLeftColor: colores.maiz,
  },
  titulo: { ...tipo.titulo },
  fila: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginVertical: espacio.xs },
  estrella: { minWidth: toque.minimo, minHeight: toque.minimo, alignItems: 'center', justifyContent: 'center' },
  significado: { ...tipo.cuerpoFuerte, textAlign: 'center', marginBottom: espacio.s },
  comentario: { ...tipo.cuerpo, fontStyle: 'italic' },
  nota: { ...tipo.pequeno },
  pendienteFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  pendiente: { ...tipo.pequenoFuerte, color: colores.sinSenalTexto, flexShrink: 1 },
});
