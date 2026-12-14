'use strict';

// AT-04-003: SEG-07 (correo en producción), R-03 (migración al arrancar) y SEG-03 (límites por entorno).
const { validarCorreo, autoMigrar, limitesDesdeEntorno, LIMITES_PRODUCCION, validarWompi } = require('../../src/config/politicas');
const { limitar } = require('../../src/middleware/limitar');

describe('SEG-07 · correo en producción', () => {
  test.each(['consola', 'archivo', 'memoria'])('en producción el driver %s impide arrancar', (driver) => {
    expect(() => validarCorreo({ entorno: 'production', driver, smtpUrl: '' })).toThrow(/CORREO_DRIVER/);
  });

  test('en producción SMTP sin URL impide arrancar', () => {
    expect(() => validarCorreo({ entorno: 'production', driver: 'smtp', smtpUrl: '' })).toThrow(/CORREO_SMTP_URL/);
  });

  test('en producción SMTP con URL es válido', () => {
    expect(() => validarCorreo({ entorno: 'production', driver: 'smtp', smtpUrl: 'smtps://u:p@smtp.ejemplo.co:465' })).not.toThrow();
  });

  test('AT-11-001: en producción Resend sin llave impide arrancar y con llave es válido', () => {
    expect(() => validarCorreo({ entorno: 'production', driver: 'resend', smtpUrl: '', apiKey: '' })).toThrow(/CORREO_API_KEY/);
    expect(() => validarCorreo({ entorno: 'production', driver: 'resend', smtpUrl: '', apiKey: 're_prueba' })).not.toThrow();
  });

  test('fuera de producción cualquier driver es válido', () => {
    expect(() => validarCorreo({ entorno: 'development', driver: 'consola', smtpUrl: '' })).not.toThrow();
    expect(() => validarCorreo({ entorno: 'test', driver: 'memoria', smtpUrl: '' })).not.toThrow();
  });
});

describe('R-03 · migración al arrancar', () => {
  test('por defecto: sí en desarrollo, no en producción', () => {
    expect(autoMigrar({ entorno: 'development', valor: undefined })).toBe(true);
    expect(autoMigrar({ entorno: 'production', valor: undefined })).toBe(false);
    expect(autoMigrar({ entorno: 'production', valor: '' })).toBe(false);
  });

  test('AUTO_MIGRAR manda en ambos sentidos', () => {
    expect(autoMigrar({ entorno: 'production', valor: 'true' })).toBe(true);
    expect(autoMigrar({ entorno: 'development', valor: 'false' })).toBe(false);
  });

  test('un valor distinto de true/false es un error de configuración', () => {
    expect(() => autoMigrar({ entorno: 'development', valor: 'si' })).toThrow(/AUTO_MIGRAR/);
  });
});

describe('SEG-03 · límites por entorno', () => {
  test('en pruebas automáticas están desactivados', () => {
    expect(limitesDesdeEntorno({ entorno: 'test' })).toBeNull();
  });

  test('en producción se usan los valores de producción y no se pueden desactivar', () => {
    const l = limitesDesdeEntorno({ entorno: 'production', variables: {} });
    expect(l.general.maximo).toBe(LIMITES_PRODUCCION.general.maximo);
    expect(l.autenticacion.maximo).toBe(LIMITES_PRODUCCION.autenticacion.maximo);
    expect(() => limitesDesdeEntorno({ entorno: 'production', variables: { LIMITES_ACTIVOS: 'false' } })).toThrow(/LIMITES_ACTIVOS/);
  });

  test('fuera de producción son 50 veces más amplios y se pueden desactivar', () => {
    const l = limitesDesdeEntorno({ entorno: 'development', variables: {} });
    expect(l.autenticacion.maximo).toBe(LIMITES_PRODUCCION.autenticacion.maximo * 50);
    expect(limitesDesdeEntorno({ entorno: 'development', variables: { LIMITES_ACTIVOS: 'false' } })).toBeNull();
  });

  test('cada límite se puede fijar por variable, y un valor inválido es un error', () => {
    expect(limitesDesdeEntorno({ entorno: 'production', variables: { LIMITE_AUTENTICACION: '10' } }).autenticacion.maximo).toBe(10);
    expect(() => limitesDesdeEntorno({ entorno: 'production', variables: { LIMITE_GENERAL: '0' } })).toThrow(/LIMITE_GENERAL/);
    expect(() => limitesDesdeEntorno({ entorno: 'production', variables: { LIMITE_GENERAL: '12abc' } })).toThrow(/LIMITE_GENERAL/);
  });
});

describe('AT-05-002 · límites propios de verificar pagos y de la baja de dispositivos', () => {
  test('existen en producción y fuera de ella, y se pueden fijar por variable', () => {
    const p = limitesDesdeEntorno({ entorno: 'production', variables: {} });
    expect(p.pagosVerificar).toEqual(LIMITES_PRODUCCION.pagosVerificar);
    expect(p.dispositivosBaja).toEqual(LIMITES_PRODUCCION.dispositivosBaja);
    expect(limitesDesdeEntorno({ entorno: 'production', variables: { LIMITE_PAGOS_VERIFICAR: '5' } }).pagosVerificar.maximo).toBe(5);
    expect(limitesDesdeEntorno({ entorno: 'development', variables: {} }).dispositivosBaja.maximo).toBe(LIMITES_PRODUCCION.dispositivosBaja.maximo * 50);
  });
});

describe('AT-05-002 · configuración de Wompi al arrancar en producción', () => {
  const completa = {
    llavePublica: 'pub_test_abc', llavePrivada: 'prv_test_abc', secretoIntegridad: 'test_integrity_abc', secretoEventos: 'test_events_abc',
    ambiente: 'test', urlRetorno: 'https://api.ejemplo.co/api/v1/pagos/retorno', urlApi: 'https://sandbox.wompi.co/v1',
  };

  test('fuera de producción no exige nada', () => {
    expect(() => validarWompi({ entorno: 'development', wompi: {} })).not.toThrow();
    expect(() => validarWompi({ entorno: 'test', wompi: {} })).not.toThrow();
  });

  test('en producción la configuración completa del Sandbox o de producción es válida', () => {
    expect(() => validarWompi({ entorno: 'production', wompi: completa })).not.toThrow();
    expect(() => validarWompi({
      entorno: 'production',
      wompi: { ...completa, ambiente: 'prod', llavePublica: 'pub_prod_abc', llavePrivada: 'prv_prod_abc', secretoIntegridad: 'prod_integrity_abc', secretoEventos: 'prod_events_abc', urlApi: 'https://production.wompi.co/v1' },
    })).not.toThrow();
  });

  test.each([
    ['llavePublica', 'WOMPI_LLAVE_PUBLICA'],
    ['llavePrivada', 'WOMPI_LLAVE_PRIVADA'],
    ['secretoIntegridad', 'WOMPI_SECRETO_INTEGRIDAD'],
    ['secretoEventos', 'WOMPI_SECRETO_EVENTOS'],
    ['urlRetorno', 'WOMPI_URL_RETORNO'],
  ])('en producción falta %s: el arranque falla nombrando %s', (campo, variable) => {
    expect(() => validarWompi({ entorno: 'production', wompi: { ...completa, [campo]: '' } })).toThrow(variable);
  });

  test('las llaves deben ser del ambiente configurado, y el mensaje nunca incluye el valor', () => {
    let error;
    try {
      validarWompi({ entorno: 'production', wompi: { ...completa, llavePrivada: 'prv_prod_secreta123' } });
    } catch (e) { error = e; }
    expect(error.message).toMatch(/WOMPI_LLAVE_PRIVADA/);
    expect(error.message).not.toContain('secreta123');
    expect(() => validarWompi({ entorno: 'production', wompi: { ...completa, ambiente: 'prod', urlApi: 'https://production.wompi.co/v1' } })).toThrow(/WOMPI_LLAVE_PUBLICA/);
  });

  test('las URL de retorno y de la API deben ser https', () => {
    expect(() => validarWompi({ entorno: 'production', wompi: { ...completa, urlRetorno: 'http://api.ejemplo.co/r' } })).toThrow(/WOMPI_URL_RETORNO/);
    expect(() => validarWompi({ entorno: 'production', wompi: { ...completa, urlApi: 'http://sandbox.wompi.co/v1' } })).toThrow(/WOMPI_URL_API/);
  });
});

describe('SEG-03 · middleware limitar', () => {
  function ejecutar(mw, ip) {
    const cabeceras = {};
    let error = null;
    mw({ ip }, { set: (k, v) => { cabeceras[k] = v; } }, (e) => { error = e || null; });
    return { cabeceras, error };
  }

  test('deja pasar hasta el máximo y luego responde 429 con Retry-After, por IP', () => {
    let t = 1_000_000;
    const mw = limitar({ ventanaMs: 60_000, maximo: 2 }, { ahora: () => t });
    expect(ejecutar(mw, '1.1.1.1').error).toBeNull();
    expect(ejecutar(mw, '1.1.1.1').error).toBeNull();
    const tercera = ejecutar(mw, '1.1.1.1');
    expect(tercera.error).toMatchObject({ status: 429, codigo: 'DEMASIADAS_PETICIONES' });
    expect(tercera.cabeceras['Retry-After']).toBe('60');
    expect(ejecutar(mw, '2.2.2.2').error).toBeNull(); // otra IP no se ve afectada
    t += 60_000; // nueva ventana
    expect(ejecutar(mw, '1.1.1.1').error).toBeNull();
  });

  test('sin límite (null) nunca bloquea', () => {
    const mw = limitar(null);
    for (let i = 0; i < 1000; i += 1) expect(ejecutar(mw, '1.1.1.1').error).toBeNull();
  });
});
