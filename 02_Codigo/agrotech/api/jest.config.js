'use strict';

// Dos proyectos (AT-11-001, H-CLON-1):
// - unit: no usa PostgreSQL. Si falta DATABASE_URL_TEST, se usa un destino inexistente (.invalid), de modo que cualquier
//   conexión accidental falla de forma visible en lugar de tocar una base de datos real.
// - integration: necesita una base de datos de pruebas aislada y desechable. Si falta DATABASE_URL_TEST, la ejecución se
//   detiene con un error que explica cómo prepararla (docs/pruebas/BD_PRUEBAS_AISLADA.md). Nunca hay aprobado silencioso.
const comun = { testEnvironment: 'node' };

module.exports = {
  collectCoverageFrom: ['src/**/*.js', '!src/server.js'],
  projects: [
    {
      ...comun,
      displayName: 'unit',
      setupFiles: ['<rootDir>/tests/setup-env.js', '<rootDir>/tests/setup-unit.js'],
      testMatch: ['<rootDir>/tests/unit/**/*.test.js'],
    },
    {
      ...comun,
      displayName: 'integration',
      setupFiles: ['<rootDir>/tests/setup-env.js', '<rootDir>/tests/setup-integracion.js'],
      testMatch: ['<rootDir>/tests/integration/**/*.test.js'],
    },
  ],
};
