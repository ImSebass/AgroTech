'use strict';

// AT-11-001 (D-6): driver de correo por la API HTTPS de Resend, para alojamientos que bloquean la salida SMTP
// (Render Free: puertos 25, 465 y 587). Se prueba con un fetch simulado: no sale nada a la red.
const { createCorreo } = require('../../src/modules/correo/correo');

function fetchSimulado(respuesta = { ok: true, status: 200 }) {
  const llamadas = [];
  const fetch = async (url, opciones) => {
    llamadas.push({ url, opciones });
    return respuesta;
  };
  return { fetch, llamadas };
}

describe('D-6 · correo por la API HTTPS de Resend', () => {
  test('envía un POST a la API con la llave, el remitente, el destinatario, el asunto y el texto', async () => {
    const { fetch, llamadas } = fetchSimulado();
    const correo = createCorreo({ driver: 'resend', apiKey: 're_prueba', remitente: 'AgroTech <avisos@ejemplo.org>', fetch });
    await correo.enviar({ para: 'rosa@correo.co', asunto: 'Código de recuperación', texto: 'Su código es 123456.' });

    expect(llamadas).toHaveLength(1);
    const [{ url, opciones }] = llamadas;
    expect(url).toBe('https://api.resend.com/emails');
    expect(opciones.method).toBe('POST');
    expect(opciones.headers.Authorization).toBe('Bearer re_prueba');
    expect(opciones.headers['Content-Type']).toBe('application/json');
    expect(opciones.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(opciones.body)).toEqual({
      from: 'AgroTech <avisos@ejemplo.org>', to: ['rosa@correo.co'], subject: 'Código de recuperación', text: 'Su código es 123456.',
    });
  });

  test('un rechazo del proveedor se propaga con el estado HTTP, sin la llave ni el destinatario', async () => {
    const { fetch } = fetchSimulado({ ok: false, status: 403 });
    const correo = createCorreo({ driver: 'resend', apiKey: 're_secreta', fetch });
    const error = await correo.enviar({ para: 'rosa@correo.co', asunto: 'a', texto: 'b' }).catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/HTTP 403/);
    expect(error.message).not.toMatch(/re_secreta|rosa@correo\.co/);
  });

  test('un fallo de red no se pierde en silencio', async () => {
    const fetch = async () => { throw new TypeError('fetch failed'); };
    const correo = createCorreo({ driver: 'resend', apiKey: 're_prueba', fetch });
    await expect(correo.enviar({ para: 'x@correo.co', asunto: 'a', texto: 'b' })).rejects.toBeTruthy();
  });

  test('sin llave no se crea el driver', () => {
    expect(() => createCorreo({ driver: 'resend', apiKey: '' })).toThrow(/CORREO_API_KEY/);
  });
});
