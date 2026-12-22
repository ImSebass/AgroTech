import { forwardRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colores, espacio, grosor, radio, tipo, toque } from '../tema/tema';

/**
 * Campo de formulario accesible (RNF-02): etiqueta visible arriba, alto de 56 dp,
 * texto de 18 y error en achiote debajo del campo (CU-01 A2).
 * Con `secreto` muestra el botón "Mostrar/Ocultar" para revisar la contraseña.
 */
export const CampoTexto = forwardRef(function CampoTexto(
  { etiqueta, error, ayuda, secreto = false, sufijo, compacto = false, style, testID, ...props },
  ref,
) {
  const [oculto, setOculto] = useState(true);
  const [enfocado, setEnfocado] = useState(false);
  return (
    <View style={[!compacto && styles.contenedor, style]}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <View style={[styles.caja, enfocado && styles.cajaEnfocada, error && styles.cajaError]}>
        <TextInput
          ref={ref}
          accessibilityLabel={etiqueta}
          accessibilityHint={error || ayuda}
          placeholderTextColor={colores.textoSecundario}
          secureTextEntry={secreto && oculto}
          style={styles.entrada}
          testID={testID}
          {...props}
          onFocus={(e) => { setEnfocado(true); props.onFocus?.(e); }}
          onBlur={(e) => { setEnfocado(false); props.onBlur?.(e); }}
        />
        {sufijo ? <Text style={styles.sufijo}>{sufijo}</Text> : null}
        {secreto ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={oculto ? 'Mostrar contraseña' : 'Ocultar contraseña'}
            onPress={() => setOculto(!oculto)}
            style={styles.mostrar}
          >
            <Text style={styles.mostrarTexto}>{oculto ? 'Mostrar' : 'Ocultar'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      {!error && ayuda ? <Text style={styles.ayuda}>{ayuda}</Text> : null}
    </View>
  );
});

export const estilosCampo = StyleSheet.create({
  caja: {
    minHeight: toque.boton,
    borderWidth: grosor.control,
    borderColor: colores.borde,
    borderRadius: radio.control,
    backgroundColor: colores.fondo,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cajaEnfocada: { borderColor: colores.primario },
  cajaError: { borderColor: colores.error },
});

const styles = StyleSheet.create({
  contenedor: { marginBottom: espacio.m },
  etiqueta: { ...tipo.cuerpoFuerte, marginBottom: espacio.xs },
  ...estilosCampo,
  // Sin interlínea: en Android desplaza el texto dentro del campo.
  entrada: { ...tipo.cuerpo, lineHeight: undefined, flex: 1, minWidth: 0, paddingHorizontal: espacio.m, minHeight: toque.boton },
  sufijo: { ...tipo.cuerpoFuerte, backgroundColor: colores.superficie, color: colores.textoSecundario,
    borderTopRightRadius: radio.control - grosor.control, borderBottomRightRadius: radio.control - grosor.control,
    paddingHorizontal: espacio.s, paddingVertical: espacio.s },
  mostrar: { minHeight: toque.minimo, minWidth: toque.minimo, justifyContent: 'center', paddingHorizontal: espacio.m },
  mostrarTexto: { ...tipo.pequenoFuerte, color: colores.primario },
  error: { ...tipo.pequenoFuerte, color: colores.error, marginTop: espacio.xs },
  ayuda: { ...tipo.pequeno, marginTop: espacio.xs },
});
