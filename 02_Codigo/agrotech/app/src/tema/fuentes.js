import { useFonts } from 'expo-font';

/**
 * Fuentes del sistema de diseño (SIL OFL 1.1, @expo-google-fonts). Se empaquetan con la app: nunca se cargan por red.
 * Solo se incluyen los pesos que usa `tema.fuentes` (no todo el paquete), para no engordar el APK.
 */
export const FUENTES = {
  AtkinsonHyperlegible_400Regular: require('@expo-google-fonts/atkinson-hyperlegible/400Regular/AtkinsonHyperlegible_400Regular.ttf'),
  AtkinsonHyperlegible_700Bold: require('@expo-google-fonts/atkinson-hyperlegible/700Bold/AtkinsonHyperlegible_700Bold.ttf'),
  BricolageGrotesque_700Bold: require('@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf'),
  BricolageGrotesque_800ExtraBold: require('@expo-google-fonts/bricolage-grotesque/800ExtraBold/BricolageGrotesque_800ExtraBold.ttf'),
};

/**
 * true cuando las fuentes están listas o fallaron (en ese caso la app sigue con la fuente del sistema: en la web la pila
 * de respaldo de `tema.fuentes` y en Android la fuente por defecto). Así un fallo nunca deja la app en blanco.
 */
export function useFuentesListas() {
  const [cargadas, error] = useFonts(FUENTES);
  return cargadas || Boolean(error);
}
