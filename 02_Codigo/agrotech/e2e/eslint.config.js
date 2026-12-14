'use strict';

// CAL-05 (AT-04-002): lint de las pruebas de sistema con las mismas reglas que la API.
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  {
    ignores: [
      'node_modules/',
      'resultados/',
      'informe-html/',
      'informe-banco-html/',
      'test-results/',
      'playwright-report/',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: { ...globals.node } },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
  {
    // Los callbacks de page.evaluate() y addInitScript() se ejecutan en el navegador.
    files: ['ui/**/*.js', 'banco/**/*.js'],
    languageOptions: { globals: { ...globals.browser } },
  },
];
