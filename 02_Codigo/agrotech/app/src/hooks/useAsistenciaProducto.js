import { useEffect, useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { api } from '../api/cliente';
import { borrarPortadaBorrador, guardarPortadaBorrador, leerPortadaBorrador, retirarPortadaBorrador } from '../local/portadaBorrador';
import { mensajeDeError } from '../validacion/cuenta';

const claveNombre = (valor) => valor.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-CO');

export function useAsistenciaProducto({ idRef, enLinea, propietario, restauracion, alRestaurar, alSugerir }) {
  const [activa, setActiva] = useState(false);
  const [vista, setVista] = useState(null);
  const [portada, setPortada] = useState(null);
  const [texto, setTexto] = useState(null);
  const [imagenEnCurso, setImagenEnCurso] = useState(false);
  const [textoEnCurso, setTextoEnCurso] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorImagen, setErrorImagen] = useState(null);
  const [errorTexto, setErrorTexto] = useState(null);
  const intentos = useRef({ imagen: null, texto: null });
  const nombreRef = useRef('');
  const revisionImagen = useRef(0);
  const revisionTexto = useRef(0);
  const aceptando = useRef(false);
  const restaurar = useRef(alRestaurar);
  const cambio = useRef(false);
  const usaFotoPropia = useRef(false);
  const inicializada = useRef(false);

  useEffect(() => { restaurar.current = alRestaurar; }, [alRestaurar]);
  useEffect(() => {
    if (restauracion === undefined || cambio.current || inicializada.current) return undefined;
    let vigente = true;
    async function recuperar() {
      if (restauracion) {
        await Promise.resolve();
        if (!vigente || cambio.current) return;
        inicializada.current = true;
        idRef.current = restauracion.id;
        nombreRef.current = claveNombre(restauracion.form.nombre);
        usaFotoPropia.current = !!restauracion.fotos;
        setPortada(restauracion.portada || null);
        return;
      }
      const copia = await leerPortadaBorrador(propietario).catch(() => null);
      let r = copia;
      if (enLinea && vigente && !cambio.current) {
        if (copia?.retirada) {
          await api.asistencia.elegir({ borrador: copia.borrador, portada: null, anterior: copia.retirada }).catch(() => {});
        }
        r = await api.asistencia.borrador().catch(() => copia);
        if (r && r.portada?.id === copia?.retirada) r = null;
      }
      if (!vigente || cambio.current) return;
      if (!r?.portada) return;
      inicializada.current = true;
      idRef.current = r.borrador;
      nombreRef.current = claveNombre(r.portada.nombre);
      setPortada(r.portada);
      restaurar.current(r.portada.nombre);
    }
    recuperar();
    return () => { vigente = false; };
  }, [enLinea, idRef, propietario, restauracion]);
  useEffect(() => () => { ++revisionImagen.current; ++revisionTexto.current; }, []);

  function cancelarImagen() {
    const previo = intentos.current.imagen;
    if (previo) previo.cancelada = true;
    ++revisionImagen.current;
    setImagenEnCurso(false);
    setVista(null);
    setErrorImagen(null);
  }

  async function quitarPortada() {
    if (!portada) return;
    setPortada(null);
    const borrador = idRef.current;
    await retirarPortadaBorrador(propietario, borrador, portada.id).catch(() => {});
    if (enLinea) await api.asistencia.elegir({ borrador, portada: null, anterior: portada.id }).catch(() => {});
  }

  function cambiarNombre(valor) {
    cambio.current = true;
    const nuevo = claveNombre(valor);
    if (nuevo === nombreRef.current) return;
    nombreRef.current = nuevo;
    intentos.current = { imagen: null, texto: null };
    ++revisionTexto.current;
    setTexto(null);
    setTextoEnCurso(false);
    setErrorTexto(null);
    cancelarImagen();
    quitarPortada();
  }

  function fotoPropia() {
    cambio.current = true;
    usaFotoPropia.current = true;
    cancelarImagen();
    quitarPortada();
  }

  function activar(valor) {
    cambio.current = true;
    setActiva(valor);
    if (valor) return;
    cancelarImagen();
    cancelarTexto();
  }

  function cancelarTexto() {
    const previo = intentos.current.texto;
    if (previo) previo.cancelada = true;
    ++revisionTexto.current;
    setTexto(null);
    setErrorTexto(null);
    setTextoEnCurso(false);
  }

  async function solicitar(tipo, form, { variante = false, reintentar = false } = {}) {
    const nombre = form.nombre.trim();
    if (!activa || !nombre || nombre.length < 2 || nombre.length > 80 || !enLinea || aceptando.current) return;
    cambio.current = true;
    nombreRef.current = claveNombre(nombre);
    const imagen = tipo === 'imagen';
    if (imagen && usaFotoPropia.current) return;
    const previo = intentos.current[tipo];
    const clave = nombreRef.current;
    const misma = previo?.clave === clave;
    if (misma && (previo.enCurso || (!variante && !reintentar && !previo.cancelada))) return;
    const repetir = misma && !variante && (previo.cancelada || (reintentar && ['SIN_CONEXION', 'IA_EN_CURSO'].includes(previo.codigo)));
    const cuerpo = repetir ? previo.cuerpo : {
      nombre, borrador: idRef.current, solicitud: Crypto.randomUUID(),
      ...(imagen && (variante || previo?.cuerpo.variante) ? { variante: true } : {}),
    };
    const intento = { clave, cuerpo, enCurso: true };
    intentos.current[tipo] = intento;
    const revision = imagen ? revisionImagen : revisionTexto;
    const turno = ++revision.current;
    const setError = imagen ? setErrorImagen : setErrorTexto;
    const setCargando = imagen ? setImagenEnCurso : setTextoEnCurso;
    setError(null);
    setCargando(true);
    try {
      const r = await api.asistencia.sugerir(tipo, cuerpo);
      if (turno !== revision.current) return;
      if (imagen) setVista(r);
      else {
        setTexto(r);
        alSugerir(r);
      }
    } catch (err) {
      intento.codigo = err.codigo;
      if (turno === revision.current) setError(mensajeDeError(err));
    } finally {
      intento.enCurso = false;
      if (turno === revision.current) setCargando(false);
    }
  }

  async function aceptar(reutilizar) {
    if (!vista || aceptando.current || usaFotoPropia.current) return;
    aceptando.current = true;
    setGuardando(true);
    try {
      await api.asistencia.elegir({ borrador: idRef.current, portada: vista.id, reutilizar });
      await guardarPortadaBorrador(propietario, idRef.current, vista).catch(() => {});
      setPortada(vista);
      setVista(null);
      return true;
    } catch (err) {
      setErrorImagen(mensajeDeError(err));
      return false;
    } finally {
      aceptando.current = false;
      setGuardando(false);
    }
  }

  async function cargarGuardada(imagen, confirmarNombre) {
    if (aceptando.current || usaFotoPropia.current || intentos.current.imagen?.enCurso || !enLinea) return false;
    aceptando.current = true;
    setGuardando(true);
    setErrorImagen(null);
    try {
      const r = await api.asistencia.cargarGuardada({ borrador: idRef.current, solicitud: Crypto.randomUUID(), imagen });
      confirmarNombre(r.nombre);
      setVista(r);
      return true;
    } catch (err) {
      setErrorImagen(mensajeDeError(err));
      return false;
    } finally {
      aceptando.current = false;
      setGuardando(false);
    }
  }

  function marcarCambio() { cambio.current = true; }

  return {
    activa, activar, vista, portada, texto, guardarEnCurso: guardando, imagenEnCurso, textoEnCurso, errorImagen, errorTexto,
    cambiarNombre, fotoPropia, cancelarImagen, cancelarTexto, aceptar, solicitar, cargarGuardada, quitarPortada, marcarCambio,
    limpiarCopia: () => borrarPortadaBorrador().catch(() => {}),
  };
}
