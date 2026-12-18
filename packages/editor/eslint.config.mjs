import { defineConfig, globalIgnores } from 'eslint/config';
import eslintReact from '@eslint-react/eslint-plugin';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import playwright from 'eslint-plugin-playwright';

export default defineConfig([
  globalIgnores([
    '**/dist/**/*',
    'playground-dist/**',
    'playwright/test-results/**',
    'playwright/report/**',
  ]),
  {
    extends: [
      js.configs.recommended,
      prettier,
      eslintReact.configs['recommended-typescript'],
      tseslint.configs.recommended,
    ],

    plugins: {
      'react-hooks': reactHooks,
    },

    languageOptions: {
      globals: {
        ...globals.browser,
      },

      ecmaVersion: 12,
      sourceType: 'module',

      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },

    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/no-unused-vars': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // Checked by eslint-plugin-react-hooks above, the React team's own rules: off here so a
      // problem is reported once.
      '@eslint-react/rules-of-hooks': 'off',
      '@eslint-react/exhaustive-deps': 'off',

      'no-restricted-imports': [
        'error',
        {
          patterns: ['@mui/*/*/*', '!@mui/material/test-utils/*'],
        },
      ],
    },
  },
  {
    // The Playwright specs, fixtures and configs, held to eslint-plugin-playwright's recommended rules.
    files: ['playwright/**/*.ts', 'playwright.config.ts', 'vite.playground.config.mts'],
    extends: [playwright.configs['flat/recommended']],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      // mapEditor.expectScreenshot() is an assertion (toHaveScreenshot).
      'playwright/expect-expect': ['error', { assertFunctionNames: ['expectScreenshot'] }],
      // A Playwright fixture's use() is no React hook.
      'react-hooks/rules-of-hooks': 'off',
      '@eslint-react/rules-of-hooks': 'off',
    },
  },
  {
    // The jest setup and module mocks are CommonJS, run by Node.
    files: ['test/**/*.js'],

    languageOptions: {
      globals: {
        ...globals.node,
      },

      sourceType: 'commonjs',
    },

    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
]);
