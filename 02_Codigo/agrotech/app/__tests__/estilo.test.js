/**
 * AT-08-001 · CA-2: toda la app usa el sistema «Plaza de mercado».
 * Recorre el código de `src/` (salvo `src/tema/`, donde viven los tokens) y exige:
 * - ningún color literal (hexadecimal, rgb o rgba);
 * - ninguna medida literal distinta de cero en letra, espaciado, radios, bordes ni dimensiones (se usan tokens);
 * - ningún `fontWeight` (la familia de `tipo` ya lleva el peso);
 * - ningún emoji ni pictograma Unicode (se usan iconos vectoriales, `Icono`);
 * - ningún límite al escalado de texto: sin `numberOfLines`, sin `allowFontScaling={false}` y sin
 *   `maxFontSizeMultiplier` por debajo de 2.
 * Los ceros de restablecimiento (`marginTop: 0`, `minWidth: 0`…) están permitidos.
 */
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '../src');
const EXCLUIDOS = [path.join(RAIZ, 'tema')];

function archivos(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(dir, e.name);
    if (EXCLUIDOS.includes(ruta)) return [];
    if (e.isDirectory()) return archivos(ruta);
    return e.name.endsWith('.js') ? [ruta] : [];
  });
}

/** Quita los comentarios (los de bloque y los de línea que no forman parte de una URL o de un texto). */
function sinComentarios(codigo) {
  return codigo
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const PROPIEDADES_MEDIDA = [
  'fontSize', 'lineHeight', 'letterSpacing',
  'padding', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'paddingHorizontal', 'paddingVertical', 'paddingStart', 'paddingEnd',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'marginStart', 'marginEnd',
  'gap', 'rowGap', 'columnGap',
  'borderRadius', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius',
  'borderWidth', 'borderTopWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderRightWidth',
  'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight', 'top', 'bottom', 'left', 'right', 'size',
];

const REGLAS = [
  { nombre: 'color literal', patron: /['"`]#[0-9a-fA-F]{3,8}['"`]|\brgba?\(/g },
  { nombre: 'medida literal', patron: new RegExp(`\\b(${PROPIEDADES_MEDIDA.join('|')})\\s*[:=]\\s*\\{?\\s*-?(?:[1-9]\\d*(?:\\.\\d+)?|0\\.\\d*[1-9])\\b`, 'g') },
  { nombre: 'fontWeight', patron: /\bfontWeight\s*:/g },
  // Pictogramas: símbolos misceláneos, dingbats, flechas, formas geométricas, técnicos y los planos de emojis.
  { nombre: 'emoji o pictograma', patron: /[←-⇿⌀-⏿■-➿⟀-⟿⤀-⥿⬀-⯿\u{1F000}-\u{1FAFF}️]/gu },
  { nombre: 'numberOfLines', patron: /\bnumberOfLines\b/g },
  { nombre: 'allowFontScaling={false}', patron: /allowFontScaling\s*=\s*\{\s*false\s*\}|allowFontScaling\s*:\s*false/g },
  { nombre: 'maxFontSizeMultiplier < 2', patron: /maxFontSizeMultiplier\s*[=:]\s*\{?\s*(?:0|1)(?:\.\d+)?\b/g },
];

function infracciones() {
  const lista = [];
  for (const archivo of archivos(RAIZ)) {
    const lineas = sinComentarios(fs.readFileSync(archivo, 'utf8')).split('\n');
    lineas.forEach((linea, i) => {
      for (const regla of REGLAS) {
        for (const m of linea.matchAll(regla.patron)) {
          lista.push(`${path.relative(RAIZ, archivo).replace(/\\/g, '/')}:${i + 1} · ${regla.nombre} · ${m[0].trim()}`);
        }
      }
    });
  }
  return lista;
}

describe('sistema de diseño en toda la app (estilo)', () => {
  test('los detectores reconocen lo que deben (y no los ceros de restablecimiento)', () => {
    const prueba = (texto) => REGLAS.filter((r) => texto.match(new RegExp(r.patron.source, r.patron.flags))).map((r) => r.nombre);
    expect(prueba("color: '#FFF8E1'")).toEqual(['color literal']);
    expect(prueba('shadowColor: rgba(0,0,0,0.1)')).toEqual(['color literal']);
    expect(prueba('padding: 12')).toEqual(['medida literal']);
    expect(prueba('marginTop: -4')).toEqual(['medida literal']);
    expect(prueba('size={20}')).toEqual(['medida literal']);
    expect(prueba('marginTop: 0, minWidth: 0')).toEqual([]);
    expect(prueba('padding: espacio.m')).toEqual([]);
    expect(prueba("fontWeight: '800'")).toEqual(['fontWeight']);
    expect(prueba("'🚚 Marcar en camino'")).toEqual(['emoji o pictograma']);
    expect(prueba("'✔ Aceptar'")).toEqual(['emoji o pictograma']);
    expect(prueba("'Guardando…' · “cita” — raya")).toEqual([]);
    expect(prueba('<Text numberOfLines={2}>')).toEqual(['numberOfLines']);
    expect(prueba('allowFontScaling={false}')).toEqual(['allowFontScaling={false}']);
    expect(prueba('maxFontSizeMultiplier={1.5}')).toEqual(['maxFontSizeMultiplier < 2']);
    expect(prueba('maxFontSizeMultiplier={2}')).toEqual([]);
    expect(sinComentarios("// ⏳ comentario\nconst u = 'http://x'; /* ★ */")).not.toMatch(/[⏳★]/);
  });

  test('ningún literal de color, medida, peso, emoji ni límite de escalado fuera de src/tema', () => {
    const lista = infracciones();
    if (lista.length) console.log(`[estilo] ${lista.length} infracciones\n${lista.join('\n')}`);
    expect(lista).toEqual([]);
  });
});
