import { fileURLToPath } from 'node:url';

import { project } from '../../tools/eslint/base.mjs';

export default project({
  root: fileURLToPath(new URL('.', import.meta.url)),
  // lowest first: a layer never imports one above it
  layers: [
    { name: 'base', paths: ['base'] },
    { name: 'database', paths: ['database'] },
    { name: 'auth', paths: ['auth'] },
    { name: 'changes', paths: ['changes'] },
    { name: 'audit', paths: ['audit'] },
    { name: 'notifier', paths: ['notifier'] },
  ],
});
