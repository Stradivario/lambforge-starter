import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { project } from '../../tools/eslint/base.mjs';

const aliases = createRequire(import.meta.url)('./aliases.cjs');

/**
 * The domains: they never import each other (any of them can become its own
 * lambda - src/modes). `admin` and `forms` are served with `account`.
 */
const domains = [
  'app/account',
  'app/todos',
  'app/notifications',
  'app/admin',
  'app/forms',
];

export default project({
  root: fileURLToPath(new URL('.', import.meta.url)),
  files: ['e2e/**/*.ts'],
  aliases,
  // module boundaries: docs/handbook/04-code-structure.md
  modules: [
    { dir: 'app/database' },
    { dir: 'app/auth' },
    { dir: 'app/audit' },
    { dir: 'app/notifier' },
    ...domains.map((dir) => ({ dir })),
  ],
  // lowest first: a file never imports a higher layer
  layers: [
    {
      name: 'config',
      paths: [
        'app/app.constants.ts',
        'app/app.context.ts',
        'app/app.errors.ts',
        'config.ts',
      ],
    },
    { name: 'database', paths: ['app/database'] },
    { name: 'auth', paths: ['app/auth'] },
    // who changed what
    { name: 'audit', paths: ['app/audit'] },
    // (a multi-tenant app adds its tenancy layer here: skill `multi-tenancy`)
    { name: 'notifier', paths: ['app/notifier'] },
    { name: 'a domain', paths: domains },
  ],
  // domains never import each other: each is its own lambda
  features: domains,
});
