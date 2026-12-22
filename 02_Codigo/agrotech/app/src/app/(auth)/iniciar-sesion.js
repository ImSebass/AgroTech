import { useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CampoTexto } from '../../componentes/CampoTexto';
import { BotonGrande } from '../../componentes/BotonGrande';
import { Aviso } from '../../componentes/Aviso';
import { TituloPantalla } from '../../componentes/TituloPantalla';
import { useSesion } from '../../sesion/SesionContext';
import { useConexion } from '../../hooks/useConexion';
import { mensajeDeError, validarInicio } from '../../validacion/cuenta';
import { comportamientoTeclado, marco } from '../../tema/pantalla';
import { colores, espacio, grosor, tipo } from '../../tema/tema';

/**
 * CU-21 · Iniciar sesión (wireframe de acceso).
 * Correo o celular + contraseña. Mensaje genérico ante credenciales inválidas (A1),
 * aviso de bloqueo con la hora de desbloqueo y aviso sin señal sin borrar lo escrito (A4).
 * Jerarquía: ingresar es la acción principal; «¿Olvidó su contraseña?» la acompaña; crear cuenta va aparte.
 */
export default function IniciarSesion() {
  const router = useRouter();
  const { iniciarSesion } = useSesion();
  const { enLinea } = useConexion();
  const claveRef = useRef(null);

  const [identificador, setIdentificador] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function ingresar() {
    const e = validarInicio({ identificador, contrasena });
    setErrores(e);
    setErrorGeneral(null);
    if (Object.keys(e).length) return;
    setEnviando(true);
    try {
      await iniciarSesion(identificador.trim(), contrasena);
      // La navegación cambia sola: el guard del rol muestra su pantalla principal.
    } catch (err) {
      setErrorGeneral(mensajeDeError(err));
      if (err.codigo === 'CREDENCIALES_INVALIDAS') setContrasena('');
      setEnviando(false);
    }
  }

  return (
    <KeyboardAvoidingView style={marco.pantalla} behavior={comportamientoTeclado}>
      <ScrollView contentContainerStyle={marco.formulario} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        <TituloPantalla icono="candado" titulo="Ingrese a su cuenta" subtitulo="Con el correo o el celular con que se registró." />

        {!enLinea ? <Aviso tipo="sinSenal" mensaje="Sin señal. Necesita conexión para iniciar sesión." /> : null}
        {errorGeneral ? <Aviso mensaje={errorGeneral} testID="error-sesion" /> : null}

        <CampoTexto
          etiqueta="Correo o celular"
          value={identificador}
          onChangeText={setIdentificador}
          error={errores.identificador}
          placeholder="Ej.: 310 555 1234"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          keyboardType="email-address"
          returnKeyType="next"
          onSubmitEditing={() => claveRef.current && claveRef.current.focus()}
        />
        <CampoTexto
          ref={claveRef}
          etiqueta="Contraseña"
          value={contrasena}
          onChangeText={setContrasena}
          error={errores.contrasena}
          secreto
          autoCapitalize="none"
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={ingresar}
        />

        <BotonGrande
          titulo={enviando ? 'Ingresando…' : 'Ingresar'}
          onPress={ingresar}
          deshabilitado={enviando || !enLinea}
        />
        <BotonGrande titulo="¿Olvidó su contraseña?" variante="secundario" onPress={() => router.push('/recuperar')} />
        <View style={styles.otra}>
          <Text style={styles.separador}>¿Todavía no tiene cuenta?</Text>
          <BotonGrande titulo="Crear cuenta" variante="secundario" onPress={() => router.replace('/registro')} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  // Crear cuenta queda separado por una línea: es otra tarea, no una alternativa de ingresar.
  otra: { marginTop: espacio.l, paddingTop: espacio.l, borderTopWidth: grosor.fino, borderTopColor: colores.divisor },
  separador: { ...tipo.cuerpo, color: colores.textoSecundario, textAlign: 'center', marginBottom: espacio.xs },
});
