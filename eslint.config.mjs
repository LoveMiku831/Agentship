import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['**/dist/**', '**/test-results/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended
];
