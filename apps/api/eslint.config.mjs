import { fileURLToPath } from 'node:url';

import { project } from '../../tools/eslint/base.mjs';

/**
 * Local development only: src/ imports every app's module (each app's
 * entry point), e2e/ runs the built bundles. The rules of the layers live
 * in packages/server; apps never import each other.
 */
export default project({
  root: fileURLToPath(new URL('.', import.meta.url)),
  files: ['e2e/**/*.ts'],
});
