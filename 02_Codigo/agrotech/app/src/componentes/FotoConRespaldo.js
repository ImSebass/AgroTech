import { useState } from 'react';
import { Image } from 'react-native';

/**
 * Foto con respaldo (AT-11-001, como FotoProducto de AT-08-002): si no hay dirección o la carga falla (archivo inexistente,
 * error del servidor o sin conexión), se muestra `respaldo` (las iniciales del perfil, el icono del contenido reportado),
 * nunca una imagen rota. El fallo vale para esa dirección: si la foto cambia, se vuelve a intentar.
 */
export function FotoConRespaldo({ uri, style, respaldo, accessibilityLabel, testID }) {
  const [fallida, setFallida] = useState(null);
  const [anterior, setAnterior] = useState(uri);
  if (uri !== anterior) {
    // Cambió la foto: se olvida el fallo anterior durante el render, sin efecto.
    setAnterior(uri);
    setFallida(null);
  }
  if (!uri || fallida === uri) return respaldo;
  return (
    <Image
      source={{ uri }}
      style={style}
      accessibilityLabel={accessibilityLabel}
      accessibilityIgnoresInvertColors
      onError={() => setFallida(uri)}
      testID={testID}
    />
  );
}
