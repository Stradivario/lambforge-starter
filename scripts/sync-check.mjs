#!/usr/bin/env node
/**
 * Keeps the two Lambforge starters from drifting apart.
 *
 *   lambforge-starter-simple  one lambda: the whole API, no gateway
 *   lambforge-starter         the grown-up shape: an app per domain, a
 *                             gateway, NATS, a separate WebSocket server
 *
 * Much of the code is the same in both (tooling, the auth / database layers,
 * the forms engine, the frontend core, the framework skills). Each repo lists
 * those files in its `starter-sync.json`:
 *
 *   "same":  paths (or globs ending in `/**`) that are byte-identical in both
 *   "pairs": { "here": "<path in this repo>", "there": "<path in the other>" }
 *            for a file that lives at another path over there
 *
 * This script compares them with the other starter checked out next to this
 * one (`../<sibling>`, or STARTER_SIBLING=<dir>):
 *
 *   node scripts/sync-check.mjs           list the drift, exit 1 if any
 *   node scripts/sync-check.mjs --warn    list it, exit 0 (`npm run verify`)
 *   node scripts/sync-check.mjs --diff    also print each difference
 *
 * A difference is a decision, not an error: carry a generic change to the
 * other starter in the same piece of work - or, when the change belongs to
 * this one only, take the file out of the list and say why in the
 * changelog fragment. No sibling checked out (an app made from a starter):
 * nothing to compare, exit 0.
 *
 * Plain Node (>= 18), no dependencies. The SAME file in both starters.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const config = JSON.parse(
  readFileSync(join(root, 'starter-sync.json'), 'utf8'),
);
const sibling = resolve(
  root,
  process.env.STARTER_SIBLING ?? join('..', config.sibling),
);

if (!existsSync(join(sibling, 'starter-sync.json'))) {
  console.log(
    `[sync] ${config.sibling} is not checked out next to this repo - nothing to compare.`,
  );
  process.exit(0);
}

const IGNORED = new Set(['node_modules', 'dist', '.nx', '.parcel-cache']);
const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((name) => {
        if (IGNORED.has(name)) return [];
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
      })
    : [];

/** `a/b/**` -> every file under a/b in either repo; a path -> itself. */
const expand = (entry) => {
  if (!entry.endsWith('/**')) return [entry];
  const base = entry.slice(0, -3);
  const found = new Set(
    [root, sibling].flatMap((repo) =>
      walk(join(repo, base)).map((file) => relative(repo, file)),
    ),
  );
  return [...found].sort();
};

const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null);

const checks = [
  ...config.same.flatMap(expand).map((path) => ({ here: path, there: path })),
  ...config.pairs,
];

const drift = [];
for (const { here, there } of checks) {
  const mine = read(join(root, here));
  const theirs = read(join(sibling, there));
  if (mine === theirs) continue;
  const label = here === there ? here : `${here} <-> ${there}`;
  if (mine === null) drift.push({ label, why: 'missing here' });
  else if (theirs === null)
    drift.push({ label, why: `missing in ${config.sibling}` });
  else drift.push({ label, why: 'differs', here, there });
}

if (!drift.length) {
  console.log(`[sync] ${checks.length} shared files match ${config.sibling}.`);
  process.exit(0);
}

console.log(
  `[sync] ${drift.length} of ${checks.length} shared files differ from ${config.sibling}:`,
);
for (const d of drift) {
  console.log(`  - ${d.label} (${d.why})`);
  if (args.has('--diff') && d.why === 'differs') {
    try {
      execFileSync(
        'git',
        [
          '--no-pager',
          'diff',
          '--no-index',
          '--',
          join(sibling, d.there),
          join(root, d.here),
        ],
        { stdio: 'inherit' },
      );
    } catch {
      // git diff --no-index exits 1 when the files differ
    }
  }
}
console.log(
  '[sync] Carry a generic change to the other starter, or take the file out of starter-sync.json and say why in the changelog (AGENTS.md, "Two starters").',
);
process.exit(args.has('--warn') ? 0 : 1);
