import { rutaDeEnlace } from '../navegacion/enlacesEntrantes';

/**
 * Expo Router: reescribe los enlaces del sistema antes de navegar (arranque en frío y con la app abierta).
 * Solo deja pasar las rutas públicas declaradas en navegacion/enlacesEntrantes.js; nunca lanza.
 */
export function redirectSystemPath({ path }) {
  try {
    return rutaDeEnlace(path);
  } catch {
    return '/';
  }
}
