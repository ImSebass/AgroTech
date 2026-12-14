import {
  idTransaccionDeRetorno, idTransaccionDeUrlInicial, idTransaccionValido, olvidarPagoEnCurso, pagoEnCurso, recordarPagoEnCurso, resultadoDeVerificacion,
} from '../src/pagos/resultadoPago';
import { reiniciarBaseLocalParaPruebas } from '../src/local/baseLocal';

beforeEach(() => reiniciarBaseLocalParaPruebas());

describe('AT-05-001 · Enlace de retorno de Wompi', () => {
  test('extrae el id de la transacción de agrotech://pago?id=…', () => {
    expect(idTransaccionDeRetorno('agrotech://pago?id=1292-1602113476-10985')).toBe('1292-1602113476-10985');
    expect(idTransaccionDeRetorno('agrotech://pago?env=test&id=tx_1')).toBe('tx_1');
  });

  test('URL de arranque: solo el retorno de pago cuenta (también con el prefijo de Expo Go)', () => {
    expect(idTransaccionDeUrlInicial('agrotech://consumidor/pago?id=tx-9')).toBe('tx-9');
    expect(idTransaccionDeUrlInicial('exp://192.168.0.5:8081/--/consumidor/pago?id=tx-9')).toBe('tx-9');
    expect(idTransaccionDeUrlInicial('agrotech://consumidor/pedidos?id=tx-9')).toBeNull();
    expect(idTransaccionDeUrlInicial('agrotech://consumidor/pago')).toBeNull();
    expect(idTransaccionDeUrlInicial(null)).toBeNull();
  });

  test('sin id, con un id malformado o sin URL devuelve null', () => {
    expect(idTransaccionDeRetorno('agrotech://pago')).toBeNull();
    expect(idTransaccionDeRetorno('agrotech://pago?id=')).toBeNull();
    expect(idTransaccionDeRetorno('agrotech://pago?id=../../admin')).toBeNull();
    expect(idTransaccionDeRetorno(`agrotech://pago?id=${'a'.repeat(65)}`)).toBeNull();
    expect(idTransaccionDeRetorno(undefined)).toBeNull();
    expect(idTransaccionValido(['tx-1'])).toBeNull();
  });
});

describe('AT-05-001 · Resultado mostrado (lo decide el backend)', () => {
  test.each([
    ['APROBADO', 'APROBADO', 'exito', /Pago aprobado/],
    ['RECHAZADO', 'RECHAZADO', 'error', /rechazado/],
    ['ANULADO', 'ANULADO', 'error', /anulado/],
    ['PENDIENTE', 'PENDIENTE', 'sinSenal', /Todavía no hay respuesta/],
  ])('estadoPago %s → %s', (estadoPago, estado, tipo, texto) => {
    const r = resultadoDeVerificacion({ estadoPago, consultado: true }, null);
    expect(r).toMatchObject({ estado, tipo });
    expect(r.mensaje).toMatch(texto);
  });

  test('sin conexión: no inventa un estado y tranquiliza sobre el dinero', () => {
    const r = resultadoDeVerificacion(null, { codigo: 'SIN_CONEXION', mensaje: 'x' });
    expect(r.estado).toBe('SIN_CONEXION');
    expect(r.mensaje).toMatch(/no se pierde/);
  });

  test('otro error del servidor muestra su mensaje', () => {
    expect(resultadoDeVerificacion(null, { codigo: 'TRANSACCION_AJENA', mensaje: 'La transacción no corresponde a este pedido.' }))
      .toMatchObject({ estado: 'ERROR', mensaje: 'La transacción no corresponde a este pedido.' });
  });
});

describe('AT-05-001 · Pago en curso (recuperación tras cerrar la app)', () => {
  test('recuerda y olvida el pedido cuyo pago se abrió', async () => {
    expect(await pagoEnCurso()).toBeNull();
    await recordarPagoEnCurso('ped-1a2b3c4d');
    expect(await pagoEnCurso()).toBe('ped-1a2b3c4d');
    await olvidarPagoEnCurso();
    expect(await pagoEnCurso()).toBeNull();
  });
});
