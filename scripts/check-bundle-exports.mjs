#!/usr/bin/env node
/**
 * Checks a Parcel production build for re-exports that lead nowhere.
 *
 * Parcel's scope hoisting can drop a name from a module's exports while
 * another module still forwards it (`export * from './x'` in a file that
 * also imports names from `./x`): the page then reads `undefined` at run
 * time, only in production, only when that code runs - `npm start` and the
 * browser suite never show it. It happened on 2026-12-05 in an app built
 * from this starter: a form imported from the shared package was
 * `undefined` ("Cannot read properties of undefined (reading 'name')").
 *
 * In the built bundles every module is registered as
 *   r("<id>", function (t, n) { e(t.exports, "<name>", () => ...), ...; <body> })
 * and a forwarded name is `e(t.exports, "<name>", () => l("<other>").<name>)`.
 * This script finds every forwarded name whose target module does not
 * export it.
 *
 *   node scripts/check-bundle-exports.mjs [dist-dir]   (default apps/frontend/dist)
 *
 * Exit 1 with the list when one is found. Run after `parcel build` (the
 * frontend's `build` script runs it). Plain Node, no dependencies.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? 'apps/frontend/dist');
const source = readdirSync(dir)
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(join(dir, f), 'utf8'))
  .join('\n');

// A module's exports: every e(<x>.exports, ...) call in its body (Parcel
// puts them first, but after any hoisted helper functions). The body ends
// where the next module is registered.
const MODULE = /\("([A-Za-z0-9]{5})",function\((\w+),\w+\)\{/g;
const modules = [...source.matchAll(MODULE)];
const exportsOf = new Map();
const forwards = [];
modules.forEach((m, i) => {
  const [, id, obj] = m;
  const start = m.index + m[0].length;
  const end = modules[i + 1]?.index ?? source.length;
  const body = source.slice(start, end);
  const names = new Set();
  const call = new RegExp(
    `\\b[\\w$]+\\(${obj}\\.exports,"(\\w+)",\\(\\)=>(?:\\w+\\("([A-Za-z0-9]{5})"\\)\\.(\\w+))?`,
    'g',
  );
  for (const c of body.matchAll(call)) {
    names.add(c[1]);
    if (c[2]) forwards.push({ from: id, name: c[1], to: c[2], as: c[3] });
  }
  // a module registered twice (shared bundles) keeps every name it has
  exportsOf.set(id, new Set([...(exportsOf.get(id) ?? []), ...names]));
});

const dangling = forwards.filter(
  (f) => exportsOf.has(f.to) && !exportsOf.get(f.to).has(f.as),
);
if (!exportsOf.size) {
  console.error(`[bundle] no Parcel modules found in ${dir}`);
  process.exit(1);
}
if (dangling.length) {
  console.error(
    `[bundle] ${dangling.length} re-export(s) lead nowhere - the page would read undefined:`,
  );
  for (const d of dangling)
    console.error(
      `  - ${d.name}: module ${d.from} -> ${d.to}, which does not export ${d.as}`,
    );
  console.error(
    '[bundle] Look for a file that both imports names from a module and `export *`s it: make it a pure barrel (packages/shared/src/forms/index.ts is one).',
  );
  process.exit(1);
}
console.log(
  `[bundle] ${forwards.length} re-exports across ${exportsOf.size} modules, all resolve.`,
);
