import { StyleSheet, Text, View } from 'react-native';
import { Icono } from './Icono';
import { colores, espacio, grosor, radio, tamanoIcono, tipo } from '../tema/tema';

const TIPOS = {
  error: { fondo: colores.errorClaro, borde: colores.error, texto: colores.errorTexto, icono: 'alerta' },
  info: { fondo: colores.primarioClaro, borde: colores.primario, texto: colores.primarioOscuro, icono: 'info' },
  exito: { fondo: colores.primarioClaro, borde: colores.primario, texto: colores.primarioOscuro, icono: 'aprobado' },
  sinSenal: { fondo: colores.sinSenal, borde: colores.sinSenalTexto, texto: colores.sinSenalTexto, icono: 'sinSenal' },
};

/**
 * Mensaje destacado con icono y texto (nunca solo color). Los lectores de pantalla lo anuncian.
 * Tipos: error, info, exito y sinSenal. Una franja lateral marca el tipo; el resto del borde es fino.
 */
export function Aviso({ tipo: clase = 'error', mensaje, children, testID }) {
  const t = TIPOS[clase] || TIPOS.error;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      testID={testID}
      style={[styles.caja, { backgroundColor: t.fondo, borderColor: t.borde }]}
    >
      <Icono nombre={t.icono} tamano={tamanoIcono.m} color={t.texto} style={styles.icono} />
      <View style={styles.cuerpo}>
        <Text style={[styles.texto, { color: t.texto }]}>{mensaje}</Text>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: {
    flexDirection: 'row', gap: espacio.s, borderWidth: grosor.fino, borderLeftWidth: grosor.franja, borderRadius: radio.control,
    padding: espacio.m, marginBottom: espacio.m,
  },
  icono: { marginTop: espacio.xxs },
  cuerpo: { flex: 1 },
  texto: { ...tipo.cuerpoFuerte },
});
