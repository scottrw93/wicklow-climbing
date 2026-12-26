import js from '@eslint/js';
import ts from 'typescript-eslint';
import globals from 'globals';
import hooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';

export default defineConfig(
  { ignores: ['dist/**', 'public/**', '.wrangler/**', 'playwright-report/**', 'test-results/**'] },
  {
    files: ['**/*.{js,jsx,ts,tsx,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } }, globals: globals.browser },
    rules: { 'no-unused-vars': ['error', { ignoreRestSiblings: true, argsIgnorePattern: '^_' }] },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [ts.configs.recommended],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true, argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    plugins: { 'react-hooks': hooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
  { files: ['scripts/**', 'test/**', 'e2e/**', '*.config.*'], languageOptions: { globals: globals.node } },
  {
    files: ['pwa/**'],
    languageOptions: {
      globals: { ...globals.serviceworker, SHELL: 'readonly', FILES: 'readonly', PACKS: 'readonly' },
    },
  },
);
