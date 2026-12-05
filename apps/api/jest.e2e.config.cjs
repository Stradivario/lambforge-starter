const { preset } = require('../../tools/jest/preset.cjs');

// Runs against the BUILT bundles (each app's dist/main.js + dist/local.js):
// `nx e2e api` builds first.
module.exports = preset({
  rootDir: __dirname,
  kind: 'e2e',
});
