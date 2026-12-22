import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Aviso } from '../../componentes/Aviso';
import { CargarMas } from '../../componentes/CargarMas';
import { EstadoVacio } from '../../componentes/EstadoVacio';
import { Icono } from '../../componentes/Icono';
import { BotonGrande } from '../../componentes/BotonGrande';
import { BotonFiltro, PanelFiltros } from '../../componentes/FiltrosCompactos';
import { usePaginado } from '../../hooks/usePaginado';
import { api } from '../../api/cliente';
import { diaCorto, diaIsoUtc, diaLargo, diaNegocio, fechaUtc, horaNegocio, mesLegible, moverDia } from '../../datos/diaNegocio';
import { mensajeDeError } from '../../validacion/cuenta';
import { textoDeCodigo } from '../../utilidades/formato';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo, toque } from '../../tema/tema';

/** Un registro rechazado, fallido o bloqueado se distingue con icono y tono, además de la palabra del resultado. */
const exitoso = (resultado) => !/^(FALLIDO|RECHAZADO|BLOQUEADO|DENEGADO|ERROR)$/i.test(String(resultado || ''));

/**
 * Bitácora de auditoría (requisito de información "Bitácora de auditoría"): de la más reciente a la más antigua,
 * de a 50 (R-29). Se presenta como una línea de tiempo: fecha a la izquierda, acción y autor a la derecha.
 */
export default function BitacoraAdmin() {
  const hoy = diaNegocio();
  const [dia, setDia] = useState(hoy);
  const [calendario, setCalendario] = useState(false);
  const cambiar = (nuevo) => { setDia(nuevo); setCalendario(false); };
  return (
    <ListaBitacora key={dia || 'historial'} dia={dia} hoy={hoy} cambiar={cambiar} abrirCalendario={() => setCalendario(true)}>
      {calendario ? <Calendario dia={dia || hoy} hoy={hoy} onElegir={cambiar} onCerrar={() => setCalendario(false)} /> : null}
    </ListaBitacora>
  );
}

function ListaBitacora({ dia, hoy, cambiar, abrirCalendario, children }) {
  const [error, setError] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const pedir = useCallback(async (pagina) => {
    const r = await api.admin.bitacora(pagina, 50, dia);
    return { items: r.registros, hayMas: r.hayMas, total: r.total, anterior: r.diaAnteriorConActividad };
  }, [dia]);
  const { items: lista, hayMas, cargando, cargandoMas, recargar, cargarMas } = usePaginado(pedir);
  useFocusEffect(useCallback(() => {
    let vigente = true;
    recargar().then((r) => { if (vigente) { setResumen(r); setError(null); } })
      .catch((err) => { if (vigente) setError(mensajeDeError(err)); });
    return () => { vigente = false; };
  }, [recargar]));
  return (
    <>
    <FlatList
      style={styles.pantalla}
      contentContainerStyle={styles.lista}
      data={lista || []}
      keyExtractor={(b) => b.id}
      ListHeaderComponent={(
        <View style={styles.cabecera}>
          <View style={styles.selector}>
            {dia ? <Flecha etiqueta="Día anterior" icono="atras" onPress={() => cambiar(moverDia(dia, -1))} /> : null}
            <BotonFiltro texto={dia === hoy ? `Hoy · ${diaCorto(dia)}` : dia ? diaCorto(dia) : 'Elegir fecha'}
              icono="calendario" onPress={abrirCalendario} etiqueta="Elegir fecha de la bitácora" />
            {dia ? <Flecha etiqueta="Día siguiente" icono="siguiente" deshabilitado={dia >= hoy} onPress={() => cambiar(moverDia(dia, 1))} /> : null}
          </View>
          <BotonGrande titulo={dia ? 'Ver todos los días' : 'Volver a hoy'} variante="secundario"
            onPress={() => cambiar(dia ? null : hoy)} />
          {error ? <Aviso mensaje={error} /> : null}
          {dia && resumen ? (
            <View>
              <Text style={tipo.titulo} accessibilityRole="header">{diaLargo(dia)}</Text>
              <Text style={tipo.cuerpo}>{resumen.total} {resumen.total === 1 ? 'evento' : 'eventos'}</Text>
            </View>
          ) : null}
        </View>
      )}
      ListFooterComponent={<CargarMas hayMas={hayMas && !cargando} cargando={cargandoMas} onPress={() => cargarMas().catch((err) => setError(mensajeDeError(err)))} />}
      ListEmptyComponent={lista && !error ? (
        <EstadoVacio icono="bitacora" titulo={dia ? dia === hoy ? 'Hoy no hay eventos.' : 'No hay eventos en este día.' : 'La bitácora está vacía.'}>
          {resumen?.anterior ? <BotonGrande titulo={`Ver actividad del ${diaCorto(resumen.anterior)}`}
            variante="secundario" onPress={() => cambiar(resumen.anterior)} /> : null}
        </EstadoVacio>
      ) : null}
      renderItem={({ item }) => {
        const ok = exitoso(item.resultado);
        return (
          <Pressable style={styles.fila} accessibilityRole="button" onPress={() => setDetalle(item)}
            accessibilityLabel={`${textoDeCodigo(item.accion)}, ${horaNegocio(item.fecha)}, ver detalle`}>
            <View style={styles.marca}>
              <View style={[styles.punto, !ok && styles.puntoFallo]}>
                <Icono nombre={ok ? 'aceptar' : 'alerta'} tamano={tamanoIcono.xs} color={ok ? colores.textoSobrePrimario : colores.errorTexto} />
              </View>
              <View style={styles.linea} />
            </View>
            <View style={styles.cuerpo}>
              <View style={styles.evento}>
                <Text style={styles.accion}>{textoDeCodigo(item.accion)}</Text>
                <Text style={styles.fecha}>{dia ? '' : `${diaCorto(diaNegocio(new Date(item.fecha)))} · `}{horaNegocio(item.fecha)}</Text>
              </View>
              <Text style={[styles.resultado, !ok && styles.resultadoFallo]}>{textoDeCodigo(item.resultado)}</Text>
              <Text style={styles.quien}>
                {item.usuario ? `${item.usuario} (${(item.rol || '').toLowerCase()})` : 'Sistema'}
                {item.entidad ? `, sobre ${textoDeCodigo(item.entidad).toLowerCase()}` : ''}
              </Text>
            </View>
          </Pressable>
        );
      }}
    />
    {children}
    {detalle ? (
      <PanelFiltros titulo={textoDeCodigo(detalle.accion)} onCerrar={() => setDetalle(null)}>
        <Text style={tipo.cuerpo}>{diaLargo(diaNegocio(new Date(detalle.fecha)))} · {horaNegocio(detalle.fecha)}</Text>
        <Text style={tipo.cuerpo}>{textoDeCodigo(detalle.resultado)}</Text>
        <Text style={tipo.cuerpo}>{detalle.usuario || 'Sistema'}{detalle.rol ? ` · ${textoDeCodigo(detalle.rol)}` : ''}</Text>
        <Text style={tipo.cuerpo}>{textoDeCodigo(detalle.entidad)}{detalle.idEntidad ? ` · ${detalle.idEntidad}` : ''}</Text>
      </PanelFiltros>
    ) : null}
    </>
  );
}

function Flecha({ etiqueta, icono, onPress, deshabilitado }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiqueta} disabled={deshabilitado} onPress={onPress}
      accessibilityState={{ disabled: !!deshabilitado }} style={[styles.flecha, deshabilitado && styles.inactivo]}>
      <Icono nombre={icono} tamano={tamanoIcono.m} color={colores.primario} />
    </Pressable>
  );
}

function Calendario({ dia, hoy, onElegir, onCerrar }) {
  const [mes, setMes] = useState(`${dia.slice(0, 7)}-01`);
  const moverMes = (paso) => {
    const fecha = fechaUtc(mes);
    fecha.setUTCMonth(fecha.getUTCMonth() + paso);
    setMes(diaIsoUtc(fecha));
  };
  const inicio = (fechaUtc(mes).getUTCDay() + 6) % 7;
  const semanas = Array.from({ length: 6 }, (_, i) => Array.from({ length: 7 }, (_, j) => moverDia(mes, i * 7 + j - inicio)))
    .filter((semana) => semana.some((d) => d.slice(0, 7) === mes.slice(0, 7)));
  return (
    <PanelFiltros titulo="Elegir fecha" onCerrar={onCerrar}>
      <View style={styles.selector}>
        <Flecha etiqueta="Mes anterior" icono="atras" onPress={() => moverMes(-1)} />
        <Text style={tipo.cuerpoFuerte}>{mesLegible(mes)}</Text>
        <Flecha etiqueta="Mes siguiente" icono="siguiente" deshabilitado={mes.slice(0, 7) >= hoy.slice(0, 7)} onPress={() => moverMes(1)} />
      </View>
      <View style={styles.semana}>
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <Text key={d} style={styles.letraDia}>{d}</Text>)}
      </View>
      {semanas.map((semana) => (
        <View key={semana[0]} style={styles.semana}>
          {semana.map((d) => d.slice(0, 7) === mes.slice(0, 7) ? (
            <Pressable key={d} accessibilityRole="button" accessibilityLabel={diaLargo(d)} disabled={d > hoy}
              accessibilityState={{ disabled: d > hoy, selected: d === dia }} onPress={() => onElegir(d)}
              style={[styles.dia, d === dia && styles.diaActivo, d > hoy && styles.inactivo]}>
              <Text style={tipo.pequenoFuerte}>{Number(d.slice(-2))}</Text>
            </Pressable>
          ) : <View key={d} style={styles.dia} />)}
        </View>
      ))}
      <BotonGrande titulo="Hoy" variante="secundario" onPress={() => onElegir(hoy)} />
    </PanelFiltros>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  lista: { padding: espacio.m, maxWidth: medida.contenidoMax, width: '100%', alignSelf: 'center' },
  cabecera: { gap: espacio.m, marginBottom: espacio.m },
  selector: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espacio.xs },
  flecha: { minWidth: toque.minimo, minHeight: toque.minimo, alignItems: 'center', justifyContent: 'center' },
  inactivo: { opacity: 0.45 },
  semana: { flexDirection: 'row' },
  dia: { minHeight: toque.minimo, flex: 1, alignItems: 'center', justifyContent: 'center' },
  letraDia: { ...tipo.pequeno, flex: 1, textAlign: 'center' },
  diaActivo: { backgroundColor: colores.primarioClaro, borderRadius: radio.control, borderWidth: grosor.control, borderColor: colores.primario },
  evento: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: espacio.xs },
  fila: { flexDirection: 'row', gap: espacio.m },
  marca: { alignItems: 'center', width: medida.contador },
  punto: {
    width: medida.contador, height: medida.contador, borderRadius: radio.pastilla, backgroundColor: colores.primario,
    alignItems: 'center', justifyContent: 'center',
  },
  puntoFallo: { backgroundColor: colores.errorClaro, borderWidth: grosor.fino, borderColor: colores.error },
  linea: { flex: 1, width: grosor.control, backgroundColor: colores.divisor },
  cuerpo: { flex: 1, paddingBottom: espacio.m, gap: espacio.xxs },
  fecha: { ...tipo.pequeno },
  accion: { ...tipo.cuerpoFuerte },
  resultado: { ...tipo.pequenoFuerte, color: colores.primario },
  resultadoFallo: { color: colores.errorTexto },
  quien: { ...tipo.pequeno },
});
