// Jest settings every project shares. A project's jest.config.cjs:
//
//   const { preset } = require('../../tools/jest/preset.cjs');
//   module.exports = preset({ rootDir: __dirname, aliases: { '@auth': 'app/auth' } });
//
// Two kinds of test, picked by file name (docs/handbook/05-testing.md):
//   src/**/*.spec.ts       unit specs, next to the code       `nx test <app>`
//   e2e/**/*.e2e-spec.ts   against the BUILT bundle / a server `nx e2e <app>`
const { existsSync, readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const PACKAGES = join(__dirname, '..', '..', 'packages');

/**
 * Workspace packages (`packages/*`) resolve to their SOURCE in specs: their
 * built `dist/` is ESM (Jest runs CommonJS), and a spec must not depend on a
 * build being fresh.
 */
function workspacePackages() {
  const map = {};
  for (const dir of readdirSync(PACKAGES, { withFileTypes: true })) {
    const manifest = join(PACKAGES, dir.name, 'package.json');
    const entry = join(PACKAGES, dir.name, 'src', 'index.ts');
    if (!dir.isDirectory() || !existsSync(manifest) || !existsSync(entry)) {
      continue;
    }
    const name = JSON.parse(readFileSync(manifest, 'utf8')).name;
    map[`^${name}$`] = entry;
    // a subpath entry (`@starter/server/storage`) -> its source folder
    map[`^${name}/(.*)$`] = join(PACKAGES, dir.name, 'src', '$1');
  }
  return map;
}

/**
 * @param {object} o
 * @param {string} o.rootDir   the project folder (__dirname)
 * @param {'unit'|'e2e'} [o.kind]  default 'unit'
 * @param {Record<string, string>} [o.aliases]  tsconfig path alias -> folder
 *   or file relative to src (the same map the project's ESLint config has)
 * @param {'node'|'jsdom'} [o.testEnvironment]
 */
function preset(o) {
  const kind = o.kind ?? 'unit';
  const src = join(o.rootDir, 'src');
  const moduleNameMapper = workspacePackages();
  for (const [alias, to] of Object.entries(o.aliases ?? {})) {
    const target = join(src, to);
    if (to.endsWith('.ts')) {
      moduleNameMapper[`^${alias}$`] = target;
      continue;
    }
    // A module with an entry point is imported bare (`@auth`); a folder
    // alias by path (`@app/app.context`).
    if (existsSync(join(target, 'index.ts'))) {
      moduleNameMapper[`^${alias}$`] = join(target, 'index.ts');
    }
    moduleNameMapper[`^${alias}/(.*)$`] = `${target}/$1`;
  }
  return {
    rootDir: o.rootDir,
    testEnvironment: o.testEnvironment ?? 'node',
    moduleFileExtensions: ['ts', 'js', 'json', 'node'],
    transform: {
      '^.+\\.ts$': [
        'ts-jest',
        {
          tsconfig: join(o.rootDir, 'tsconfig.spec.json'),
          // Type errors are `nx typecheck`'s job; specs stay fast.
          diagnostics: false,
        },
      ],
    },
    moduleNameMapper,
    testRegex:
      kind === 'e2e' ? '/e2e/.*\\.e2e-spec\\.ts$' : '/src/.*\\.spec\\.ts$',
    testPathIgnorePatterns: ['/node_modules/', '/dist/'],
    // An e2e suite boots a real server: one at a time, generous timeout.
    ...(kind === 'e2e' ? { maxWorkers: 1, testTimeout: 60_000 } : {}),
    verbose: true,
  };
}

module.exports = { preset };
