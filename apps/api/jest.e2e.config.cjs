const { preset } = require('../../tools/jest/preset.cjs');

// Runs against the BUILT bundle (dist/main.js): `nx e2e api` builds first.
module.exports = preset({
  rootDir: __dirname,
  kind: 'e2e',
  aliases: require('./aliases.cjs'),
});
