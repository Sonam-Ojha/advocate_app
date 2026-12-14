// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'coverage/*', '.expo/*'],
  },
  {
    rules: {
      // False positives for i18next's default-exported instance (i18n.use / i18n.changeLanguage).
      'import/no-named-as-default-member': 'off',
    },
  },
  {
    // app.config.ts runs in Node at build time (not bundled), so reading
    // process.env by key is intended there.
    files: ['app.config.ts'],
    rules: {
      'expo/no-dynamic-env-var': 'off',
    },
  },
  {
    files: ['src/test/**', '**/__tests__/**'],
    rules: {
      // jest.mock factories must use require().
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
]);
