import tseslint from 'typescript-eslint'

export default [
  {
    files: ['api/**/*.{js,mjs,cjs,jsx,ts,tsx,mts,cts}', 'web/**/*.{js,mjs,cjs,jsx,ts,tsx,mts,cts}'],
    ignores: ['**/node_modules/**', 'api/dist/**', 'web/dist/**', 'api/coverage/**', 'web/coverage/**'],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin },
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', {
        args: 'all',
        caughtErrors: 'all',
        argsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
        reportUsedIgnorePattern: true,
      }],
    },
  },
]
