#!/usr/bin/env node
/**
 * `npm run setup` - bring a fresh clone up on Windows, macOS or Linux.
 *
 *   1. Node from .nvmrc (checked, never installed for you)
 *   2. npm install
 *   3. apps/api/.env from .env.example, if there is none (memory pub/sub and
 *      memory data: nothing else to run)
 *   4. the package the apps take built: packages/shared
 *   5. NATS: is it there (docker or nats-server)? Only needed for the
 *      scheduler, the cross-lambda e2e cases or PUBSUB=nats
 *   6. what to run next
 *
 * Safe to run again: an existing .env is never overwritten.
 * Flags: --skip-install (step 2), --check (steps 1 and 5 only).
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = new Set(process.argv.slice(2));
const WINDOWS = process.platform === 'win32';

const say = (text) => console.log(text);
const step = (n, text) => say(`\n[${n}/6] ${text}`);
const ok = (text) => say(`  ok  ${text}`);
const warn = (text) => say(`  !!  ${text}`);

/** Run a command in the repo; `shell` so npm / npx resolve on Windows too. */
function run(command, { quiet = false } = {}) {
  const result = spawnSync(command, {
    cwd: ROOT,
    shell: true,
    stdio: quiet ? 'pipe' : 'inherit',
    encoding: 'utf8',
  });
  return { ok: result.status === 0, out: `${result.stdout ?? ''}` };
}

function fail(text) {
  say(`\n  xx  ${text}`);
  process.exit(1);
}

// 1. Node
step(1, 'Node');
const wanted = readFileSync(join(ROOT, '.nvmrc'), 'utf8')
  .trim()
  .replace(/^v/, '');
const have = process.versions.node;
const major = (v) => Number(v.split('.')[0]);
if (major(have) !== major(wanted)) {
  fail(
    `Node ${have} - this repo wants ${wanted} (.nvmrc).\n` +
      (WINDOWS
        ? `      nvm-windows: nvm install ${wanted} && nvm use ${wanted}`
        : `      nvm: nvm install && nvm use   (or fnm: fnm use --install-if-missing)`),
  );
}
ok(`Node ${have}${have === wanted ? '' : ` (.nvmrc: ${wanted}, same major)`}`);

const checkOnly = args.has('--check');

// 2. install
step(2, 'npm install');
if (checkOnly || args.has('--skip-install')) ok('skipped');
else if (!run('npm install').ok) fail('npm install failed (see above)');
else ok('installed');

// 3. .env
step(3, 'apps/api/.env');
const envFile = join(ROOT, 'apps', 'api', '.env');
if (existsSync(envFile)) ok('exists - left as it is');
else if (checkOnly) warn('missing - `npm run setup` creates it');
else {
  copyFileSync(join(ROOT, 'apps', 'api', '.env.example'), envFile);
  // a fresh clone runs with nothing else installed
  const text = readFileSync(envFile, 'utf8')
    .replace(/^PUBSUB=.*$/m, 'PUBSUB=memory')
    .replace(/^PERSISTENCE=.*$/m, 'PERSISTENCE=memory');
  writeFileSync(envFile, text);
  ok('created from .env.example (PUBSUB=memory, PERSISTENCE=memory)');
  warn('sign-in as admin: set PLATFORM_ADMIN_EMAIL in apps/api/.env');
}

// 4. packages
step(4, 'build packages/shared');
if (checkOnly) ok('skipped');
else {
  if (!run('npm run build:shared').ok) fail('packages/shared did not build');
  ok('built');
}

// 5. NATS (optional)
step(5, 'NATS (optional)');
const docker = run('docker --version', { quiet: true }).ok;
const natsServer = run(
  WINDOWS ? 'where nats-server' : 'command -v nats-server',
  {
    quiet: true,
  },
).ok;
if (docker) ok('docker found: `npm run infra` starts NATS (and MongoDB)');
if (natsServer) ok('nats-server found: `nats-server` starts it on :4222');
if (!docker && !natsServer) {
  ok('not installed - not needed: the local API runs every app in ONE process');
  say(
    '      Needed only for the scheduler, the cross-lambda API e2e cases\n' +
      '      (E2E_NATS_URI) or PUBSUB=nats. Get it: https://nats.io/download/\n' +
      '      (Windows: choco install nats-server / scoop install nats-server;\n' +
      '       macOS: brew install nats-server; Linux: docker or the release binary)',
  );
}

// 6. next
step(6, 'next');
say(`  npm start            the API on :9000 (+ /altair) and the web app on :1234
  npm run verify       lint, types, specs, API e2e, changelog
  npm run e2e:frontend the browser tests (E2E_PORT=<port> if :1240 is taken)
  docs: README.md, AGENTS.md, docs/handbook/`);
