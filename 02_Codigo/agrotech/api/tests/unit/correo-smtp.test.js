'use strict';

// DEP-01 (nodemailer 10): el driver smtp entrega un correo completo a un servidor SMTP local mínimo.
// Prueba de regresión de la actualización: misma interfaz createTransport(url) + sendMail.
const net = require('node:net');
const { createCorreo } = require('../../src/modules/correo/correo');

/** Servidor SMTP de juguete (sin TLS ni autenticación): guarda los comandos y el cuerpo de DATA. */
function servidorSmtp() {
  const recibidos = [];
  const servidor = net.createServer((s) => {
    const sesion = { comandos: [], datos: '' };
    let enDatos = false;
    let pendiente = '';
    s.setEncoding('utf8');
    s.write('220 prueba ESMTP\r\n');
    s.on('data', (trozo) => {
      pendiente += trozo;
      let i;
      while ((i = pendiente.indexOf('\r\n')) >= 0) {
        const linea = pendiente.slice(0, i);
        pendiente = pendiente.slice(i + 2);
        if (enDatos) {
          if (linea === '.') {
            enDatos = false;
            recibidos.push(sesion);
            s.write('250 OK en cola\r\n');
          } else {
            sesion.datos += `${linea}\n`;
          }
          continue;
        }
        sesion.comandos.push(linea);
        const verbo = linea.split(' ')[0].toUpperCase();
        if (verbo === 'EHLO') s.write('250-prueba\r\n250 8BITMIME\r\n');
        else if (verbo === 'DATA') { enDatos = true; s.write('354 Adelante\r\n'); }
        else if (verbo === 'QUIT') { s.write('221 Adios\r\n'); s.end(); }
        else s.write('250 OK\r\n');
      }
    });
  });
  return new Promise((resolve) => {
    servidor.listen(0, '127.0.0.1', () => resolve({ servidor, recibidos, puerto: servidor.address().port }));
  });
}

describe('DEP-01 · correo por SMTP (nodemailer)', () => {
  let smtp;
  beforeAll(async () => { smtp = await servidorSmtp(); });
  afterAll(() => new Promise((r) => smtp.servidor.close(r)));

  test('envía remitente, destinatario, asunto y texto con createTransport(url)', async () => {
    const correo = createCorreo({ driver: 'smtp', smtpUrl: `smtp://127.0.0.1:${smtp.puerto}`, remitente: 'AgroTech <no-responder@agrotech.co>' });
    await correo.enviar({ para: 'rosa@correo.co', asunto: 'Código de recuperación', texto: 'Su código es 123456.' });
    expect(smtp.recibidos).toHaveLength(1);
    const [m] = smtp.recibidos;
    expect(m.comandos).toEqual(expect.arrayContaining(['MAIL FROM:<no-responder@agrotech.co>', 'RCPT TO:<rosa@correo.co>']));
    expect(m.datos).toMatch(/^To: rosa@correo\.co$/m);
    expect(m.datos).toMatch(/Su código es 123456\.|Su c=C3=B3digo es 123456\./);
  });

  test('un servidor inalcanzable rechaza el envío (el llamador decide; no se pierde en silencio)', async () => {
    const correo = createCorreo({ driver: 'smtp', smtpUrl: 'smtp://127.0.0.1:1?connectionTimeout=2000' });
    await expect(correo.enviar({ para: 'x@correo.co', asunto: 'a', texto: 'b' })).rejects.toBeTruthy();
  });
});
