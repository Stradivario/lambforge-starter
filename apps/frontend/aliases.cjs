// The app's import aliases, ONE list for ESLint (import sorting + module
// boundaries) and Jest (moduleNameMapper). Keep tsconfig.json `paths` equal:
// Parcel and the editor read those. Parcel rejects a bare `@core`, so the
// frontend aliases are always used with a module after them (`@core/session`).
module.exports = {
  '@core': 'app/core',
  '@shared': 'app/shared',
  '@introspection': 'app/@introspection',
  '@app': 'app',
};
