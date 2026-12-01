import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { project } from '../../tools/eslint/base.mjs';

const aliases = createRequire(import.meta.url)('./aliases.cjs');

export default project({
  root: fileURLToPath(new URL('.', import.meta.url)),
  files: ['e2e/**/*.ts'],
  aliases,
  // module boundaries: docs/handbook/04-code-structure.md
  modules: [
    { dir: 'app/database' },
    { dir: 'app/auth' },
    { dir: 'app/notes' },
  ],
  // lowest first: a file never imports a higher layer
  layers: [
    {
      name: 'config',
      paths: ['app/app.constants.ts', 'app/app.context.ts', 'config.ts'],
    },
    { name: 'database', paths: ['app/database'] },
    { name: 'auth', paths: ['app/auth'] },
    { name: 'a feature', paths: ['app/notes'] },
  ],
  // feature modules never import each other
  features: ['app/notes'],
});
