import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, alRechazarSesion, establecerToken } from '../api/cliente';
import { borrarSesion, guardarSesion, leerSesion } from './almacen';
import { borrarDatosLocales, guardarMeta, leerMeta, limpiarFotosHuerfanas } from '../local/baseLocal';
import { desregistrarPush, establecerUsuarioPush, useBajaPendientePush } from '../notificaciones/push';

/**
 * Sesión del usuario (AGRO-5 · CU-01, CU-21).
 * - Guarda { token, expiraEn, usuario } en el almacén seguro.
 * - Al abrir la app restaura la sesión SIN depender de la red (usuarios rurales con mala señal)
 *   y la valida en segundo plano con GET /auth/yo: solo un 401 la cierra.
 */
export const ROLES = Object.freeze({ PRODUCTOR: 'PRODUCTOR', CONSUMIDOR: 'CONSUMIDOR', ADMINISTRADOR: 'ADMINISTRADOR' });

const SesionContext = createContext(null);

const vencida = (s) => !s || !s.token || !s.usuario || new Date(s.expiraEn).getTime() <= Date.now();

/**
 * SEG-05 (parte de sesión): la copia local y la cola pertenecen a una sola cuenta (`dueno_local`). Si la sesión anterior no
 * se cerró con «Cerrar sesión» (venció, la app se cerró a mitad de la salida o falló el borrado), la cuenta siguiente no
 * debe ver esos datos ni enviar con su token las operaciones pendientes de otra. Datos sin dueño registrado también se
 * borran: no se pueden atribuir a nadie.
 */
async function asegurarDuenoLocal(idUsuario) {
  if ((await leerMeta('dueno_local')) === idUsuario) return;
  await borrarDatosLocales();
  await guardarMeta('dueno_local', idUsuario);
}

export function SesionProvider({ children }) {
  const [sesion, setSesion] = useState(null);
  const [cargando, setCargando] = useState(true);
  useBajaPendientePush(); // O-1: baja del teléfono que cerró sesión sin señal

  const cerrarSesion = useCallback(async () => {
    await desregistrarPush(); // con el token aún vigente; sin señal queda pendiente y no bloquea la salida
    establecerToken(null);
    setSesion(null);
    await borrarSesion();
    await borrarDatosLocales().catch(() => {}); // copia local y cola del usuario que sale
  }, []);

  const abrir = useCallback(async ({ token, expiraEn, usuario, requiereAutorizacion = false, versionAviso = null }) => {
    const nueva = { token, expiraEn, usuario, requiereAutorizacion, versionAviso };
    await asegurarDuenoLocal(usuario.id); // antes de exponer la sesión: la sincronización arranca con ella
    await guardarSesion(nueva);
    establecerToken(token);
    establecerUsuarioPush(usuario.id);
    setSesion(nueva);
    return usuario;
  }, []);

  // Restaurar al iniciar la app.
  useEffect(() => {
    let activo = true;
    alRechazarSesion(() => {
      console.warn('[sesion] la API rechazó la sesión (401): se cierra'); // ERR-31
      cerrarSesion();
    });
    (async () => {
      const guardada = await leerSesion();
      if (!activo) return;
      if (vencida(guardada)) {
        if (guardada) {
          // ERR-31: deja constancia de por qué no se restauró (sin token ni datos de la cuenta).
          console.warn('[sesion] no se restauró: sesión vencida o incompleta');
          await desregistrarPush().catch(() => {}); // O-1: la sesión venció; el teléfono deja de recibir sus avisos
          await borrarSesion();
          await borrarDatosLocales().catch(() => {}); // la cuenta siguiente lo comprueba igualmente con dueno_local
        }
        setCargando(false);
        return;
      }
      try {
        await asegurarDuenoLocal(guardada.usuario.id);
        await limpiarFotosHuerfanas().catch(() => {}); // O-2: antes de mostrar la app (ninguna publicación a medio encolar)
      } catch (err) {
        // Sin poder comprobar ni limpiar la copia local no se restaura la sesión: se pide entrar de nuevo.
        // ERR-31: el motivo queda en la consola (nombre y mensaje del error de la base local; no contiene datos del usuario).
        console.warn(`[sesion] no se restauró: copia local no disponible (${err && err.name}: ${err && err.message})`);
        await borrarSesion();
        if (activo) setCargando(false);
        return;
      }
      if (!activo) return;
      establecerToken(guardada.token);
      establecerUsuarioPush(guardada.usuario.id);
      setSesion(guardada);
      setCargando(false);
      try {
        // refresca nombre/municipio y si hay un aviso de privacidad nuevo (CU-20 A3); un 401 dispara cerrarSesion
        const { usuario, requiereAutorizacion = false, versionAviso = null } = await api.yo();
        if (activo) {
          const actualizada = { ...guardada, usuario, requiereAutorizacion, versionAviso };
          setSesion(actualizada);
          await guardarSesion(actualizada);
        }
      } catch {
        // Sin señal u otro error: se conserva la sesión guardada (operación sin conexión, RF-17).
      }
    })();
    return () => { activo = false; };
  }, [cerrarSesion]);

  const valor = useMemo(() => ({
    cargando,
    usuario: sesion ? sesion.usuario : null,
    rol: sesion ? sesion.usuario.rol : null,
    async iniciarSesion(identificador, contrasena) {
      return abrir(await api.iniciarSesion(identificador, contrasena));
    },
    async registrar(datos) {
      return abrir(await api.registrar(datos));
    },
    /** CU-08: tras restablecer la contraseña la API devuelve una sesión nueva. */
    abrirSesion: abrir,
    /** CU-09: el perfil cambió (nombre, celular, municipio…). */
    async actualizarUsuario(cambios) {
      if (!sesion) return;
      const actualizada = { ...sesion, usuario: { ...sesion.usuario, ...cambios } };
      setSesion(actualizada);
      await guardarSesion(actualizada);
    },
    /** CU-20 A3: aviso de privacidad nuevo pendiente de aceptar. */
    requiereAutorizacion: !!(sesion && sesion.requiereAutorizacion),
    versionAviso: sesion ? sesion.versionAviso : null,
    async aceptarAviso() {
      const r = await api.aceptarAviso(sesion.versionAviso);
      const actualizada = { ...sesion, usuario: r.usuario, requiereAutorizacion: false };
      setSesion(actualizada);
      await guardarSesion(actualizada);
    },
    cerrarSesion,
  }), [sesion, cargando, abrir, cerrarSesion]);

  return <SesionContext.Provider value={valor}>{children}</SesionContext.Provider>;
}

export function useSesion() {
  const ctx = useContext(SesionContext);
  if (!ctx) throw new Error('useSesion debe usarse dentro de <SesionProvider>.');
  return ctx;
}
