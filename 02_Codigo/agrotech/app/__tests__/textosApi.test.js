/**
 * AT-08-001: la bitácora y los avisos muestran en palabras lo que la API envía como códigos o con emojis.
 */
import { textoDeAviso, textoDeCodigo } from '../src/utilidades/formato';
import { textoResultado } from '../src/pantallas/administrador/RevisarReporte';

test('el resultado de un reporte decidido se lee en palabras, sin el código de la API', () => {
  expect(textoResultado({ decision: 'OCULTAR', resolucion: 'El precio supera el doble.' })).toBe('Contenido ocultado. El precio supera el doble.');
  expect(textoResultado({ decision: 'DESESTIMAR', resolucion: '' })).toBe('Reporte desestimado');
  expect(textoResultado({ decision: 'SUSPENDER', resolucion: 'Fraude.' })).toBe('Cuenta suspendida. Fraude.');
  expect(textoResultado({ decision: 'OTRO_CASO', resolucion: null })).toBe('Otro caso');
});

describe('textoDeCodigo (bitácora)', () => {
  test('frases conocidas', () => {
    expect(textoDeCodigo('INICIO_SESION')).toBe('Inicio de sesión');
    expect(textoDeCodigo('RECUPERAR_CONTRASENA')).toBe('Recuperación de contraseña');
    expect(textoDeCodigo('SOLICITUD_SUPRESION')).toBe('Solicitud de supresión de datos');
  });

  test('prefijos de moderación, pago y producto', () => {
    expect(textoDeCodigo('MODERACION_OCULTAR')).toBe('Moderación: ocultar');
    expect(textoDeCodigo('PAGO_INTENTO_VENCIDO')).toBe('Pago: intento vencido');
    expect(textoDeCodigo('PRODUCTO_PAUSAR')).toBe('Producto: pausar');
  });

  test('lo demás se lee palabra por palabra, con tildes y sin mayúsculas sostenidas', () => {
    expect(textoDeCodigo('EXITOSO')).toBe('Exitoso');
    expect(textoDeCodigo('CODIGO_ENVIADO')).toBe('Código enviado');
    expect(textoDeCodigo('CONTRASENA_RESTABLECIDA')).toBe('Contraseña restablecida');
    expect(textoDeCodigo('REPORTE_CREADO')).toBe('Reporte creado');
    expect(textoDeCodigo(null)).toBe('');
  });
});

describe('textoDeAviso (bandeja de avisos)', () => {
  test('quita los emojis del título', () => {
    expect(textoDeAviso('\u{1F4E6} Pedido entregado')).toBe('Pedido entregado');
    expect(textoDeAviso('✅ Pedido aceptado')).toBe('Pedido aceptado');
    expect(textoDeAviso('\u{1F69A} Pedido en camino')).toBe('Pedido en camino');
    expect(textoDeAviso(`${String.fromCodePoint(0x2714, 0xfe0f)} Listo`)).toBe('Listo'); // con selector de variante
  });

  test('corrige el punto doble de un nombre abreviado sin tocar los puntos suspensivos', () => {
    expect(textoDeAviso('Califique a Rosa P..')).toBe('Califique a Rosa P.');
    expect(textoDeAviso('Enviando...')).toBe('Enviando...');
    expect(textoDeAviso('Rosa P. aceptó su pedido.')).toBe('Rosa P. aceptó su pedido.');
  });

  test('sin texto devuelve vacío', () => {
    expect(textoDeAviso(undefined)).toBe('');
  });
});
