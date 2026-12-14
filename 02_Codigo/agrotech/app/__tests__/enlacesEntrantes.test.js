import { rutaDeEnlace } from '../src/navegacion/enlacesEntrantes';
import { redirectSystemPath } from '../src/app/+native-intent';

/**
 * Objetivo 7 (AT-05-002) · Enlaces profundos con el esquema agrotech: un enlace externo solo abre rutas públicas declaradas,
 * con ids validados y sin parámetros arbitrarios. Lo demás lleva al inicio (y la sesión decide a dónde va cada rol).
 */
describe('rutaDeEnlace', () => {
  test.each([
    ['agrotech://consumidor/pago?id=tx-9', '/consumidor/pago?id=tx-9'],
    ['agrotech://consumidor/pago?id=tx-9&status=APPROVED&x=1', '/consumidor/pago?id=tx-9'],
    ['/consumidor/pago?id=1292-1602113476-10985', '/consumidor/pago?id=1292-1602113476-10985'],
    ['agrotech://consumidor', '/consumidor'],
    ['agrotech://consumidor/producto/7f9c2b1e-0000-4000-8000-000000000001', '/consumidor/producto/7f9c2b1e-0000-4000-8000-000000000001'],
    ['agrotech://consumidor/productor/u-rosa', '/consumidor/productor/u-rosa'],
    ['agrotech://consumidor/pedidos', '/consumidor/pedidos'],
    ['agrotech://consumidor/pedido/ped-1a2b3c4d', '/consumidor/pedido/ped-1a2b3c4d'],
    ['agrotech://productor/pedido/ped-1a2b3c4d/', '/productor/pedido/ped-1a2b3c4d'],
    ['agrotech://productor/pedidos', '/productor/pedidos'],
    ['agrotech://iniciar-sesion', '/iniciar-sesion'],
    ['/registro', '/registro'],
    ['agrotech://recuperar?correo=x@y.co', '/recuperar'], // sin parámetros arbitrarios
    ['agrotech://', '/'],
    ['/', '/'],
  ])('%s → %s', (entrada, salida) => {
    expect(rutaDeEnlace(entrada)).toBe(salida);
  });

  test.each([
    'agrotech://consumidor/privacidad', // solicitud de supresión de la cuenta
    'agrotech://productor/privacidad',
    'agrotech://consumidor/reportar?tipo=PRODUCTO&id=p1&titulo=Texto%20falso',
    'agrotech://administrador',
    'agrotech://administrador/usuario/u-rosa',
    'agrotech://productor/editar/p1',
    'agrotech://productor/publicar',
    'agrotech://consumidor/pedido/../../administrador',
    'agrotech://consumidor/pedido/ped%2F..%2Fx',
    `agrotech://consumidor/producto/${'a'.repeat(65)}`,
    'agrotech://consumidor/pago?id=../../admin',
    'agrotech://consumidor/pago',
    'https://malicioso.example/consumidor/pedidos',
    'otraapp://consumidor/pedidos',
    'javascript:alert(1)',
    '',
    null,
    '%E0%A4%A',
  ])('%s → / (no permitido)', (entrada) => {
    expect(rutaDeEnlace(entrada)).toBe('/');
  });
});

test('+native-intent aplica la lista permitida y nunca lanza', () => {
  expect(redirectSystemPath({ path: 'agrotech://consumidor/pago?id=tx-1', initial: true })).toBe('/consumidor/pago?id=tx-1');
  expect(redirectSystemPath({ path: 'agrotech://consumidor/privacidad', initial: false })).toBe('/');
  expect(redirectSystemPath({ path: { no: 'es texto' }, initial: true })).toBe('/');
});
