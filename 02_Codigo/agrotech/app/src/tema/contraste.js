/**
 * Relación de contraste WCAG 2.2 entre dos colores hexadecimales (#RRGGBB).
 * La usan la prueba de contraste del sistema de diseño y el informe de AT-07-001.
 */
function canal(valor) {
  const c = valor / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminancia(hex) {
  const n = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!n) throw new Error(`Color no válido: ${hex}`);
  const v = parseInt(n[1], 16);
  return 0.2126 * canal((v >> 16) & 255) + 0.7152 * canal((v >> 8) & 255) + 0.0722 * canal(v & 255);
}

export function contraste(a, b) {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
}
