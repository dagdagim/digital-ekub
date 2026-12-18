// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/.next/**',
      '**/next-env.d.ts',
      'apps/mobile/**',
      'docs/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/api/src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Money must never pass through floating point.
      'no-restricted-globals': ['error', { name: 'parseFloat', message: 'Use Money.parse for amounts.' }],
      'no-restricted-properties': [
        'error',
        { object: 'Number', property: 'parseFloat', message: 'Use Money.parse for amounts.' },
        { object: 'Math', property: 'random', message: 'Use crypto.randomInt / randomBytes.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='$queryRawUnsafe']",
          message: 'Unsafe raw SQL is banned; use $queryRaw tagged templates.',
        },
        {
          selector: "MemberExpression[property.name='$executeRawUnsafe']",
          message: 'Unsafe raw SQL is banned; use $executeRaw tagged templates.',
        },
      ],
      'no-console': 'error',
    },
  },
  {
    files: [
      'apps/api/test/**/*.ts',
      'apps/api/**/*.spec.ts',
      'apps/api/scripts/**/*.ts',
      'apps/api/prisma/**/*.ts',
    ],
    rules: { 'no-console': 'off', '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    files: [
      'apps/admin/**/*.{ts,tsx,mjs}',
      'apps/web/**/*.{ts,tsx,mjs}',
      'packages/web-kit/**/*.{ts,tsx,mjs}',
    ],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        fetch: 'readonly',
        setTimeout: 'readonly',
        URL: 'readonly',
        window: 'readonly',
        document: 'readonly',
        crypto: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Money must never pass through floating point in the portal either.
      'no-restricted-globals': ['error', { name: 'parseFloat', message: 'Keep amounts as decimal strings.' }],
      // Tokens live only in httpOnly cookies handled by the BFF.
      'no-restricted-properties': [
        'error',
        {
          object: 'window',
          property: 'localStorage',
          message: 'Do not persist session data in the browser.',
        },
        {
          object: 'window',
          property: 'sessionStorage',
          message: 'Do not persist session data in the browser.',
        },
      ],
    },
  },
);
