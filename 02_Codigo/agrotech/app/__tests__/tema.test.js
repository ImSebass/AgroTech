/**
 * AT-07-001 · Sistema de diseño «Plaza de mercado»: contraste AA de cada par de texto y fondo, tokens de accesibilidad
 * y escala tipográfica (CA-1, CA-2).
 */
import { PARES_CONTRASTE, colores, espacio, fuentes, paleta, radio, texto, tipo, toque } from '../src/tema/tema';
import { contraste, luminancia } from '../src/tema/contraste';

describe('contraste (fórmula WCAG 2.2)', () => {
  test('valores de referencia: negro sobre blanco 21:1 y el mismo color 1:1', () => {
    expect(contraste('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contraste('#777777', '#777777')).toBeCloseTo(1, 5);
    expect(luminancia('#FFFFFF')).toBeCloseTo(1, 5);
    expect(() => luminancia('verde')).toThrow('Color no válido');
  });

  test('el orden de los colores no cambia la relación', () => {
    expect(contraste(colores.texto, colores.fondo)).toBeCloseTo(contraste(colores.fondo, colores.texto), 10);
  });
});

describe('pares de color del sistema', () => {
  const filas = PARES_CONTRASTE.map((p) => ({ ...p, relacion: contraste(p.texto, p.fondo), exigido: p.minimo || 4.5 }));

  test.each(filas.map((f) => [f.uso, f]))('%s cumple AA', (_uso, f) => {
    expect(f.relacion).toBeGreaterThanOrEqual(f.exigido);
  });

  test('informe de contraste (evidencia de AT-07-001)', () => {
    const lineas = filas.map((f) => `| ${f.uso} | \`${f.texto}\` | \`${f.fondo}\` | ${f.relacion.toFixed(2)}:1 | ${f.exigido}:1 |`);
    console.log(`[contraste]\n| Uso | Texto | Fondo | Relación | Mínimo |\n|---|---|---|---|---|\n${lineas.join('\n')}`);
    expect(lineas).toHaveLength(PARES_CONTRASTE.length);
  });

  test('la tablilla de precio nunca lleva texto blanco (maíz con blanco no llega a 3:1)', () => {
    expect(contraste(colores.fondo, colores.maiz)).toBeLessThan(3);
    expect(contraste(colores.texto, colores.maiz)).toBeGreaterThanOrEqual(7);
  });
});

describe('tokens', () => {
  test('la paleta base tiene 6 colores con nombre', () => {
    expect(Object.keys(paleta)).toHaveLength(6);
  });

  test('toque mínimo de 48 dp y botón principal de 56 dp', () => {
    expect(toque.minimo).toBeGreaterThanOrEqual(48);
    expect(toque.boton).toBeGreaterThanOrEqual(56);
  });

  test('escala tipográfica creciente con mínimo legible de 15 sp y base de 18', () => {
    const escala = [texto.pequeno, texto.base, texto.titulo, texto.grande, texto.precio];
    expect(escala).toEqual([...escala].sort((a, b) => a - b));
    expect(texto.pequeno).toBeGreaterThanOrEqual(15);
    expect(texto.base).toBe(18);
  });

  test('los estilos de texto llevan familia, tamaño e interlínea y no fuerzan el peso', () => {
    for (const [nombre, estilo] of Object.entries(tipo)) {
      expect(estilo.fontFamily).toBeTruthy();
      expect(estilo.lineHeight).toBeGreaterThanOrEqual(estilo.fontSize);
      expect(estilo.fontWeight).toBeUndefined();
      expect(nombre).toBeTruthy();
    }
    expect(Object.values(fuentes).join(' ')).toMatch(/AtkinsonHyperlegible.*BricolageGrotesque/);
  });

  test('retícula de 4 (con un medio paso de 2) y radios con jerarquía', () => {
    for (const v of Object.values(espacio)) expect(v === espacio.xxs ? v : v % 4).toBe(v === espacio.xxs ? 2 : 0);
    expect(radio.tablilla).toBeLessThan(radio.control);
    expect(radio.control).toBeLessThan(radio.tarjeta);
  });

  test('se conservan las claves del tema anterior (las pantallas no rediseñadas siguen funcionando)', () => {
    for (const clave of ['primario', 'primarioClaro', 'texto', 'textoSecundario', 'fondo', 'superficie', 'borde', 'enLinea', 'enLineaTexto', 'sinSenal', 'sinSenalTexto', 'error']) {
      expect(colores[clave]).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(Object.keys(colores.mosaicos)).toEqual(['publicar', 'productos', 'pedidos', 'ventas', 'mensajes']);
  });
});
