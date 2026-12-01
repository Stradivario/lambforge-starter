#!/usr/bin/env node
/**
 * Deploy the app to Lambforge in one go (CI and by hand).
 *
 *   node scripts/deploy-lambdas.mjs              # all, in order
 *   node scripts/deploy-lambdas.mjs gateway web  # only the named lambdas
 *
 * Lambdas: api, api-subscriptions (both from apps/api - API_MODE picks the
 * entry in its lambforge.yaml), gateway, web.
 *
 * Needs a logged-in gcli on the right project (`gcli login`, then
 * `gcli project:use <id>`; CI: `gcli login --ci --token ...`) and the project
 * id in lambforge.project.json (or LAMBFORGE_PROJECT_ID) - the web app is
 * built with the gateway's URL in it.
 *
 * For each lambda, from its own lambforge.yaml:
 *   1. environment - from the yaml's `environment:` block: created when
 *      missing, updated when its image/builder differ, untouched otherwise
 *   2. build       - the app's own `npm run build` (API_MODE picks the
 *      API's entry: api | subscriptions)
 *   3. deploy      - lambda:update, or lambda:create the first time
 *   4. wait        - until the build log says succeeded (fails the run on
 *      failed / timeout)
 * Order matters: api first (the gateway composes it), its subscriptions
 * twin, then the gateway, then the web app (it calls the gateway and opens
 * its WebSocket on api-subscriptions).
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const GCLI = 'npx @gapi/gcli';

const project = JSON.parse(
  readFileSync(join(ROOT, 'lambforge.project.json'), 'utf8'),
);
const PROJECT_ID = process.env.LAMBFORGE_PROJECT_ID || project.projectId;
const FUNCTIONS_URL = (
  process.env.LAMBFORGE_FUNCTIONS_URL || project.functionsUrl
).replace(/\/$/, '');
const GATEWAY_URL = `${FUNCTIONS_URL}/${PROJECT_ID}/gateway`;
// The route of api-subscriptions (apps/api/lambforge.yaml).
const SUBSCRIPTIONS_URL = `${FUNCTIONS_URL.replace(/^http/, 'ws')}/${PROJECT_ID}/subscriptions`;

/** name = the lambda's `function.name` in its lambforge.yaml. */
const TARGETS = [
  // One source, two lambdas: `env` reaches both the build and gcli, which
  // resolves the !switch tags of apps/api/lambforge.yaml from it.
  // Private federation subgraph behind the gateway.
  { name: 'api', dir: 'apps/api', env: { API_MODE: 'api' } },
  // Public WebSocket server (route `subscriptions`).
  {
    name: 'api-subscriptions',
    dir: 'apps/api',
    env: { API_MODE: 'subscriptions' },
  },
  { name: 'gateway', dir: 'apps/gateway' },
  // Parcel inlines these into the bundle (apps/frontend environment.ts).
  {
    name: 'web',
    dir: 'apps/frontend',
    env: { GRAPH_URL: GATEWAY_URL, GRAPH_WS_URL: SUBSCRIPTIONS_URL },
  },
];

const only = process.argv.slice(2);
const targets = only.length
  ? TARGETS.filter((t) => only.includes(t.name))
  : TARGETS;
if (only.length && targets.length !== only.length) {
  console.error(
    `Unknown lambda in ${only.join(', ')}. Known: ${TARGETS.map((t) => t.name).join(', ')}`,
  );
  process.exit(1);
}
if (!PROJECT_ID) {
  console.error(
    'No project id: put it in lambforge.project.json ("projectId") or set LAMBFORGE_PROJECT_ID. `npx @gapi/gcli project:list` shows yours.',
  );
  process.exit(1);
}

function run(cmd, { cwd = ROOT, env = {}, capture = false } = {}) {
  console.log(
    `$ ${cmd}${env.API_MODE ? `   (API_MODE=${env.API_MODE})` : ''}`,
  );
  return execSync(cmd, {
    cwd,
    env: { ...process.env, ...env },
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** The `environment:` block of a lambforge.yaml (plain `key: value` lines). */
function environmentBlock(dir) {
  const lines = readFileSync(join(ROOT, dir, 'lambforge.yaml'), 'utf8').split(
    '\n',
  );
  const start = lines.findIndex((l) => /^environment:\s*$/.test(l));
  if (start < 0)
    throw new Error(`${dir}/lambforge.yaml has no environment: block`);
  const env = {};
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break; // next top-level key
    const m = line.match(/^\s+(\w+):\s*(.+?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  for (const key of ['name', 'image', 'builder']) {
    if (!env[key]) throw new Error(`${dir}: environment.${key} missing`);
  }
  return env;
}

const ensured = new Set();
function ensureEnvironment(dir) {
  const env = environmentBlock(dir);
  if (ensured.has(env.name)) return;
  const flags = Object.entries(env)
    .map(([k, v]) => `--${k} ${JSON.stringify(v)}`)
    .join(' ');
  const listed = run(`${GCLI} environment:list`, { capture: true });
  const row = listed.split('\n').find((l) => l.includes(`'${env.name}'`));
  if (!row) {
    run(`${GCLI} environment:create ${flags}`, { capture: true });
    console.log(`  environment ${env.name}: created`);
  } else if (
    !row.includes(`'${env.image}'`) ||
    !row.includes(`'${env.builder}'`)
  ) {
    // The yaml changed the runtime: apply it before deploying onto it.
    run(`${GCLI} environment:update ${flags}`, { capture: true });
    console.log(`  environment ${env.name}: updated to the yaml`);
  } else {
    console.log(`  environment ${env.name}: exists, matches the yaml`);
  }
  ensured.add(env.name);
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function waitForBuild(name) {
  const deadline = Date.now() + 10 * 60_000;
  await sleep(5000);
  while (Date.now() < deadline) {
    let log = '';
    try {
      log = run(`${GCLI} lambda:build:log --name ${name}`, { capture: true });
    } catch (e) {
      log = String(e.stdout ?? '');
    }
    const status = log.match(/Status:\s*(\w+)/)?.[1];
    if (status === 'succeeded') return;
    if (status === 'failed') {
      console.error(log.split('\n').slice(-40).join('\n'));
      throw new Error(`${name}: build failed`);
    }
    await sleep(8000);
  }
  throw new Error(`${name}: build did not finish in 10 minutes`);
}

async function main() {
  // The apps import the built shared package.
  run('npm run build:shared');
  const lambdas = run(`${GCLI} lambda:list`, { capture: true });
  for (const t of targets) {
    console.log(`\n=== ${t.name} ===`);
    const cwd = join(ROOT, t.dir);
    ensureEnvironment(t.dir);
    run('npm run build', { cwd, env: t.env });
    const exists = lambdas.includes(`'${t.name}'`);
    const out = run(`${GCLI} lambda:${exists ? 'update' : 'create'}`, {
      cwd,
      env: t.env,
      capture: true,
    });
    // gcli prints the addresses (`URL:` / `Site:`) - show them.
    const urls = out.split('\n').filter((l) => /^\s*(URL|Site):/i.test(l));
    if (urls.length) console.log(urls.join('\n'));
    console.log(
      `  lambda ${t.name}: ${exists ? 'updated' : 'created'}, waiting for the build…`,
    );
    await waitForBuild(t.name);
    console.log(`  ${t.name}: build succeeded`);
  }
  console.log(`\nDeployed. API (gateway): ${GATEWAY_URL}`);
  console.log(`Subscriptions (WebSocket): ${SUBSCRIPTIONS_URL}`);
  console.log(
    `Smoke test: curl -s -X POST ${GATEWAY_URL} -H 'content-type: application/json' -d '{"query":"{ viewer { role } }"}'`,
  );
}

main().catch((e) => {
  // execSync errors carry the command's captured output.
  if (e.stdout)
    console.error(String(e.stdout).split('\n').slice(-40).join('\n'));
  if (e.stderr)
    console.error(String(e.stderr).split('\n').slice(-20).join('\n'));
  console.error(`\nDeploy failed: ${e.message}`);
  process.exit(1);
});
