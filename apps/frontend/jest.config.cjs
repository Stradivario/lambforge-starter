const { preset } = require('../../tools/jest/preset.cjs');

// Unit specs of pure code (reducers, selectors, helpers) next to the source.
// Anything that needs a browser is a Playwright spec in e2e/.
module.exports = preset({ rootDir: __dirname, aliases: require('./aliases.cjs') });
