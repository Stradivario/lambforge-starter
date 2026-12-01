import { fileURLToPath } from 'node:url';

import { project } from '../../tools/eslint/base.mjs';

export default project({
  root: fileURLToPath(new URL('.', import.meta.url)),
});
