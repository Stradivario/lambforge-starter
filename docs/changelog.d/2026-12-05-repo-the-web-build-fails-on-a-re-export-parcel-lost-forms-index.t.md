## 2026-12-05 - repo: The web build fails on a re-export Parcel lost; forms/index.ts is a pure barrel

**Feature:** repo · **Type:** fix

- Found in an app built from these starters (2026-12-05): Parcel's
  production build (scope hoisting) lost names from `export * from './x'`
  in a file that ALSO imported names from `./x`; a lazy page read
  `undefined` on a click. `npm start` and the browser suite never show it.
  Not a circular import (none, checked).
- `packages/shared/src/forms/index.ts` was such a file: the engine and the
  registry move to `forms/forms.ts`, `index.ts` only re-exports.
- `scripts/check-bundle-exports.mjs <dist>`: every name a module of the
  production bundle forwards must exist in the module it points at; the
  frontend's `build` runs it after `parcel build`, so a broken bundle never
  deploys. AGENTS.md pitfall. Both starters (`starter-sync.json`).
- **Test:** `npm run build` in apps/frontend ends with "[bundle] N
  re-exports across M modules, all resolve"; on the broken app's deployed
  bundle the script named exactly the two lost forms.
- **Debug:** `[bundle] N re-export(s) lead nowhere` names them; look for a
  file that imports from a module and `export *`s it.
- **Verification:** lint, typecheck, unit specs and the production web
  build with the check, in both starters.
