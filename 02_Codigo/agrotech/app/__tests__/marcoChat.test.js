import { reservaInferiorChat } from '../src/componentes/MarcoChat';

describe('M01 · espacio del compositor alrededor del IME', () => {
  test.each([24, 48])('edge-to-edge con barra inferior de %s dp', (inferior) => {
    expect(reservaInferiorChat({ teclado: 280, inferior, altoCerrado: 770, altoActual: 770 })).toBe(280 + inferior);
    expect(reservaInferiorChat({ teclado: 280, inferior, altoCerrado: 770, altoActual: 490 - inferior })).toBe(0);
    expect(reservaInferiorChat({ teclado: 280, inferior, altoCerrado: 770, altoActual: 640 })).toBe(150 + inferior);
  });
});
