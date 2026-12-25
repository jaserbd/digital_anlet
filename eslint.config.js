import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import eslintConfigPrettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/build/**', '**/public/**', '**/node_modules/**', '**/coverage/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { args: 'all', argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['frontend/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // Plain Node script, outside the TypeScript workspaces.
    files: ['docs/**/*.mjs'],
    languageOptions: { globals: { console: 'readonly' } },
  },
  {
    // Snippets run in a browser tab by /tmf-check: they end in the expression they return.
    files: ['tmf_updates/check/*.js'],
    languageOptions: { globals: { fetch: 'readonly', DOMParser: 'readonly' } },
    rules: { '@typescript-eslint/no-unused-expressions': 'off' },
  },
  eslintConfigPrettier,
);
