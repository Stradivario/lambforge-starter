// The app's import aliases, ONE list for ESLint (import sorting + module
// boundaries) and Jest (moduleNameMapper). Keep tsconfig.json `paths` equal:
// gcli's bundler and the editor read those.
module.exports = {
  '@auth': 'app/auth',
  '@database': 'app/database',
  '@audit': 'app/audit',
  '@notifier': 'app/notifier',
  '@account': 'app/account',
  '@todos': 'app/todos',
  '@notifications': 'app/notifications',
  '@admin': 'app/admin',
  '@forms': 'app/forms',
  '@app': 'app',
  '@config': 'config.ts',
};
