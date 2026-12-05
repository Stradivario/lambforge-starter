#!/usr/bin/env node
/**
 * Deploy the app to Lambforge in one go (CI and by hand).
 *
 *   node scripts/deploy-lambdas.mjs              # all, in order
 *   node scripts/deploy-lambdas.mjs gateway web  # only the named lambdas
 *
 * Lambdas, each from its own app: account, admin, todos, notifications
 * (private subgraphs), subscriptions (the public WebSocket server), gateway,
 * scheduler, mcp, web. apps/api is never deployed (local development).
 *
 * Needs a logged-in gcli (`gcli login`; CI: `gcli login --ci --token ...`).
 * The project comes from lambforge.project.json (or LAMBFORGE_PROJECT_ID):
 * the script runs `gcli project:use <id>` FIRST, every time - a deploy must
 * never land in whatever project the machine used last.
 *
 * For each lambda, from its own lambforge.yaml:
 *   1. environment - from the yaml's `environment:` block: created when
 *      missing, updated when its image/builder differ, untouched otherwise
 *   2. build       - the app's own `npm run build`
 *   3. deploy      - lambda:update, or lambda:create the first time
 *   4. wait        - until the build log says succeeded (fails the run on
 *      failed / timeout)
 * Order matters: the subgraphs first (the gateway composes them), the
 * WebSocket server, the gateway, then what calls it - the scheduler, the MCP
 * server (it introspects the gateway at start) and the web app.
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// the repo's own gcli (devDependencies): npx takes node_modules/.bin first
const GCLI = 'npx gcli';

const project = JSON.parse(
  readFileSync(join(ROOT, 'lambforge.project.json'), 'utf8'),
);
const PROJECT_ID = process.env.LAMBFORGE_PROJECT_ID || project.projectId;
const FUNCTIONS_URL = (
  process.env.LAMBFORGE_FUNCTIONS_URL || project.functionsUrl
).replace(/\/$/, '');
const GATEWAY_URL = `${FUNCTIONS_URL}/${PROJECT_ID}/gateway`;
// The route of the public WebSocket lambda (apps/subscriptions/lambforge.yaml).
const SUBSCRIPTIONS_URL = `${FUNCTIONS_URL.replace(/^http/, 'ws')}/${PROJECT_ID}/subscriptions`;
const MCP_URL = `${FUNCTIONS_URL}/${PROJECT_ID}/mcp`;

/** Build-time settings of the web app: lambforge.project.json `web`. */
const WEB = Object.fromEntries(
  Object.entries(project.web ?? {}).filter(([key]) => !key.startsWith('_')),
);

/**
 * name = the lambda's `function.name` in its lambforge.yaml; one app = one
 * lambda (apps/api is local development only, never deployed). `env`
 * reaches the build (the web app's settings).
 */
const TARGETS = [
  // The private federation subgraphs, one app each (a new one goes here,
  // BEFORE the gateway that composes it)...
  { name: 'account', dir: 'apps/account' },
  { name: 'admin', dir: 'apps/admin' },
  { name: 'todos', dir: 'apps/todos' },
  { name: 'notifications', dir: 'apps/notifications' },
  // ...and the one public WebSocket server (route `subscriptions`).
  { name: 'subscriptions', dir: 'apps/subscriptions' },
  { name: 'gateway', dir: 'apps/gateway' },
  // The daily cron: asks the jobs over NATS (request / reply).
  { name: 'scheduler', dir: 'apps/scheduler' },
  // No code: lambforge.yaml is the whole lambda. It reads the gateway's
  // schema when its pod starts - redeploy it after a schema change.
  { name: 'mcp', dir: 'apps/mcp' },
  // Parcel inlines these into the bundle (apps/frontend environment.ts).
  {
    name: 'web',
    dir: 'apps/frontend',
    env: {
      NODE_ENV: 'production',
      ...WEB,
      GRAPH_URL: GATEWAY_URL,
      GRAPH_WS_URL: SUBSCRIPTIONS_URL,
      MCP_URL,
    },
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
    'No project id: put it in lambforge.project.json ("projectId") or set LAMBFORGE_PROJECT_ID. `npx gcli project:list` shows yours.',
  );
  process.exit(1);
}

function run(cmd, { cwd = ROOT, env = {}, capture = false } = {}) {
  console.log(
    `$ ${cmd}`,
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

/**
 * The row of `name` in a gcli list (`environment:list`, `lambda:list`).
 * gcli prints a table (older versions printed quoted values): a row matches
 * when one of its cells IS the name - never a substring (`web` in `webhook`).
 */
function rowOf(listing, name) {
  return listing
    .split('\n')
    .find((line) =>
      line
        .split(/\s+/)
        .map((cell) => cell.replace(/^['"]|['"]$/g, ''))
        .includes(name),
    );
}

const ensured = new Set();
function ensureEnvironment(dir) {
  const env = environmentBlock(dir);
  if (ensured.has(env.name)) return;
  const flags = Object.entries(env)
    .map(([k, v]) => `--${k} ${JSON.stringify(v)}`)
    .join(' ');
  const listed = run(`${GCLI} environment:list`, { capture: true });
  const row = rowOf(listed, env.name);
  if (!row) {
    run(`${GCLI} environment:create ${flags}`, { capture: true });
    console.log(`  environment ${env.name}: created`);
  } else if (!row.includes(env.image) || !row.includes(env.builder)) {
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
  // ALWAYS: this repo deploys into its own project, whatever was used last.
  run(`${GCLI} project:use ${PROJECT_ID}`, { capture: true });
  console.log(`project: ${PROJECT_ID}`);
  // The apps import the built shared package.
  run('npm run build:shared');
  const lambdas = run(`${GCLI} lambda:list`, { capture: true });
  for (const t of targets) {
    console.log(`\n=== ${t.name} ===`);
    const cwd = join(ROOT, t.dir);
    ensureEnvironment(t.dir);
    run('npm run build', { cwd, env: t.env });
    const exists = !!rowOf(lambdas, t.name);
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
  console.log(`MCP server (AI assistants): ${MCP_URL}`);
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
