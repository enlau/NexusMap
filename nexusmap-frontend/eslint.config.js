import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'playwright-report', 'test-results']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/features/**',
                '**/features/**',
                '@/app/**',
                '**/app/**',
              ],
              message:
                'Shared modules must not depend on features or app state.',
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      'src/features/editor/engine/**/*.{ts,tsx}',
      'src/features/editor/model/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react/**',
                'react-dom',
                'react-dom/**',
                'zustand',
                'zustand/**',
                '@tanstack/**',
                '**/components/**',
                '**/shared/api/**',
                '**/persistence/**',
                '**/styles/**',
                '*.css',
              ],
              message:
                'Model and geometry modules must remain independent of UI, state libraries, styles, and HTTP.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'fetch',
        'localStorage',
      ],
    },
  },
])
