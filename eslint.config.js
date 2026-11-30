/* eslint-disable @typescript-eslint/no-require-imports */
const js = require('@eslint/js');
const globals = require('globals');
const tseslint = require('typescript-eslint');
const localRules = require('./eslint-local-rules');

module.exports = tseslint.config(
  {
    // ESLint 9+ no longer skips dot-folders by default (e.g. a local Python venv under lib/tests).
    ignores: ['**/*.tests.js', '**/test_data.js', '**/.venv/'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      // Note: The TS compiler determines what syntax is accepted. We're using TS version 4.x.
      // This seems to correspond to "2020" for this setting. In flat config this also
      // enables the ES2020 globals (Promise, Atomics, SharedArrayBuffer, ...).
      ecmaVersion: 2020,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.commonjs,
        ...globals.node,
      },
    },
    rules: {
      'no-prototype-builtins': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      // These were warnings in @typescript-eslint v5's recommended config; v8 made them errors.
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': 'warn',
    },
  },
  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/explicit-module-boundary-types': 'error',
    },
  },
  {
    files: ['lib/**/*.ts', 'src/**/*.ts'],
    ignores: [
      '**/platform_support.ts',
      '**/*.spec.ts',
      '**/*.test.ts',
      '**/*.tests.ts',
      '**/*.test-d.ts',
      '**/*.gen.ts',
      '**/*.d.ts',
      '**/__mocks__/**',
      '**/tests/**',
    ],
    plugins: {
      'local-rules': { rules: localRules },
    },
    rules: {
      'local-rules/require-platform-declaration': 'error',
    },
  }
);
