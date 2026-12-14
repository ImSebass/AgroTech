import { act, renderRouter, screen, fireEvent, waitFor } from 'expo-router/testing-library';
import { establecerToken } from '../src/api/cliente';
import * as baseLocalModulo from '../src/local/baseLocal';
import { apiFalsa, sesionDe, usuarioAndres, usuarioRosa } from './apiFalsa';

const { baseLocal, enTransaccion, guardarMeta, leerMeta } = baseLocalModulo;
const CLAVE = 'agrotech.sesion';
const almacen = () => global.__almacenSeguro;

beforeEach(() => {
  almacen()?.clear();
  establecerToken(null);
});

// renderRouter devuelve una promesa (RNTL 14) a la que expo-router agrega getPathname().
async function abrirApp() {
  const render = await renderRouter('./src/app', { initialUrl: '/' });
  await waitFor(() => expect(screen.queryByLabelText('Cargando')).toBeNull());
  return { getPathname: () => render.getPathname() };
}

async function entrarComo(usuario) {
  await fireEvent.press(screen.getByRole('button', { name: 'Iniciar sesión' }));
  await fireEvent.changeText(await screen.findByLabelText('Correo o celular'), usuario.correo);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'cosecha2026');
  await fireEvent.press(screen.getByRole('button', { name: 'Ingresar' }));
}

describe('Navegación por rol con sesión real (AGRO-3 · AGRO-5)', () => {
  test('sin sesión se muestra la bienvenida', async () => {
    apiFalsa();
    const app = await abrirApp();
    expect(app.getPathname()).toBe('/');
    expect(screen.getByText('Crear cuenta')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('estado-servidor')).toHaveTextContent(/^Servidor: conectado \(http.*\) · migración 001/));
  });

  test('el productor inicia sesión, llega a sus accesos y el token queda en el almacén seguro', async () => {
    const llamadas = apiFalsa({ 'POST /auth/sesion': () => [200, sesionDe(usuarioRosa)] });
    const app = await abrirApp();
    await entrarComo(usuarioRosa);
    await waitFor(() => expect(app.getPathname()).toBe('/productor'));
    expect(screen.getByText('Hola, Rosa')).toBeTruthy();
    for (const t of ['Publicar producto', 'Mis productos', 'Mis pedidos', 'Mis ventas', 'Mensajes']) expect(screen.getByText(t)).toBeTruthy();

    const login = llamadas.find((l) => l.clave === 'POST /auth/sesion');
    expect(login.cuerpo).toEqual({ identificador: 'rosa@correo.co', contrasena: 'cosecha2026' });
    expect(JSON.parse(almacen().get(CLAVE)).token).toBe('jwt-u-rosa');
  });

  test('publicar está a un toque desde el inicio del productor', async () => {
    apiFalsa({ 'POST /auth/sesion': () => [200, sesionDe(usuarioRosa)] });
    const app = await abrirApp();
    await entrarComo(usuarioRosa);
    await fireEvent.press(await screen.findByLabelText('Publicar producto'));
    await waitFor(() => expect(app.getPathname()).toBe('/productor/publicar'));
  });

  test('el consumidor llega al catálogo y no ve rutas del productor', async () => {
    apiFalsa({ 'POST /auth/sesion': () => [200, sesionDe(usuarioAndres)], 'GET /productos?pagina=1&tamano=20': () => [200, { productos: [], pagina: 1, tamano: 20, total: 0, hayMas: false }] });
    const app = await abrirApp();
    await entrarComo(usuarioAndres);
    await waitFor(() => expect(app.getPathname()).toBe('/consumidor'));
    expect(await screen.findByLabelText('Filtro Municipio')).toBeTruthy();
    expect(screen.queryByText('Mis ventas')).toBeNull();
  });

  test('al cerrar sesión vuelve a la bienvenida y borra el token', async () => {
    apiFalsa({ 'POST /auth/sesion': () => [200, sesionDe(usuarioRosa)] });
    const app = await abrirApp();
    await entrarComo(usuarioRosa);
    await fireEvent.press(await screen.findByText('Cerrar sesión'));
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(almacen().has(CLAVE)).toBe(false);
  });
});

describe('Restaurar la sesión al abrir la app', () => {
  test('con sesión guardada entra directo y la valida con /auth/yo enviando el token', async () => {
    almacen().set(CLAVE, JSON.stringify(sesionDe(usuarioRosa)));
    const llamadas = apiFalsa({ 'GET /auth/yo': () => [200, { usuario: { ...usuarioRosa, nombres: 'Rosa Elena' } }] });
    const app = await abrirApp();
    expect(app.getPathname()).toBe('/productor');
    await waitFor(() => expect(screen.getByText('Hola, Rosa Elena')).toBeTruthy());
    const yo = llamadas.find((l) => l.clave === 'GET /auth/yo');
    expect(yo.cabeceras.Authorization).toBe('Bearer jwt-u-rosa');
  });

  test('si el servidor rechaza el token vuelve a la bienvenida', async () => {
    almacen().set(CLAVE, JSON.stringify(sesionDe(usuarioRosa)));
    apiFalsa({ 'GET /auth/yo': () => [401, { error: { codigo: 'SESION_EXPIRADA', mensaje: 'La sesión expiró.' } }] });
    const app = await abrirApp();
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(almacen().has(CLAVE)).toBe(false);
  });

  test('SEG-01: si el tiempo real cierra la sesión (4002) y la API lo confirma, vuelve a la bienvenida y borra la sesión', async () => {
    almacen().set(CLAVE, JSON.stringify(sesionDe(usuarioRosa)));
    let vigente = true;
    apiFalsa({
      'GET /auth/yo': () => (vigente ? [200, { usuario: usuarioRosa }] : [401, { error: { codigo: 'SESION_EXPIRADA', mensaje: 'La sesión se cerró.' } }]),
    });
    const app = await abrirApp();
    expect(app.getPathname()).toBe('/productor');
    await waitFor(() => expect(global.__ws.autenticadas().length).toBeGreaterThan(0));
    vigente = false;
    await act(async () => { global.__ws.autenticadas()[0].close(4002); });
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(almacen().has(CLAVE)).toBe(false);
  });

  test('SEG-01: si la API sigue aceptando la sesión tras un 4002, conserva la sesión y vuelve a conectarse', async () => {
    almacen().set(CLAVE, JSON.stringify(sesionDe(usuarioRosa)));
    apiFalsa({ 'GET /auth/yo': () => [200, { usuario: usuarioRosa }] });
    const app = await abrirApp();
    await waitFor(() => expect(global.__ws.autenticadas().length).toBeGreaterThan(0));
    await act(async () => { global.__ws.autenticadas()[0].close(4002); });
    await waitFor(() => expect(global.__ws.autenticadas().length).toBeGreaterThan(0), { timeout: 3000 });
    expect(app.getPathname()).toBe('/productor');
    expect(almacen().has(CLAVE)).toBe(true);
  });

  test('sin señal conserva la sesión guardada (uso rural, RF-17)', async () => {
    almacen().set(CLAVE, JSON.stringify(sesionDe(usuarioRosa)));
    apiFalsa({ 'GET /auth/yo': () => 'SIN_RED' });
    const app = await abrirApp();
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(app.getPathname()).toBe('/productor');
    expect(screen.getByText('Hola, Rosa')).toBeTruthy();
  });

  test('SEG-01: un 4002 sin señal para confirmarlo conserva la sesión y vuelve a conectarse', async () => {
    almacen().set(CLAVE, JSON.stringify(sesionDe(usuarioRosa)));
    let conRed = true;
    apiFalsa({ 'GET /auth/yo': () => (conRed ? [200, { usuario: usuarioRosa }] : 'SIN_RED') });
    const app = await abrirApp();
    await waitFor(() => expect(global.__ws.autenticadas().length).toBeGreaterThan(0));
    conRed = false;
    const antes = global.__ws.autenticadas()[0];
    await act(async () => { antes.close(4002); });
    await waitFor(() => expect(global.__ws.autenticadas().some((s) => s !== antes)).toBe(true), { timeout: 4000 });
    expect(app.getPathname()).toBe('/productor');
    expect(almacen().has(CLAVE)).toBe(true);
  });

  test('una sesión vencida se descarta sin consultar al servidor', async () => {
    almacen().set(CLAVE, JSON.stringify({ ...sesionDe(usuarioRosa), expiraEn: '2020-01-01T00:00:00.000Z' }));
    const llamadas = apiFalsa();
    const app = await abrirApp();
    expect(app.getPathname()).toBe('/');
    expect(llamadas.some((l) => l.clave === 'GET /auth/yo')).toBe(false);
  });
});

// SEG-05 (parte de sesión): el teléfono puede ser compartido. La copia local y la cola de una cuenta no deben quedar a la
// vista de otra ni enviarse con su token, aunque la sesión anterior no se cerrara con «Cerrar sesión».
describe('Aislamiento de los datos locales entre cuentas', () => {
  async function sembrarDatosDe(idDueno) {
    await enTransaccion(async (tx) => {
      await tx.runAsync(
        `INSERT INTO cola_operaciones (id_operacion, tipo, entidad, id_entidad, payload, creado_en)
         VALUES ('op-1', 'CREAR', 'PEDIDO', 'pe-1', '{}', '2026-12-01T00:00:00.000Z')`,
      );
      await tx.runAsync(
        "INSERT INTO cache_mensaje (id_mensaje, id_pedido, fecha, datos) VALUES ('m-1', 'pe-1', '2026-12-01T00:00:00.000Z', '{}')",
      );
    });
    if (idDueno) await guardarMeta('dueno_local', idDueno);
  }
  const cuentaFilas = async () => {
    const db = await baseLocal();
    const a = await db.getFirstAsync('SELECT COUNT(*) AS n FROM cola_operaciones');
    const b = await db.getFirstAsync('SELECT COUNT(*) AS n FROM cache_mensaje');
    return Number(a.n) + Number(b.n);
  };

  test('al entrar con otra cuenta se borran la cola y la copia local de la anterior', async () => {
    await sembrarDatosDe('u-rosa');
    apiFalsa({ 'POST /auth/sesion': () => [200, sesionDe(usuarioAndres)], 'GET /productos?pagina=1&tamano=20': () => [200, { productos: [], pagina: 1, tamano: 20, total: 0, hayMas: false }] });
    const app = await abrirApp();
    await entrarComo(usuarioAndres);
    await waitFor(() => expect(app.getPathname()).toBe('/consumidor'));
    expect(await cuentaFilas()).toBe(0);
    expect(await leerMeta('dueno_local')).toBe('u-andres');
  });

  test('datos locales sin dueño registrado se borran al entrar', async () => {
    await sembrarDatosDe(null);
    apiFalsa({ 'POST /auth/sesion': () => [200, sesionDe(usuarioRosa)] });
    const app = await abrirApp();
    await entrarComo(usuarioRosa);
    await waitFor(() => expect(app.getPathname()).toBe('/productor'));
    expect(await cuentaFilas()).toBe(0);
    expect(await leerMeta('dueno_local')).toBe('u-rosa');
  });

  test('la misma cuenta conserva su cola sin señal al volver a abrir la app', async () => {
    await sembrarDatosDe('u-rosa');
    almacen().set(CLAVE, JSON.stringify(sesionDe(usuarioRosa)));
    apiFalsa({ 'GET /auth/yo': () => 'SIN_RED' });
    const app = await abrirApp();
    expect(app.getPathname()).toBe('/productor');
    expect(await cuentaFilas()).toBe(2);
  });

  // ERR-31, salida segura: si la copia local no se puede abrir (por ejemplo, tras agotar las recargas en la web), la sesión
  // no se restaura ni queda guardada, se pide entrar de nuevo y la cola pendiente no se borra.
  test('sin copia local disponible no se restaura la sesión y la cola pendiente se conserva', async () => {
    await sembrarDatosDe('u-rosa');
    almacen().set(CLAVE, JSON.stringify(sesionDe(usuarioRosa)));
    const llamadas = apiFalsa();
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const fallo = jest.spyOn(baseLocalModulo, 'leerMeta').mockRejectedValueOnce(new Error('Invalid VFS state'));
    const app = await abrirApp();
    expect(app.getPathname()).toBe('/');
    expect(almacen().has(CLAVE)).toBe(false);
    expect(llamadas.some((l) => l.clave === 'GET /auth/yo')).toBe(false);
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('copia local no disponible'));
    fallo.mockRestore();
    aviso.mockRestore();
    expect(await cuentaFilas()).toBe(2);
  });

  test('una sesión guardada que ya venció se descarta junto con los datos locales', async () => {
    await sembrarDatosDe('u-rosa');
    almacen().set(CLAVE, JSON.stringify({ ...sesionDe(usuarioRosa), expiraEn: '2020-01-01T00:00:00.000Z' }));
    apiFalsa();
    const app = await abrirApp();
    expect(app.getPathname()).toBe('/');
    expect(await cuentaFilas()).toBe(0);
    expect(await leerMeta('dueno_local')).toBeNull();
  });
});
