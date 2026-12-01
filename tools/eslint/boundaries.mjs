// Module boundaries for every app - the rules of docs/handbook/11-code-structure.md,
// checked on RESOLVED paths (an alias and a relative path to the same file are
// the same import):
//
//   1. Inside a module import relatively, never through the module's own alias
//      (its entry point imports you back: a cycle, and a decorated class is
//      `undefined` inside it, so DI injects nothing).
//   2. From outside, a module is reached only through its entry point
//      (`@core/theme` -> core/theme/index.ts): never a file behind it, never a
//      relative path that climbs into it.
//   3. Layers point one way: a file never imports a higher layer, and features
//      (route folders) never import each other.
//
// Usage (an app's eslint.config.mjs):
//   import { boundaries } from '../../tools/eslint/boundaries.mjs';
//   export default defineConfig([..., boundaries({ ... })]);
import { existsSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const isFile = (p) => existsSync(p) && statSync(p).isFile();

function resolveFile(base) {
  for (const c of [base, `${base}.ts`, join(base, 'index.ts')]) {
    if (isFile(c)) return c;
  }
  return null;
}

/**
 * @param {object} o
 * @param {string} o.root     the app folder (where its tsconfig lives)
 * @param {string} o.src      tsconfig baseUrl, relative to root ('src')
 * @param {Record<string, string>} o.aliases  alias -> folder or file, relative
 *   to src: { '@core': 'app/core', '@config': 'config.ts' }
 * @param {{ dir: string, each?: boolean, nested?: string[], open?: string[], lazy?: string[] }[]} o.modules
 *   A module is a folder with one entry point (`index.ts`). `each: true`: every
 *   sub-folder of `dir` is a module (`app/core/theme`), files directly in `dir`
 *   are open (reachable by path, e.g. core.module.ts). `nested`: sub-folders
 *   whose sub-folders are modules (`app/shared/components/<name>`). `open`:
 *   sub-folders reachable by file path (styles). `lazy`: files loaded with
 *   `import()` - they are their own entry point.
 * @param {{ name: string, paths: string[] }[]} o.layers  lowest first, paths
 *   relative to src (folder or file). A file outside every layer is the top.
 * @param {string[]} [o.features]  route folders (relative to src) that never
 *   import each other.
 */
export function boundaries(o) {
  const SRC = resolve(o.root, o.src);
  const rel = (p) => relative(SRC, p).split(sep).join('/');
  const under = (p, dir) => p === dir || p.startsWith(`${dir}/`);

  function moduleOf(file) {
    const r = rel(file);
    for (const m of o.modules) {
      if (!under(r, m.dir)) continue;
      const rest = r.slice(m.dir.length + 1).split('/');
      if (!m.each) return m.dir;
      if (rest.length < 2) return null; // a file directly in dir: open
      if ((m.open ?? []).includes(rest[0])) return null;
      if ((m.nested ?? []).includes(rest[0])) {
        return rest.length > 2 ? `${m.dir}/${rest[0]}/${rest[1]}` : null;
      }
      return `${m.dir}/${rest[0]}`;
    }
    return null;
  }
  const isLazy = (file) =>
    o.modules.some((m) =>
      (m.lazy ?? []).some((l) => rel(file) === `${m.dir}/${l}`),
    );
  const layerOf = (file) => {
    const r = rel(file);
    const i = o.layers.findIndex((l) =>
      l.paths.some((p) => under(r, p.replace(/\.ts$/, '')) || r === p),
    );
    return i === -1 ? o.layers.length : i;
  };
  const featureOf = (file) =>
    (o.features ?? []).find((f) => under(rel(file), f));
  const layerName = (i) =>
    i === o.layers.length ? 'the app root' : o.layers[i].name;

  function target(importer, spec) {
    const s = spec.replace(/^(url|bundle-text):/, '');
    if (s.startsWith('.'))
      return { file: resolveFile(resolve(dirname(importer), s)), alias: false };
    for (const [alias, to] of Object.entries(o.aliases)) {
      if (s === alias || s.startsWith(`${alias}/`)) {
        return {
          file: resolveFile(join(SRC, to, s.slice(alias.length))),
          alias: true,
        };
      }
    }
    return null;
  }

  const rule = {
    meta: { type: 'problem', schema: [] },
    create(context) {
      const importer = context.filename;
      if (!rel(importer) || rel(importer).startsWith('..')) return {};
      const check = (node, spec) => {
        if (typeof spec !== 'string') return;
        const t = target(importer, spec);
        if (!t || !t.file) return;
        const report = (message) => context.report({ node, message });
        const mi = moduleOf(importer);
        const mt = moduleOf(t.file);
        if (mt && mt === mi && t.alias) {
          return report(
            `Inside ${mt} import relatively: its entry point imports this file back (cycle).`,
          );
        }
        if (mt && mt !== mi) {
          const entry = join(SRC, mt, 'index.ts');
          if (!t.alias) {
            return report(
              `${mt} is a module: import it through its entry point alias, never a relative path into it.`,
            );
          }
          if (t.file !== entry && !isLazy(t.file)) {
            return report(
              `Import ${mt} through its entry point, not ${rel(t.file)}.`,
            );
          }
        }
        const li = layerOf(importer);
        const lt = layerOf(t.file);
        if (lt > li) {
          return report(
            `${layerName(li)} must not import ${layerName(lt)} (${rel(t.file)}): dependencies point down.`,
          );
        }
        const fi = featureOf(importer);
        const ft = featureOf(t.file);
        if (fi && ft && fi !== ft) {
          return report(
            `Feature ${fi} must not import feature ${ft}: move what both need into core (services) or shared (components).`,
          );
        }
      };
      const fromSource = (node) => check(node, node.source?.value);
      return {
        ImportDeclaration: fromSource,
        ExportNamedDeclaration: fromSource,
        ExportAllDeclaration: fromSource,
        ImportExpression: (node) => check(node, node.source?.value),
      };
    },
  };

  return {
    files: [`${o.src}/**/*.ts`],
    plugins: { boundaries: { rules: { 'entry-points': rule } } },
    rules: { 'boundaries/entry-points': 'error' },
  };
}
