import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BotonGrande } from './BotonGrande';
import { Aviso } from './Aviso';
import { useSesion } from '../sesion/SesionContext';
import { mensajeDeError } from '../validacion/cuenta';
import { TituloPantalla } from './TituloPantalla';
import { marco } from '../tema/pantalla';
import { espacio, tipo } from '../tema/tema';

/**
 * CU-20 A3 · Nuevo aviso de privacidad: se pide la nueva autorización en el siguiente inicio de sesión.
 * Sin aceptarla, la persona puede cerrar sesión (Ley 1581: la autorización es previa y expresa).
 */
export function AvisoPrivacidadNuevo() {
  const { requiereAutorizacion, versionAviso, aceptarAviso, cerrarSesion } = useSesion();
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  if (!requiereAutorizacion) return null;

  async function aceptar() {
    setEnviando(true);
    try {
      await aceptarAviso();
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={() => {}}>
      <SafeAreaView style={marco.pantalla}>
        <ScrollView contentContainerStyle={marco.formulario}>
          <TituloPantalla icono="privacidad" titulo="Actualizamos el aviso de privacidad" subtitulo={`Versión ${versionAviso}`} />
          <Text style={styles.texto}>
            Seguimos usando sus datos solo para identificarlo en sus pedidos, iniciar sesión y mostrarle productos cerca de
            usted. Puede consultarlos, corregirlos o pedir que se borren en «Mi cuenta», sección «Privacidad y datos».
          </Text>
          {error ? <Aviso mensaje={error} /> : null}
          <BotonGrande titulo={enviando ? 'Guardando…' : 'Acepto el tratamiento de mis datos'} icono="aceptar" onPress={aceptar} deshabilitado={enviando} />
          <BotonGrande titulo="No acepto, cerrar sesión" icono="salir" variante="secundario" onPress={cerrarSesion} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  texto: { ...tipo.cuerpo, marginBottom: espacio.l },
});
