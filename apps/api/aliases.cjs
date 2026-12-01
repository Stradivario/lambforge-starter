// The app's import aliases, ONE list for ESLint (import sorting + module
// boundaries) and Jest (moduleNameMapper). Keep tsconfig.json `paths` equal:
// gcli's bundler and the editor read those.
module.exports = {
  '@auth': 'app/auth',
  '@database': 'app/database',
  '@notes': 'app/notes',
  '@app': 'app',
  '@config': 'config.ts',
};
