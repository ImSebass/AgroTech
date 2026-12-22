import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CampoTexto } from './CampoTexto';
import { FotoConRespaldo } from './FotoConRespaldo';
import { BotonGrande } from './BotonGrande';
import { Aviso } from './Aviso';
import { SelectorMunicipio } from './SelectorMunicipio';
import { api } from '../api/cliente';
import { useSesion } from '../sesion/SesionContext';
import { useConexion } from '../hooks/useConexion';
import { useSincronizacion } from '../sync/SincronizacionContext';
import { ubicacionDelTelefono } from '../ubicacion/ubicacion';
import { ErrorFoto, obtenerFoto } from '../fotos/prepararFoto';
import { limpiarTelefono, mensajeDeError } from '../validacion/cuenta';
import { Icono } from './Icono';
import { iniciales } from '../utilidades/formato';
import { comportamientoTeclado, marco } from '../tema/pantalla';
import { colores, espacio, grosor, medida, radio, tamanoIcono, tipo } from '../tema/tema';

const CAMPOS = ['nombres', 'apellidos', 'telefono', 'correo', 'municipio', 'veredaDireccion'];

/**
 * CU-09 · Mi perfil (RF-09). Edita contacto y ubicación; el rol no se puede cambiar (A1).
 * Un celular o correo de otra cuenta se marca en el campo (A2). Sin señal, el cambio queda en el teléfono (A3).
 * Paso 2: foto de perfil (PUT /perfil/foto), comprimida en el teléfono; necesita señal.
 */
export function PantallaPerfil() {
  const { usuario, actualizarUsuario } = useSesion();
  const { enLinea } = useConexion();
  const sync = useSincronizacion();
  const [original, setOriginal] = useState(null);
  const [datos, setDatos] = useState(null);
  const [ubicacion, setUbicacion] = useState(null);
  const [fotoUrl, setFotoUrl] = useState(null);
  const [errores, setErrores] = useState({});
  const [aviso, setAviso] = useState(null);
  const [enviando, setEnviando] = useState(false);
  // Respaldo sin señal: la sesión vigente, sin volver a cargar el perfil cada vez que la sesión cambia
  // (actualizarUsuario tras guardar o cambiar la foto); si se recargara, se perderían los cambios sin guardar.
  const usuarioActual = useRef(usuario);
  usuarioActual.current = usuario;
  const idUsuario = usuario ? usuario.id : null;

  const mostrar = useCallback((p) => {
    const d = Object.fromEntries(CAMPOS.map((c) => [c, p[c] || '']));
    setOriginal(d);
    setDatos(d);
    setUbicacion(p.ubicacion || null);
    setFotoUrl(p.fotoUrl || null);
  }, []);

  useEffect(() => {
    api.perfil().then((r) => mostrar(r.perfil)).catch((err) => {
      // Sin señal se edita sobre los datos de la sesión guardada.
      if (err.codigo === 'SIN_CONEXION') mostrar(usuarioActual.current);
      else setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
    });
  }, [mostrar, idUsuario]);

  if (!datos) return <View style={marco.centro}>{aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} /> : <ActivityIndicator size="large" color={colores.primario} />}</View>;

  const poner = (campo) => (v) => setDatos((d) => ({ ...d, [campo]: v }));
  const cambios = () => {
    const c = {};
    for (const k of CAMPOS) if ((datos[k] || '') !== (original[k] || '')) c[k] = k === 'telefono' ? limpiarTelefono(datos[k]) : datos[k];
    return c;
  };

  async function usarUbicacion() {
    setAviso(null);
    const u = await ubicacionDelTelefono();
    if (!u) {
      setAviso({ tipo: 'sinSenal', mensaje: 'No se pudo leer la ubicación del teléfono (permiso negado o sin GPS). Se usará la cabecera de su municipio.' });
      return;
    }
    await guardar({ ubicacion: u });
  }

  async function cambiarFoto() {
    setAviso(null);
    setErrores({});
    try {
      const elegida = await obtenerFoto('galeria');
      if (!elegida) return; // canceló
      setEnviando(true);
      const r = await api.cambiarFotoPerfil(elegida.foto.uri);
      setFotoUrl(r.perfil.fotoUrl || null);
      // HALL-03: la sesión guardada también conoce la foto nueva (respaldo de «Mi perfil» sin señal).
      await actualizarUsuario({ fotoUrl: r.perfil.fotoUrl || null });
      setAviso({ tipo: 'exito', mensaje: 'Foto de perfil actualizada.' });
    } catch (err) {
      if (err instanceof ErrorFoto) setAviso({ tipo: 'error', mensaje: err.message });
      else if (err.detalles && err.detalles.campos) setErrores(err.detalles.campos);
      else setAviso({ tipo: err.codigo === 'SIN_CONEXION' ? 'sinSenal' : 'error', mensaje: mensajeDeError(err) });
    } finally {
      setEnviando(false);
    }
  }

  async function guardar(extra = {}) {
    const c = { ...cambios(), ...extra };
    setErrores({});
    setAviso(null);
    if (!Object.keys(c).length) { setAviso({ tipo: 'info', mensaje: 'No hay cambios para guardar.' }); return; }
    setEnviando(true);
    try {
      if (!enLinea) throw Object.assign(new Error('sin señal'), { codigo: 'SIN_CONEXION' });
      const r = await api.actualizarPerfil(c);
      mostrar(r.perfil);
      await actualizarUsuario({ nombres: r.perfil.nombres, apellidos: r.perfil.apellidos, telefono: r.perfil.telefono, correo: r.perfil.correo, municipio: r.perfil.municipio, veredaDireccion: r.perfil.veredaDireccion });
      setAviso({ tipo: 'exito', mensaje: c.ubicacion ? 'Guardamos la ubicación de su teléfono.' : 'Datos guardados.' });
    } catch (err) {
      if (err.codigo === 'SIN_CONEXION') {
        await sync.perfilDespues(usuario.id, c);
        setOriginal({ ...datos });
        setAviso({ tipo: 'sinSenal', mensaje: 'Guardado en el teléfono. Se enviará solo cuando haya señal.' });
      } else if (err.codigo === 'DATO_EN_USO') {
        setErrores({ [err.detalles.campo]: err.message });
      } else if (err.detalles && err.detalles.campos) {
        setErrores(err.detalles.campos);
      } else {
        setAviso({ tipo: 'error', mensaje: mensajeDeError(err) });
      }
    } finally {
      setEnviando(false);
    }
  }

  const nombre = `${datos.nombres} ${datos.apellidos}`.trim();
  return (
    <KeyboardAvoidingView style={marco.pantallaSuperficie} behavior={comportamientoTeclado}>
      <ScrollView contentContainerStyle={marco.contenido} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        {/* Identidad: foto (o iniciales), nombre y tipo de cuenta; el tipo no se edita aquí. */}
        <View style={styles.identidad}>
          <FotoConRespaldo
            uri={fotoUrl} style={styles.foto} accessibilityLabel="Foto de perfil" testID="foto-perfil"
            respaldo={<View style={[styles.foto, styles.sinFoto]} testID="foto-perfil-respaldo"><Text style={styles.iniciales}>{iniciales(nombre)}</Text></View>}
          />
          <View style={styles.identidadTexto}>
            <Text style={styles.nombre}>{nombre}</Text>
            <View style={styles.rolFila}>
              <Icono nombre={usuario.verificado ? 'verificado' : 'perfil'} tamano={tamanoIcono.s} color={colores.primario} />
              <Text style={styles.rolTexto}>Cuenta de {usuario.rol === 'PRODUCTOR' ? 'productor' : 'consumidor'}{usuario.verificado ? ', verificado' : ''}</Text>
            </View>
            <Text style={styles.ayuda}>El tipo de cuenta lo cambia la asociación.</Text>
          </View>
          {errores.foto ? <Text style={styles.error}>{errores.foto}</Text> : null}
          <View style={styles.fotoBoton}>
            <BotonGrande titulo={fotoUrl ? 'Cambiar foto de perfil' : 'Poner foto de perfil'} icono="foto" variante="secundario" compacto onPress={cambiarFoto} deshabilitado={enviando || !enLinea} />
          </View>
        </View>
        {aviso ? <Aviso tipo={aviso.tipo} mensaje={aviso.mensaje} testID="aviso-perfil" /> : null}
        <View style={styles.caja}>
          <Text style={styles.subtitulo}>Datos de contacto</Text>
          <CampoTexto etiqueta="Nombres" value={datos.nombres} onChangeText={poner('nombres')} error={errores.nombres} />
          <CampoTexto etiqueta="Apellidos" value={datos.apellidos} onChangeText={poner('apellidos')} error={errores.apellidos} />
          <CampoTexto etiqueta="Celular" value={datos.telefono} onChangeText={poner('telefono')} error={errores.telefono} keyboardType="phone-pad" />
          <CampoTexto etiqueta="Correo" value={datos.correo} onChangeText={poner('correo')} error={errores.correo} keyboardType="email-address" autoCapitalize="none" />
          <SelectorMunicipio valor={datos.municipio} onCambiar={poner('municipio')} error={errores.municipio} />
          <CampoTexto etiqueta="Vereda o dirección (opcional)" value={datos.veredaDireccion} onChangeText={poner('veredaDireccion')} error={errores.veredaDireccion} />
          <BotonGrande titulo={enviando ? 'Guardando…' : 'Guardar cambios'} icono="aceptar" onPress={() => guardar()} deshabilitado={enviando} />
        </View>

        <View style={styles.caja}>
          <View style={styles.rolFila}>
            <Icono nombre="lugar" tamano={tamanoIcono.m} color={colores.primario} />
            <Text style={styles.subtitulo}>Ubicación para «Cerca de mí»</Text>
          </View>
          <Text style={styles.ayuda} testID="origen-ubicacion">
            {ubicacion
              ? (ubicacion.origen === 'TELEFONO' ? 'Usamos la ubicación que guardó desde su teléfono.' : `Usamos la cabecera municipal de ${datos.municipio}.`)
              : 'Sin ubicación guardada.'}
          </Text>
          {errores.ubicacion ? <Text style={styles.error}>{errores.ubicacion}</Text> : null}
          <BotonGrande titulo="Usar la ubicación de mi teléfono" icono="lugar" variante="secundario" onPress={usarUbicacion} deshabilitado={enviando || !enLinea} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const tarjeta = {
  backgroundColor: colores.fondo, borderRadius: radio.tarjeta, borderWidth: grosor.fino, borderColor: colores.divisor, padding: espacio.m,
};

const styles = StyleSheet.create({
  identidad: { ...tarjeta, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.m },
  identidadTexto: { flex: 1, minWidth: medida.columnaTexto, gap: espacio.xxs },
  nombre: { ...tipo.titulo },
  rolFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  rolTexto: { ...tipo.pequenoFuerte, color: colores.primario, flexShrink: 1 },
  fotoBoton: { width: '100%' },
  caja: { ...tarjeta, gap: espacio.xs },
  subtitulo: { ...tipo.titulo, flexShrink: 1, marginBottom: espacio.xs },
  ayuda: { ...tipo.pequeno, marginVertical: espacio.xs },
  error: { ...tipo.pequenoFuerte, color: colores.errorTexto, width: '100%' },
  foto: { width: medida.avatarGrande, height: medida.avatarGrande, borderRadius: radio.pastilla },
  sinFoto: { backgroundColor: colores.primario, alignItems: 'center', justifyContent: 'center' },
  iniciales: { ...tipo.grande, color: colores.textoSobrePrimario },
});
