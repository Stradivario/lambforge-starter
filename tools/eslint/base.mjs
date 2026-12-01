// The lint rules every project shares (ESLint 9 flat config): TypeScript
// recommended, Prettier as a rule, sorted imports, and - for apps - the module
// boundaries of docs/handbook/04-code-structure.md.
//
// Usage (a project's eslint.config.mjs):
//   import { fileURLToPath } from 'node:url';
//   import { project } from '../../tools/eslint/base.mjs';
//   export default project({
//     root: fileURLToPath(new URL('.', import.meta.url)),
//     aliases: { '@auth': 'app/auth', '@config': 'config.ts' },
//     modules: [{ dir: 'app/auth' }],
//     layers: [{ name: 'auth', paths: ['app/auth'] }],
//   });
import tsPlugin from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettierConfig from 'eslint-config-prettier';
import prettierPlugin from 'eslint-plugin-prettier';
import simpleImportSort from 'eslint-plugin-simple-import-sort';

import { boundaries } from './boundaries.mjs';

/**
 * @param {object} o
 * @param {string} o.root  the project folder
 * @param {string} [o.src]  source folder relative to root (default 'src')
 * @param {string[]} [o.files]  extra globs to lint (e.g. ['e2e/**\/*.ts'])
 * @param {string[]} [o.ignores]  extra ignores (generated code)
 * @param {Record<string, string>} [o.aliases]  tsconfig path alias -> folder
 *   or file relative to src; also the import-sort group of "this app"
 * @param {object[]} [o.modules]  see boundaries.mjs
 * @param {object[]} [o.layers]   see boundaries.mjs (lowest first)
 * @param {string[]} [o.features] route / feature folders that never import
 *   each other
 */
export function project(o) {
  const src = o.src ?? 'src';
  const aliases = o.aliases ?? {};
  const aliasNames = Object.keys(aliases).map((a) => a.replace(/^@/, ''));
  const aliasGroup = aliasNames.length
    ? [`^(url:|bundle-text:)?@(${aliasNames.join('|')})(/|$)`]
    : [];
  return defineConfig([
    globalIgnores(['dist/*', 'index.js', ...(o.ignores ?? [])]),
    {
      files: [`${src}/**/*.ts`, ...(o.files ?? [])],
      languageOptions: {
        parser: tsParser,
        ecmaVersion: 2022,
        sourceType: 'module',
      },
      plugins: {
        '@typescript-eslint': tsPlugin,
        prettier: prettierPlugin,
        'simple-import-sort': simpleImportSort,
      },
      rules: {
        ...tsPlugin.configs.recommended.rules,
        ...prettierConfig.rules,

        '@typescript-eslint/explicit-function-return-type': 'off',
        '@typescript-eslint/no-unused-vars': [
          'error',
          {
            argsIgnorePattern: '^_',
            varsIgnorePattern: '^_',
            caughtErrorsIgnorePattern: '^_',
          },
        ],

        'simple-import-sort/imports': [
          'error',
          {
            // side effects, packages, this app's aliases, then relative files
            groups: [
              ['^\\u0000'],
              ['^node:', '^@?\\w'],
              ...(aliasGroup.length ? [aliasGroup] : []),
              ['^\\.'],
            ],
          },
        ],
        'simple-import-sort/exports': 'error',
        'sort-imports': 'off',

        'prettier/prettier': 'error',
      },
    },
    ...(o.modules || o.layers
      ? [
          boundaries({
            root: o.root,
            src,
            aliases,
            modules: o.modules ?? [],
            layers: o.layers ?? [],
            features: o.features ?? [],
          }),
        ]
      : []),
  ]);
}
