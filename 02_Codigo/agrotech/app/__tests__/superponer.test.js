import { conCola } from '../src/sync/superponer';

/** R-27 (AT-05-002): lo que el productor ve sin señal refleja todas sus operaciones en cola, no solo precio y cantidad. */
const producto = { id: 'p1', nombre: 'Papa pastusa', descripcion: 'De esta semana', precio: 85000, stock: 20, estado: 'ACTIVA', version: 3 };
const op = (tipo, payload, extra = {}) => ({ id: `op-${Math.random()}`, idEntidad: 'p1', entidad: 'PRODUCTO', tipo, payload, estado: 'PENDIENTE', ...extra });

test('una edición en cola cambia nombre y descripción, además de precio y cantidad', () => {
  const r = conCola(producto, [op('EDITAR', { nombre: 'Papa criolla', descripcion: 'Recién cosechada', precio: 90000, version: 3 })]);
  expect(r).toMatchObject({ nombre: 'Papa criolla', descripcion: 'Recién cosechada', precio: 90000, stock: 20, estado: 'ACTIVA' });
  expect(r.sync).toMatchObject({ estado: 'PENDIENTE', tipo: 'EDITAR' });
});

test('pausar, reactivar y retirar en cola se reflejan en el estado', () => {
  expect(conCola(producto, [op('ESTADO', { accion: 'PAUSAR', version: 3 })]).estado).toBe('PAUSADA');
  expect(conCola({ ...producto, estado: 'PAUSADA' }, [op('ESTADO', { accion: 'REACTIVAR', version: 3 })]).estado).toBe('ACTIVA');
  expect(conCola({ ...producto, estado: 'PAUSADA', stock: 0 }, [op('ESTADO', { accion: 'REACTIVAR', version: 3 })]).estado).toBe('AGOTADA');
  expect(conCola(producto, [op('ESTADO', { accion: 'RETIRAR', version: 3 })]).estado).toBe('INACTIVA');
});

test('varias operaciones se aplican en orden; una pausa no se deshace al cambiar la cantidad', () => {
  const r = conCola(producto, [
    op('EDITAR', { precio: 80000, version: 3 }),
    op('ESTADO', { accion: 'PAUSAR', version: 3 }),
    op('EDITAR', { stock: 5, version: 3 }),
  ]);
  expect(r).toMatchObject({ precio: 80000, stock: 5, estado: 'PAUSADA' });
});

test('cantidad 0 deja la publicación activa como Agotada', () => {
  expect(conCola(producto, [op('EDITAR', { stock: 0, version: 3 })]).estado).toBe('AGOTADA');
});

test('una operación con error no se aplica (prevalece el servidor) pero se marca', () => {
  const r = conCola(producto, [op('EDITAR', { nombre: 'Otro', version: 2 }, { estado: 'CON_ERROR', error: { codigo: 'CONFLICTO_VERSION' } })]);
  expect(r).toMatchObject({ nombre: 'Papa pastusa', estado: 'ACTIVA' });
  expect(r.sync).toMatchObject({ estado: 'CON_ERROR' });
});

test('las operaciones de otros productos no se mezclan', () => {
  expect(conCola(producto, [{ ...op('EDITAR', { nombre: 'Ajeno' }), idEntidad: 'p2' }])).toBe(producto);
});
