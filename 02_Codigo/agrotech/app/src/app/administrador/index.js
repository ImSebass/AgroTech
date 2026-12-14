import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Mosaico } from '../../componentes/Mosaico';
import { BotonGrande } from '../../componentes/BotonGrande';
import { Aviso } from '../../componentes/Aviso';
import { Icono } from '../../componentes/Icono';
import { api } from '../../api/cliente';
import { useSesion } from '../../sesion/SesionContext';
import { mensajeDeError } from '../../validacion/cuenta';
import { marco } from '../../tema/pantalla';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../../tema/tema';

/**
 * CU-18 paso 1 · Resumen del panel: lo que está esperando una decisión del administrador.
 * Primero las cifras de la plaza; luego, en maíz, lo pendiente de decisión; al final las herramientas.
 */
export default function PanelAdministrador() {
  const router = useRouter();
  const { usuario, cerrarSesion } = useSesion();
  const [r, setR] = useState(null);
  const [error, setError] = useState(null);
  useFocusEffect(useCallback(() => {
    api.admin.resumen().then((x) => { setR(x); setError(null); }).catch((err) => setError(mensajeDeError(err)));
  }, []));
  const pendientes = r ? (r.reportesAbiertos || 0) + (r.productoresPorVerificar || 0) : 0;

  return (
    <ScrollView style={marco.pantallaSuperficie} contentContainerStyle={marco.contenido}>
      <View style={styles.saludoBloque}>
        <Text style={styles.saludo} accessibilityRole="header">Hola, {usuario.nombres}</Text>
        <Text style={styles.sub}>Panel de moderación de la asociación</Text>
      </View>
      {error ? <Aviso mensaje={error} /> : null}
      {r ? (
        <View style={styles.kpis} testID="resumen-admin">
          <Kpi icono="productor" etiqueta="Productores activos" valor={r.productores} />
          <Kpi icono="carrito" etiqueta="Consumidores activos" valor={r.consumidores} />
          <Kpi icono="producto" etiqueta="Publicaciones activas" valor={r.publicacionesActivas} />
          <Kpi icono="pedidos" etiqueta="Pedidos en curso" valor={r.pedidosEnCurso} />
        </View>
      ) : null}

      {r && pendientes ? (
        <View style={styles.urgente}>
          <Icono nombre="pendiente" tamano={tamanoIcono.l} color={colores.texto} />
          <Text style={styles.urgenteTexto}>
            {pendientes === 1 ? 'Hay un asunto esperando su decisión.' : `Hay ${pendientes} asuntos esperando su decisión.`}
          </Text>
        </View>
      ) : null}

      <View style={styles.rejilla}>
        <Mosaico icono="reportar" titulo="Reportes" color={colores.mosaicos.productos}
          detalle={r && r.reportesAbiertos ? `${r.reportesAbiertos} por revisar` : null} alerta={!!(r && r.reportesAbiertos)}
          onPress={() => router.push('/administrador/reportes')} />
        <Mosaico icono="verificado" titulo="Verificar productores" color={colores.mosaicos.publicar}
          detalle={r && r.productoresPorVerificar ? `${r.productoresPorVerificar} pendientes` : null} alerta={!!(r && r.productoresPorVerificar)}
          onPress={() => router.push({ pathname: '/administrador/usuarios', params: { vista: 'verificar' } })} />
        <Mosaico icono="usuarios" titulo="Usuarios" color={colores.mosaicos.ventas}
          detalle={r && r.cuentasSuspendidas ? `${r.cuentasSuspendidas} suspendidas` : null}
          onPress={() => router.push('/administrador/usuarios')} />
        <Mosaico icono="privacidad" titulo="Supresión de datos" color={colores.mosaicos.mensajes}
          detalle={r && r.supresionesEnTramite ? `${r.supresionesEnTramite} en trámite` : null}
          onPress={() => router.push('/administrador/supresiones')} />
        <Mosaico icono="bitacora" titulo="Bitácora" color={colores.mosaicos.pedidos} onPress={() => router.push('/administrador/bitacora')} />
      </View>
      <BotonGrande titulo="Cerrar sesión" icono="salir" variante="secundario" onPress={cerrarSesion} />
    </ScrollView>
  );
}

function Kpi({ icono, etiqueta, valor }) {
  return (
    <View style={styles.kpi} accessible accessibilityLabel={`${etiqueta}: ${valor}`}>
      <Icono nombre={icono} tamano={tamanoIcono.m} color={colores.primario} />
      <Text style={styles.kpiValor}>{valor}</Text>
      <Text style={styles.kpiEtiqueta}>{etiqueta}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  saludoBloque: { gap: espacio.xxs, marginTop: espacio.s },
  saludo: { ...tipo.grande },
  sub: { ...tipo.pequeno },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  kpi: {
    flexGrow: 1, flexBasis: medida.columnaTexto, backgroundColor: colores.fondo, borderRadius: radio.tarjeta, padding: espacio.m,
    borderWidth: grosor.fino, borderColor: colores.divisor, gap: espacio.xxs,
  },
  kpiValor: { ...tipo.grande, color: colores.primarioOscuro },
  kpiEtiqueta: { ...tipo.pequeno },
  urgente: {
    flexDirection: 'row', alignItems: 'center', gap: espacio.s, backgroundColor: colores.maizClaro, borderRadius: radio.tarjeta,
    padding: espacio.m, borderLeftWidth: grosor.franja, borderLeftColor: colores.maiz,
  },
  urgenteTexto: { ...tipo.cuerpoFuerte, flex: 1 },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.m },
});
