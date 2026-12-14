import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FotoProducto } from '../src/componentes/TarjetaProducto';
import { FotoConRespaldo } from '../src/componentes/FotoConRespaldo';

// AT-08-002: respaldo de la foto del producto. Debajo siempre está el dibujo de la categoría; si la foto no carga
// (inexistente, dañada, error del servidor o sin conexión), se retira y nunca se muestra otra imagen.
describe('FotoProducto · respaldo profesional', () => {
  const imagen = () => screen.queryByTestId('foto-producto-imagen');

  test('sin foto: solo el respaldo de la categoría', async () => {
    await render(<FotoProducto uri={null} codigoCategoria="FRUTAS" />);
    expect(screen.getByTestId('foto-producto')).toBeTruthy();
    expect(imagen()).toBeNull();
  });

  test('con foto: la imagen va sobre el respaldo y usa exactamente esa dirección', async () => {
    await render(<FotoProducto uri="http://api.local/fotos/mora.jpg" codigoCategoria="FRUTAS" />);
    expect(screen.getByTestId('foto-producto')).toBeTruthy();
    expect(imagen().props.source).toEqual({ uri: 'http://api.local/fotos/mora.jpg' });
  });

  test('si la carga falla, se retira la imagen y queda el respaldo', async () => {
    await render(<FotoProducto uri="http://api.local/fotos/danada.jpg" codigoCategoria="TUBERCULOS" />);
    await fireEvent(imagen(), 'error', { nativeEvent: { error: 'decode' } });
    expect(imagen()).toBeNull();
    expect(screen.getByTestId('foto-producto')).toBeTruthy();
  });

  test('el fallo vale para esa foto: con otra dirección se vuelve a intentar', async () => {
    const { rerender } = await render(<FotoProducto uri="http://api.local/fotos/a.jpg" codigoCategoria="HORTALIZAS" />);
    await fireEvent(imagen(), 'error', { nativeEvent: { error: '500' } });
    expect(imagen()).toBeNull();
    await rerender(<FotoProducto uri="http://api.local/fotos/b.jpg" codigoCategoria="HORTALIZAS" />);
    expect(imagen().props.source).toEqual({ uri: 'http://api.local/fotos/b.jpg' });
    // Al volver a la dirección que falló se reintenta (el teléfono pudo recuperar la conexión).
    await rerender(<FotoProducto uri="http://api.local/fotos/a.jpg" codigoCategoria="HORTALIZAS" />);
    expect(imagen().props.source).toEqual({ uri: 'http://api.local/fotos/a.jpg' });
  });

  describe('nombre accesible (ficha)', () => {
    test('con foto se anuncia «Foto de <producto>»; si falla, «<producto>: sin foto»', async () => {
      await render(<FotoProducto uri="http://api.local/fotos/mora.jpg" codigoCategoria="FRUTAS" nombre="Mora de castilla" />);
      expect(screen.getByRole('image', { name: 'Foto de Mora de castilla' })).toBeTruthy();
      await fireEvent(imagen(), 'error', { nativeEvent: { error: '404' } });
      expect(screen.queryByRole('image', { name: 'Foto de Mora de castilla' })).toBeNull();
      expect(screen.getByRole('image', { name: 'Mora de castilla: sin foto' })).toBeTruthy();
    });

    test('sin dirección de foto se anuncia «<producto>: sin foto»', async () => {
      await render(<FotoProducto uri={null} codigoCategoria="TUBERCULOS" nombre="Yuca" />);
      expect(screen.getByRole('image', { name: 'Yuca: sin foto' })).toBeTruthy();
    });

    test('sin nombre (tarjeta, carrito, edición) no anuncia ninguna imagen: la nombra el contenedor', async () => {
      await render(<FotoProducto uri={null} codigoCategoria="FRUTAS" />);
      expect(screen.queryByRole('image')).toBeNull();
      expect(screen.getByTestId('foto-producto').props.accessibilityLabel).toBeUndefined();
    });
  });
});

// AT-11-001: el mismo respaldo para la foto de perfil (iniciales) y la del contenido reportado (icono).
describe('FotoConRespaldo · perfil y reporte', () => {
  const respaldo = <Text testID="respaldo">RP</Text>;
  const foto = () => screen.queryByTestId('foto');

  test('sin dirección: solo el respaldo', async () => {
    await render(<FotoConRespaldo uri={null} respaldo={respaldo} testID="foto" />);
    expect(foto()).toBeNull();
    expect(screen.getByTestId('respaldo')).toBeTruthy();
  });

  test('con dirección: la foto, con su nombre accesible', async () => {
    await render(<FotoConRespaldo uri="http://api.local/fotos/perfiles/rosa.jpg" respaldo={respaldo} accessibilityLabel="Foto de perfil" testID="foto" />);
    expect(foto().props.source).toEqual({ uri: 'http://api.local/fotos/perfiles/rosa.jpg' });
    expect(foto().props.accessibilityLabel).toBe('Foto de perfil');
    expect(screen.queryByTestId('respaldo')).toBeNull();
  });

  test('si la carga falla, queda el respaldo; con otra dirección se vuelve a intentar', async () => {
    const { rerender } = await render(<FotoConRespaldo uri="http://api.local/fotos/a.jpg" respaldo={respaldo} testID="foto" />);
    await fireEvent(foto(), 'error', { nativeEvent: { error: '404' } });
    expect(foto()).toBeNull();
    expect(screen.getByTestId('respaldo')).toBeTruthy();
    await rerender(<FotoConRespaldo uri="http://api.local/fotos/b.jpg" respaldo={respaldo} testID="foto" />);
    expect(foto().props.source).toEqual({ uri: 'http://api.local/fotos/b.jpg' });
  });
});
