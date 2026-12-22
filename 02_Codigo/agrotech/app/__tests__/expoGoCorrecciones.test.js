/**
 * AT-15-005 · Correcciones observadas en el teléfono con Expo Go.
 * D1: el teclado tapaba los campos en Android (KeyboardAvoidingView solo actuaba en iOS).
 * D2: la subida de fotos fallaba con expo/fetch (partes { uri, name, type } de React Native) y el producto quedaba en la cola.
 */
import fs from 'node:fs';
import path from 'node:path';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { api, ErrorApi } from '../src/api/cliente';
import { esTemporal } from '../src/sync/motor';
import { comportamientoTeclado } from '../src/tema/pantalla';

function respuesta(status, cuerpo) {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(cuerpo) };
}

const FOTOS = { foto: { uri: 'file:///cache/foto.jpg' }, miniatura: { uri: 'file:///cache/mini.jpg' } };

beforeEach(() => { global.__archivosAbiertos = []; });
afterEach(() => { global.__archivosInexistentes = undefined; global.__archivosAbiertos = undefined; });

/** El FormData del entorno de pruebas es el estándar (como el de expo/fetch): solo admite Blob o File como archivo. */
const archivoDe = (fd, campo) => fd.get(campo);

describe('D2 · subida de fotos compatible con expo/fetch', () => {
  test('la publicación envía la foto y la miniatura como archivos (File de expo-file-system), no como { uri, name, type }', async () => {
    global.fetch = jest.fn(async () => respuesta(201, { producto: { id: 'p1' } }));
    await api.publicarProducto({ id: 'p1', nombre: 'Pepino' }, FOTOS);
    const [url, opciones] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/productos$/);
    expect(opciones.method).toBe('POST');
    expect(global.__archivosAbiertos).toEqual(['file:///cache/foto.jpg', 'file:///cache/mini.jpg']);
    expect(archivoDe(opciones.body, 'foto')).toBeInstanceOf(Blob);
    expect(archivoDe(opciones.body, 'foto').name).toBe('foto.jpg');
    expect(archivoDe(opciones.body, 'miniatura')).toBeInstanceOf(Blob);
    expect(archivoDe(opciones.body, 'miniatura').name).toBe('miniatura.jpg');
    expect(archivoDe(opciones.body, 'foto').size).toBeGreaterThan(0);
    expect(JSON.parse(opciones.body.get('datos'))).toEqual({ id: 'p1', nombre: 'Pepino' });
    expect(opciones.headers['Content-Type']).toBeUndefined(); // el boundary lo pone el motor de red
  });

  test('la foto de perfil también se envía como archivo', async () => {
    global.fetch = jest.fn(async () => respuesta(200, { usuario: {} }));
    await api.cambiarFotoPerfil('file:///cache/perfil.jpg');
    const [url, opciones] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/perfil\/foto$/);
    expect(opciones.method).toBe('PUT');
    expect(global.__archivosAbiertos).toEqual(['file:///cache/perfil.jpg']);
    expect(archivoDe(opciones.body, 'foto')).toBeInstanceOf(Blob);
  });

  test('el doble de File cumple la interfaz Blob que exige FormData en Jest', () => {
    expect(new File('file:///x.jpg')).toBeInstanceOf(Blob);
  });

  test('si la foto ya no está en el teléfono no se toma por falta de señal ni sale petición', async () => {
    global.__archivosInexistentes = new Set(['file:///cache/foto.jpg']);
    global.fetch = jest.fn();
    const e = await api.publicarProducto({ id: 'p1' }, FOTOS).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorApi);
    expect(e.codigo).toBe('FOTO_NO_DISPONIBLE');
    expect(e.codigo).not.toBe('SIN_CONEXION');
    expect(e.detalles.campos.foto).toBeTruthy();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('la cola no reintenta para siempre una publicación sin foto: queda con error', () => {
    expect(esTemporal(new ErrorApi(400, 'FOTO_NO_DISPONIBLE', 'x'))).toBe(false);
    expect(esTemporal(new ErrorApi(0, 'SIN_CONEXION', 'x'))).toBe(true);
  });


  test('una miniatura ausente impide enviar aunque la foto principal exista', async () => {
    global.__archivosInexistentes = new Set([FOTOS.miniatura.uri]);
    global.fetch = jest.fn();
    await expect(api.publicarProducto({ id: 'p1' }, FOTOS)).rejects.toMatchObject({
      codigo: 'FOTO_NO_DISPONIBLE', detalles: { campos: { miniatura: expect.any(String) } },
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('web mantiene el Blob y el nombre JPEG del multipart', async () => {
    const sistema = Platform.OS;
    Platform.OS = 'web';
    try {
      const jpeg = new Blob(['jpeg de prueba'], { type: 'image/jpeg' });
      global.fetch = jest.fn()
        .mockResolvedValueOnce({ ok: true, blob: async () => jpeg })
        .mockResolvedValueOnce(respuesta(200, { usuario: {} }));
      await api.cambiarFotoPerfil('blob:foto-local');
      expect(global.fetch.mock.calls[0][0]).toBe('blob:foto-local');
      const [, opciones] = global.fetch.mock.calls[1];
      const foto = opciones.body.get('foto');
      expect(foto).toBeInstanceOf(Blob);
      expect(foto.name).toBe('perfil.jpg');
      expect(foto.type).toBe('image/jpeg');
      expect(opciones.headers).not.toHaveProperty('Content-Type');
    } finally {
      Platform.OS = sistema;
    }
  });

  test('un fallo de red real sigue siendo SIN_CONEXION (la publicación va a la cola)', async () => {
    global.fetch = jest.fn(async () => { throw new TypeError('Network request failed'); });
    const e = await api.publicarProducto({ id: 'p1' }, FOTOS).catch((x) => x);
    expect(e.codigo).toBe('SIN_CONEXION');
  });
});

describe('D1 · el teclado no tapa los campos', () => {
  test('el comportamiento compartido es padding en el teléfono (Android e iOS)', () => {
    expect(comportamientoTeclado).toBe('padding');
  });

  const SRC = path.join(__dirname, '..', 'src');
  const CON_TECLADO = [
    'app/(auth)/iniciar-sesion.js', 'app/(auth)/recuperar.js', 'app/(auth)/registro.js', 'app/consumidor/carrito.js',
    'app/productor/publicar.js', 'componentes/MarcoChat.js', 'componentes/PantallaPerfil.js',
    'componentes/PantallaReportar.js', 'pantallas/productor/EditarProducto.js', 'componentes/ZonaTeclado.js',
  ];
  const ENVUELTAS = [
    'componentes/PantallaPrivacidad.js', 'pantallas/administrador/RevisarReporte.js', 'pantallas/administrador/UsuarioAdmin.js',
    'pantallas/productor/PedidoProductor.js', 'pantallas/consumidor/PedidoConsumidor.js',
  ];

  test.each(CON_TECLADO)('%s usa el comportamiento compartido', (archivo) => {
    const codigo = fs.readFileSync(path.join(SRC, archivo), 'utf8');
    expect(codigo).toMatch(/behavior=\{comportamientoTeclado\}/);
  });

  test.each(ENVUELTAS)('%s envuelve su contenido en ZonaTeclado', (archivo) => {
    const codigo = fs.readFileSync(path.join(SRC, archivo), 'utf8');
    expect(codigo).toMatch(/<ZonaTeclado>/);
    expect(codigo).toMatch(/<\/ZonaTeclado>/);
  });

  test('ninguna pantalla deja el teclado solo para iOS', () => {
    const pendientes = [];
    const recorrer = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) recorrer(abs);
        else if (/\.js$/.test(e.name) && /KeyboardAvoidingView[^>]*behavior=\{Platform\.OS === 'ios'/.test(fs.readFileSync(abs, 'utf8'))) pendientes.push(abs);
      }
    };
    recorrer(SRC);
    expect(pendientes).toEqual([]);
  });
});
