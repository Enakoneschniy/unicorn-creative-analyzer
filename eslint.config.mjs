// ESLint flat config — applies type-aware TS rules to the Worker, type-aware
// TS + React rules to the SPA, and Prettier compatibility everywhere.

import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  // Ignore generated artefacts and third-party output.
  {
    ignores: ['dist/**', 'node_modules/**', '.wrangler/**', 'docs/**', 'coverage/**'],
  },

  // Base recommended rules across all TS/JS files.
  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Worker: src/** runs in the Workers runtime (no DOM, no Node, has Web APIs).
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.serviceworker,
        // Cloudflare Workers expose these explicitly:
        crypto: 'readonly',
        fetch: 'readonly',
        Response: 'readonly',
        Request: 'readonly',
        Headers: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'no-console': 'off', // we log via console.* on purpose (wrangler tail)
    },
  },

  // SPA: web/src/** is a browser app — DOM globals, React JSX.
  {
    files: ['web/src/**/*.{ts,tsx}'],
    plugins: {
      react,
      'react-hooks': reactHooks,
    },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
      globals: {
        ...globals.browser,
      },
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      'react/react-in-jsx-scope': 'off', // React 17+ JSX transform — no import needed
      'react/prop-types': 'off', // we use TS interfaces instead of prop-types
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },

  // Test files — slightly relaxed (allow any + non-null assertions in mocks).
  {
    files: ['**/*.test.ts', '**/*.test.tsx', '**/*.spec.ts', '**/*.spec.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },

  // Vite/ESLint config files run in Node.
  {
    files: ['web/vite.config.ts', 'eslint.config.mjs', 'vitest.config.ts'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },

  // Prettier compatibility — disables ESLint rules that conflict with formatting.
  prettier,
);
