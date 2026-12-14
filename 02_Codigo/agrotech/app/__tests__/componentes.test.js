/**
 * AT-07-001 (intento 2, B-1 de REVIEW-1) · Pruebas de render y accesibilidad de los componentes base del sistema de diseño:
 * rol, nombre accesible, estado, área táctil mínima (48 dp; 56 dp en botones principales) y escalado de texto.
 * Las medidas se leen del estilo aplicado al elemento nativo (StyleSheet.flatten), no de las constantes del tema.
 */
import { StyleSheet, Text, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { BotonGrande } from '../src/componentes/BotonGrande';
import { CampoTexto } from '../src/componentes/CampoTexto';
import { Cantidad } from '../src/componentes/Cantidad';
import { Precio } from '../src/componentes/Precio';
import { EtiquetaEstado } from '../src/componentes/EtiquetaEstado';
import { EstadoVacio } from '../src/componentes/EstadoVacio';
import { Aviso } from '../src/componentes/Aviso';
import { Icono } from '../src/componentes/Icono';
import { BotonAtras } from '../src/componentes/encabezado';
import { TarjetaProducto } from '../src/componentes/TarjetaProducto';
import { anchoUtil } from '../src/hooks/useEstrecho';
import { grosor, medida, toque } from '../src/tema/tema';

const mockAtras = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockAtras }) }));

const estilo = (el) => StyleSheet.flatten(el.props.style) || {};
const MINIMO = 48;

/** Alto (y ancho, si se pide) mínimos que garantiza el estilo del control. */
function medidas(el) {
  const s = estilo(el);
  return { alto: s.minHeight ?? s.height ?? 0, ancho: s.minWidth ?? s.width ?? 0 };
}

const PRODUCTO = {
  id: 'p1', nombre: 'Papa pastusa', categoria: 'TUBERCULOS', unidad: 'bulto', precio: 85000, stock: 20,
  municipio: 'Silos', miniaturaUrl: null, estado: 'ACTIVA',
};

describe('BotonGrande', () => {
  test('rol de botón, nombre accesible = título y alto mínimo de 56 dp', async () => {
    const alTocar = jest.fn();
    await render(<BotonGrande titulo="Confirmar pedido" icono="carrito" onPress={alTocar} />);
    const boton = screen.getByRole('button', { name: 'Confirmar pedido' });
    expect(medidas(boton).alto).toBeGreaterThanOrEqual(toque.boton);
    expect(toque.boton).toBeGreaterThanOrEqual(56);
    await fireEvent.press(boton);
    expect(alTocar).toHaveBeenCalledTimes(1);
  });

  test('deshabilitado: lo anuncia y no responde al toque', async () => {
    const alTocar = jest.fn();
    await render(<BotonGrande titulo="Pagar en línea" deshabilitado onPress={alTocar} />);
    const boton = screen.getByRole('button', { name: 'Pagar en línea', disabled: true });
    await fireEvent.press(boton);
    expect(alTocar).not.toHaveBeenCalled();
  });

  test('el icono es decorativo: el único elemento accesible es el botón', async () => {
    await render(<BotonGrande titulo="Agregar al carrito" icono="agregarCarrito" />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryAllByRole('image')).toHaveLength(0);
  });
});

describe('CampoTexto', () => {
  test('etiqueta visible asociada al campo y alto mínimo de 48 dp', async () => {
    await render(<CampoTexto etiqueta="Punto de entrega" value="" onChangeText={() => {}} />);
    expect(screen.getByText('Punto de entrega')).toBeOnTheScreen();
    const campo = screen.getByLabelText('Punto de entrega');
    expect(campo.type).toBe('TextInput');
    expect(medidas(campo).alto).toBeGreaterThanOrEqual(MINIMO);
  });

  test('el error se ve, se anuncia y queda en la ayuda del campo', async () => {
    await render(<CampoTexto etiqueta="Correo" value="x" error="Escriba un correo válido." onChangeText={() => {}} />);
    const error = screen.getByText('Escriba un correo válido.');
    expect(error.props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByLabelText('Correo').props.accessibilityHint).toBe('Escriba un correo válido.');
  });

  test('secreto: botón «Mostrar contraseña» de 48 × 48 dp que cambia a «Ocultar»', async () => {
    await render(<CampoTexto etiqueta="Contraseña" secreto value="" onChangeText={() => {}} />);
    const mostrar = screen.getByRole('button', { name: 'Mostrar contraseña' });
    expect(medidas(mostrar).alto).toBeGreaterThanOrEqual(MINIMO);
    expect(medidas(mostrar).ancho).toBeGreaterThanOrEqual(MINIMO);
    await fireEvent.press(mostrar);
    expect(screen.getByRole('button', { name: 'Ocultar contraseña' })).toBeOnTheScreen();
  });
});

describe('Cantidad', () => {
  test('«Restar» y «Sumar» son botones con nombre y de al menos 48 × 48 dp', async () => {
    const cambiar = jest.fn();
    await render(<Cantidad etiqueta="Cantidad" valor="2" onCambiar={cambiar} />);
    for (const nombre of ['Restar 1', 'Sumar 1']) {
      const boton = screen.getByRole('button', { name: nombre });
      expect(medidas(boton).alto).toBeGreaterThanOrEqual(MINIMO);
      expect(medidas(boton).ancho).toBeGreaterThanOrEqual(MINIMO);
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Sumar 1' }));
    expect(cambiar).toHaveBeenLastCalledWith('3');
    await fireEvent.press(screen.getByRole('button', { name: 'Restar 1' }));
    expect(cambiar).toHaveBeenLastCalledWith('1');
  });

  test('el campo tiene nombre accesible, crece con la letra (alto mínimo, no fijo) y anuncia el error', async () => {
    await render(<Cantidad etiqueta="Cantidad" etiquetaAccesible="Cantidad de Papa pastusa" valor="0" error="Mínimo 1" onCambiar={() => {}} />);
    const campo = screen.getByLabelText('Cantidad de Papa pastusa');
    expect(estilo(campo).minHeight).toBeGreaterThanOrEqual(MINIMO);
    expect(estilo(campo).height).toBeUndefined();
    expect(campo.props.accessibilityHint).toBe('Mínimo 1');
    expect(screen.getByText('Mínimo 1')).toBeOnTheScreen();
  });
});

describe('Precio', () => {
  test('una sola etiqueta accesible con la cifra y la unidad («por bulto»)', async () => {
    await render(<Precio valor={85000} unidad="bulto" />);
    expect(screen.getByRole('text', { name: /^\$\s?85\.000 por bulto$/ })).toBeOnTheScreen();
  });

  test('con prefijo (total) lo incluye en la etiqueta', async () => {
    await render(<Precio valor={170000} prefijo="Total" tamano="grande" />);
    expect(screen.getByRole('text', { name: /^Total \$\s?170\.000$/ })).toBeOnTheScreen();
  });
});

describe('EtiquetaEstado', () => {
  test('el estado se dice con palabras (no solo con color) y el icono es decorativo', async () => {
    await render(<EtiquetaEstado tipo="exito" texto="Pagado en línea" testID="etq" />);
    expect(screen.getByText('Pagado en línea')).toBeOnTheScreen();
    expect(screen.queryAllByRole('image')).toHaveLength(0);
  });

  test('un tipo desconocido cae en «neutro» sin romperse', async () => {
    await render(<EtiquetaEstado tipo="raro" texto="Sin estado" />);
    expect(screen.getByText('Sin estado')).toBeOnTheScreen();
  });
});

describe('EstadoVacio', () => {
  test('título como encabezado, mensaje y acciones', async () => {
    await render(
      <EstadoVacio titulo="No hay productos" mensaje="Pruebe con otro municipio.">
        <BotonGrande titulo="Quitar filtros" variante="secundario" />
      </EstadoVacio>,
    );
    expect(screen.getByRole('header', { name: 'No hay productos' })).toBeOnTheScreen();
    expect(screen.getByText('Pruebe con otro municipio.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Quitar filtros' })).toBeOnTheScreen();
  });
});

describe('Aviso', () => {
  test('rol «alert» con región viva y el mensaje como texto (los errores se anuncian)', async () => {
    await render(<Aviso tipo="error" mensaje="No se pudo confirmar el pedido." testID="aviso" />);
    const aviso = screen.getByTestId('aviso');
    expect(aviso.props.accessibilityRole).toBe('alert');
    expect(aviso.props.accessibilityLiveRegion).toBe('assertive');
    expect(screen.getByText('No se pudo confirmar el pedido.')).toBeOnTheScreen();
  });

  test('cada tipo lleva su franja lateral con el grosor del tema', async () => {
    for (const tipo of ['error', 'info', 'exito', 'sinSenal']) {
      await render(<Aviso tipo={tipo} mensaje={tipo} testID={`aviso-${tipo}`} />);
      const s = estilo(screen.getByTestId(`aviso-${tipo}`));
      expect(s.borderLeftWidth).toBe(grosor.franja);
      expect(s.borderWidth).toBe(grosor.fino);
    }
  });
});

describe('Icono', () => {
  test('decorativo: oculto a los lectores de pantalla', async () => {
    await render(<Icono nombre="carrito" testID="ic" />);
    expect(screen.queryByTestId('ic')).toBeNull();
    expect(screen.getByTestId('ic', { includeHiddenElements: true })).toBeTruthy();
  });

  test('con etiqueta: imagen con ese nombre', async () => {
    await render(<Icono nombre="verificado" etiqueta="Productora verificada" />);
    expect(screen.getByRole('image', { name: 'Productora verificada' })).toBeOnTheScreen();
  });
});

describe('BotonAtras (cabecera)', () => {
  test('se llama «Atrás», mide 48 × 48 dp y vuelve a la pantalla anterior', async () => {
    await render(<BotonAtras canGoBack />);
    const atras = screen.getByRole('button', { name: 'Atrás' });
    expect(medidas(atras).alto).toBeGreaterThanOrEqual(MINIMO);
    expect(medidas(atras).ancho).toBeGreaterThanOrEqual(MINIMO);
    await fireEvent.press(atras);
    expect(mockAtras).toHaveBeenCalledTimes(1);
  });

  test('sin pantalla anterior no se muestra', async () => {
    await render(<BotonAtras canGoBack={false} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('TarjetaProducto', () => {
  test('una sola etiqueta accesible con nombre, precio por unidad, cantidad y municipio', async () => {
    const abrir = jest.fn();
    await render(<TarjetaProducto producto={PRODUCTO} onPress={abrir} />);
    const botones = screen.getAllByRole('button');
    expect(botones).toHaveLength(1);
    expect(botones[0].props.accessibilityLabel).toMatch(/^Papa pastusa, \$\s?85\.000 por bulto, 20 disponibles, Silos$/);
    await fireEvent.press(botones[0]);
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  test('con «Cerca de mí» añade la distancia a la etiqueta', async () => {
    await render(<TarjetaProducto producto={{ ...PRODUCTO, distanciaKm: 3.5 }} onPress={() => {}} />);
    expect(screen.getByRole('button').props.accessibilityLabel).toMatch(/Silos, a 3,5 km$/);
  });

  test('el nombre y el municipio no se cortan (sin límite de líneas)', async () => {
    const largo = { ...PRODUCTO, nombre: 'Papa pastusa de páramo lavada y seleccionada para mercado', municipio: 'San José de Cúcuta' };
    await render(<TarjetaProducto producto={largo} onPress={() => {}} />);
    for (const t of [largo.nombre, largo.municipio]) {
      expect(screen.getByText(t, { includeHiddenElements: true }).props.numberOfLines).toBeUndefined();
    }
  });
});

/**
 * Escalado de texto: el tamaño de letra del teléfono (hasta 200 % o más) debe llegar a todo texto. Ningún componente base
 * lo desactiva (`allowFontScaling={false}`) ni lo limita por debajo del doble (`maxFontSizeMultiplier` < 2).
 * Los glifos de icono se excluyen: el juego de iconos fija su tamaño en dp, como corresponde a un dibujo.
 */
describe('escalado de texto', () => {
  function nodosDeTexto(arbol) {
    const salida = [];
    const visitar = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(visitar); return; }
      if (n.type === 'Text' || n.type === 'TextInput') {
        const familia = String((StyleSheet.flatten(n.props.style) || {}).fontFamily || '');
        if (!/material/i.test(familia)) salida.push(n);
      }
      (n.children || []).forEach(visitar);
    };
    visitar(arbol);
    return salida;
  }

  test('ningún componente base desactiva ni limita por debajo de 2 el escalado de la letra', async () => {
    await render(
      <View>
        <BotonGrande titulo="Confirmar pedido" icono="carrito" />
        <CampoTexto etiqueta="Contraseña" secreto error="Obligatoria" value="" onChangeText={() => {}} />
        <Cantidad etiqueta="Cantidad" valor="1" sufijo="bultos" error="Máximo 20" onCambiar={() => {}} />
        <Precio valor={85000} unidad="bulto" prefijo="Total" tamano="grande" />
        <EtiquetaEstado tipo="pendiente" texto="Pendiente por sincronizar" />
        <EstadoVacio titulo="Sin resultados" mensaje="Pruebe otra búsqueda." />
        <Aviso tipo="sinSenal" mensaje="Sin señal" />
        <BotonAtras canGoBack />
        <TarjetaProducto producto={{ ...PRODUCTO, sync: { estado: 'CON_ERROR', error: { mensaje: 'Foto muy pesada' } } }} mostrarEstado onPress={() => {}} />
        <Text>Control</Text>
      </View>,
    );
    const nodos = nodosDeTexto(screen.toJSON());
    expect(nodos.length).toBeGreaterThan(20);
    const problemas = nodos
      .filter((n) => n.props.allowFontScaling === false || (n.props.maxFontSizeMultiplier > 0 && n.props.maxFontSizeMultiplier < 2))
      .map((n) => JSON.stringify(n.props.children ?? n.props.accessibilityLabel));
    expect(problemas).toEqual([]);
  });

  test('ancho útil: un teléfono de 412 dp con la letra al 200 % cuenta como estrecho (206 dp de texto)', () => {
    expect(anchoUtil({ width: 412, fontScale: 2 })).toBe(206);
    expect(anchoUtil({ width: 412, fontScale: 2 })).toBeLessThan(medida.anchoEstrecho);
    expect(anchoUtil({ width: 412, fontScale: 1 })).toBeGreaterThanOrEqual(medida.anchoEstrecho);
    expect(anchoUtil({ width: 360, fontScale: 1 })).toBeGreaterThanOrEqual(medida.anchoEstrecho);
    expect(anchoUtil({ width: 400, fontScale: 0 })).toBe(400); // sin dato de escala se toma 1
  });

  test('los textos de los componentes base no se truncan con límite de líneas', async () => {
    await render(
      <View>
        <Cantidad etiqueta="Cantidad" valor="1" sufijo="canastillas de plátano" onCambiar={() => {}} />
        <TarjetaProducto producto={PRODUCTO} onPress={() => {}} />
        <EtiquetaEstado tipo="info" texto="Enviando…" />
      </View>,
    );
    const truncados = nodosDeTexto(screen.toJSON()).filter((n) => n.type === 'Text' && n.props.numberOfLines);
    expect(truncados.map((n) => n.props.children)).toEqual([]);
  });
});
