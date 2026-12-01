const { preset } = require('../../tools/jest/preset.cjs');

module.exports = preset({ rootDir: __dirname, aliases: require('./aliases.cjs') });
