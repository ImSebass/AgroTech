import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Mosaico } from './Mosaico';
import { BotonGrande } from './BotonGrande';
import { Icono } from './Icono';
import { iniciales } from '../utilidades/formato';
import { api } from '../api/cliente';
import { useBase } from '../hooks/useBase';
import { useSesion } from '../sesion/SesionContext';
import { useTiempoReal } from '../tiempoReal/TiempoRealContext';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../tema/tema';

/**
 * «Mi cuenta»: perfil (CU-09), privacidad (CU-20), avisos (CU-16) y reportes (CU-19), a un toque cada uno.
 * Arriba, la tarjeta de identidad (iniciales, nombre, rol, correo y municipio); cerrar sesión queda al final, aparte.
 */
export function PantallaCuenta() {
  const router = useRouter();
  const base = useBase();
  const { usuario, cerrarSesion } = useSesion();
  const { versionNotificaciones } = useTiempoReal();
  const [sinLeer, setSinLeer] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- versionNotificaciones solo dispara la recarga
  useFocusEffect(useCallback(() => { api.notificaciones().then((r) => setSinLeer(r.sinLeer)).catch(() => {}); }, [versionNotificaciones]));
  const nombre = `${usuario.nombres} ${usuario.apellidos}`;
  const rol = usuario.rol === 'PRODUCTOR' ? 'Productor' : usuario.rol === 'ADMINISTRADOR' ? 'Administrador' : 'Consumidor';

  return (
    <ScrollView style={styles.pantalla} contentContainerStyle={styles.contenido}>
      <View style={styles.identidad}>
        <View style={styles.avatar}><Text style={styles.avatarTexto}>{iniciales(nombre)}</Text></View>
        <View style={styles.identidadTexto}>
          <Text style={styles.nombre} accessibilityRole="header">{nombre}</Text>
          <View style={styles.dato}>
            <Icono nombre={usuario.verificado ? 'verificado' : 'perfil'} tamano={tamanoIcono.s} color={colores.primario} />
            <Text style={styles.rol}>{rol}{usuario.verificado ? ', verificado' : ''}</Text>
          </View>
          <Text style={styles.sub}>{usuario.correo}</Text>
          {usuario.municipio ? <Text style={styles.sub}>{usuario.municipio}</Text> : null}
        </View>
      </View>
      <View style={styles.rejilla}>
        <Mosaico icono="perfil" titulo="Mi perfil" color={colores.mosaicos.publicar} onPress={() => router.push(`${base}/perfil`)} />
        <Mosaico icono={sinLeer ? 'avisosNuevos' : 'avisos'} titulo="Avisos" detalle={sinLeer ? `${sinLeer} sin leer` : null} alerta={sinLeer > 0} color={colores.mosaicos.pedidos} onPress={() => router.push(`${base}/avisos`)} />
        <Mosaico icono="privacidad" titulo="Privacidad y datos" color={colores.mosaicos.ventas} onPress={() => router.push(`${base}/privacidad`)} />
        <Mosaico icono="reportar" titulo="Mis reportes" color={colores.mosaicos.mensajes} onPress={() => router.push(`${base}/reportes`)} />
      </View>
      <BotonGrande titulo="Cerrar sesión" icono="salir" variante="secundario" onPress={cerrarSesion} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  contenido: { padding: espacio.m, gap: espacio.l, width: '100%', maxWidth: medida.contenidoMax, alignSelf: 'center' },
  identidad: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.m, padding: espacio.m,
    backgroundColor: colores.superficie, borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor,
  },
  avatar: {
    width: medida.avatar + espacio.m, height: medida.avatar + espacio.m, borderRadius: radio.pastilla,
    backgroundColor: colores.primario, alignItems: 'center', justifyContent: 'center',
  },
  avatarTexto: { ...tipo.titulo, color: colores.textoSobrePrimario },
  identidadTexto: { flex: 1, minWidth: medida.columnaTexto, gap: espacio.xxs },
  nombre: { ...tipo.grande },
  dato: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  rol: { ...tipo.pequenoFuerte, color: colores.primario },
  sub: { ...tipo.pequeno },
  // Rejilla de 2 columnas como el inicio del productor: en una columna el flexBasis del mosaico se aplicaba a la altura.
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.m },
});
