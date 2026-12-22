import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { BotonGrande } from './BotonGrande';
import { CampoTexto } from './CampoTexto';
import { Opciones } from './Opciones';
import { Aviso } from './Aviso';
import { api } from '../api/cliente';
import { useConexion } from '../hooks/useConexion';
import { useSincronizacion } from '../sync/SincronizacionContext';
import { MOTIVOS_REPORTE } from '../datos/fase2';
import { mensajeDeError } from '../validacion/cuenta';
import { Icono } from './Icono';
import { TituloPantalla } from './TituloPantalla';
import { comportamientoTeclado, marco } from '../tema/pantalla';
import { colores, espacio, tamanoIcono, tipo } from '../tema/tema';

const QUE = { PRODUCTO: 'la publicación', CALIFICACION: 'el comentario', PEDIDO: 'el pedido' };

/**
 * CU-19 · Reportar contenido o incumplimiento (RF-19).
 * Parámetros: tipo (PRODUCTO | CALIFICACION | PEDIDO), id y titulo (lo que se reporta).
 * A1 reporte repetido → "ya está en trámite" · A2 «Otro» exige descripción · A3 sin señal se guarda y se envía al reconectar.
 */
export function PantallaReportar() {
  const { tipo, id, titulo } = useLocalSearchParams();
  const router = useRouter();
  const { enLinea } = useConexion();
  const sync = useSincronizacion();
  const [motivo, setMotivo] = useState(null);
  const [descripcion, setDescripcion] = useState('');
  const [errores, setErrores] = useState({});
  const [aviso, setAviso] = useState(null);
  const [hecho, setHecho] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const opciones = MOTIVOS_REPORTE.filter((m) => m.para.includes(tipo));

  async function enviar() {
    const e = {};
    if (!motivo) e.motivo = 'Elija un motivo.';
    if (motivo === 'OTRO' && descripcion.trim().length < 10) e.descripcion = 'Cuéntenos qué pasó (mínimo 10 caracteres).';
    setErrores(e);
    setAviso(null);
    if (Object.keys(e).length) return;
    const reporte = { tipoContenido: tipo, idContenido: id, motivo, descripcion: descripcion.trim() || undefined };
    setEnviando(true);
    try {
      if (!enLinea) throw Object.assign(new Error('sin señal'), { codigo: 'SIN_CONEXION' });
      await api.reportar(reporte);
      setHecho(true);
      setAviso({ tipo: 'exito', mensaje: 'Recibimos su reporte. La asociación lo revisará y le avisaremos el resultado.' });
    } catch (err) {
      if (err.codigo === 'SIN_CONEXION') {
        await sync.reporteDespues(Crypto.randomUUID(), reporte);
        setHecho(true);
        setAviso({ tipo: 'sinSenal', mensaje: 'Reporte guardado en el teléfono. Se enviará solo cuando vuelva la señal.' });
      } else if (err.codigo === 'REPORTE_EN_TRAMITE') {
        setHecho(true);
        setAviso({ tipo: 'info', mensaje: err.message });
      } else if (err.detalles && err.detalles.campos) {
        setErrores(err.detalles.campos);
      } else {
        setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <KeyboardAvoidingView style={marco.pantalla} behavior={comportamientoTeclado}>
      <ScrollView contentContainerStyle={marco.formulario} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        <TituloPantalla icono="reportar" titulo={`Reportar ${QUE[tipo] || 'contenido'}`} subtitulo={titulo || null} />
        {aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} testID="aviso-reporte" /> : null}
        {hecho ? (
          <BotonGrande titulo="Volver" icono="atras" onPress={() => router.back()} />
        ) : (
          <>
            <Opciones etiqueta="¿Qué pasó?" opciones={opciones} valor={motivo} onCambiar={setMotivo} error={errores.motivo} apilado />
            <CampoTexto
              etiqueta={motivo === 'OTRO' ? 'Cuéntenos qué pasó' : 'Detalles (opcional)'}
              value={descripcion}
              onChangeText={setDescripcion}
              error={errores.descripcion}
              multiline
              maxLength={500}
            />
            <View style={styles.ayuda}>
              <Icono nombre="candado" tamano={tamanoIcono.s} color={colores.textoSecundario} />
              <Text style={styles.ayudaTexto}>Su reporte es confidencial: la otra persona no sabe quién lo hizo.</Text>
            </View>
            <BotonGrande titulo={enviando ? 'Enviando…' : 'Enviar reporte'} icono="enviar" onPress={enviar} deshabilitado={enviando} />
            <BotonGrande titulo="Cancelar" variante="secundario" onPress={() => router.back()} />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  ayuda: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, marginBottom: espacio.m },
  ayudaTexto: { ...tipo.pequeno, flex: 1 },
});
