import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BotonGrande } from '../../componentes/BotonGrande';
import { Icono } from '../../componentes/Icono';
import { IndicadorConexion } from '../../componentes/IndicadorConexion';
import { API_URL, api } from '../../api/cliente';
import { diagnosticoServidor } from '../../api/servidor';
import { colores, espacio, grosor, inclinacionTablilla, medida, radio, tamanoIcono, tipo } from '../../tema/tema';

const PUNTOS = [
  { icono: 'productor', texto: 'El productor publica su cosecha con foto, precio y cantidad.' },
  { icono: 'carrito', texto: 'Usted elige, pide y acuerda la entrega por el chat.' },
  { icono: 'seguro', texto: 'Paga contra entrega o en línea, sin intermediarios.' },
];

/**
 * Bienvenida: punto de entrada sin sesión.
 * Marca en Bricolage sobre la tablilla de maíz (el elemento memorable del sistema), cómo funciona en tres líneas y dos
 * acciones: iniciar sesión (primaria) y crear cuenta.
 */
export default function Bienvenida() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.pantalla}>
      <ScrollView contentContainerStyle={styles.contenido}>
        <View style={styles.fila}>
          <IndicadorConexion />
        </View>
        <View style={styles.marcaBloque}>
          <View style={styles.sello}>
            <Icono nombre="brote" tamano={tamanoIcono.xl} color={colores.textoSobrePrimario} />
          </View>
          <Text style={styles.marca} accessibilityRole="header">AgroTech</Text>
          <View style={styles.tablilla}>
            <Text style={styles.lema}>Vende tu cosecha directo, sin intermediarios.</Text>
          </View>
        </View>

        <View style={styles.puntos}>
          {PUNTOS.map((p) => (
            <View key={p.icono} style={styles.punto}>
              <View style={styles.puntoIcono}><Icono nombre={p.icono} tamano={tamanoIcono.m} color={colores.primarioOscuro} /></View>
              <Text style={styles.puntoTexto}>{p.texto}</Text>
            </View>
          ))}
        </View>

        <View style={styles.acciones}>
          <BotonGrande titulo="Iniciar sesión" onPress={() => router.push('/iniciar-sesion')} />
          <BotonGrande titulo="Crear cuenta" variante="secundario" onPress={() => router.push('/registro')} />
        </View>

        {__DEV__ ? <EstadoServidor /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Solo en desarrollo: estado de la conexión con la API; se vuelve a comprobar cada 5 s hasta conectar. */
function EstadoServidor() {
  const [estado, setEstado] = useState('Servidor: comprobando…');
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let activo = true;
    let temporizador;
    api.salud()
      .then((datos) => activo && setEstado(diagnosticoServidor({ ok: true, datos }, API_URL)))
      .catch((error) => {
        if (!activo) return;
        setEstado(diagnosticoServidor({ ok: false, error }, API_URL));
        temporizador = setTimeout(() => setIntento((n) => n + 1), 5000);
      });
    return () => { activo = false; clearTimeout(temporizador); };
  }, [intento]);
  return (
    <Pressable onPress={() => setIntento((n) => n + 1)} accessibilityRole="button" accessibilityLabel="Comprobar el servidor de nuevo">
      <Text style={styles.servidor} testID="estado-servidor">{estado}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  contenido: { padding: espacio.l, paddingBottom: espacio.xl, gap: espacio.l, width: '100%', maxWidth: medida.contenidoMax / 2, alignSelf: 'center' },
  fila: { flexDirection: 'row', justifyContent: 'flex-end' },
  marcaBloque: { alignItems: 'center', gap: espacio.m, marginTop: espacio.l },
  sello: {
    width: medida.circuloVacio + espacio.l, height: medida.circuloVacio + espacio.l, borderRadius: radio.pastilla,
    backgroundColor: colores.primario, alignItems: 'center', justifyContent: 'center',
  },
  marca: { ...tipo.grande, color: colores.primario, textAlign: 'center', fontSize: tipo.precio.fontSize + espacio.s, lineHeight: tipo.precio.lineHeight + espacio.s },
  tablilla: {
    backgroundColor: colores.maiz, borderRadius: radio.tablilla, paddingHorizontal: espacio.m, paddingVertical: espacio.s,
    transform: [{ rotate: inclinacionTablilla }],
  },
  lema: { ...tipo.cuerpoFuerte, textAlign: 'center' },
  puntos: {
    gap: espacio.m, padding: espacio.m, backgroundColor: colores.superficie, borderRadius: radio.tarjeta,
    borderWidth: grosor.fino, borderColor: colores.divisor,
  },
  // Con letra grande el texto pasa debajo del icono en vez de cortar las palabras largas («intermediarios»).
  punto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.m },
  puntoIcono: {
    width: medida.avatar, height: medida.avatar, borderRadius: radio.pastilla, backgroundColor: colores.fondo,
    alignItems: 'center', justifyContent: 'center',
  },
  puntoTexto: { ...tipo.cuerpo, flexGrow: 1, flexShrink: 1, flexBasis: medida.columnaTexto, minWidth: 0 },
  acciones: { gap: espacio.xs },
  servidor: { ...tipo.pequeno, textAlign: 'center' },
});
