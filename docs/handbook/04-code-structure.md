# 4. Code structure

Three rules, checked by ESLint (`boundaries/entry-points`,
`tools/eslint/boundaries.mjs`) on resolved paths:

1. **Inside a module, import relatively** - never through the module's own
   alias (its entry point imports you back: a cycle, and a decorated class is
   `undefined` inside a cycle, so DI injects nothing).
2. **From outside, only the entry point** (`index.ts`): `@auth`,
   `@core/session`. Never a file behind it, never a relative path into it.
3. **Layers point down, features never import each other.**

## Modules and layers

| App | Layer (lowest first) | What lives there |
|---|---|---|
| api | config | `app.constants.ts`, `app.context.ts`, `config.ts` |
| | database | `app/database` - connections |
| | auth | `app/auth` - identity, permission maps |
| | features | `app/notes`, your domains |
| frontend | config | `environment.ts`, `@introspection` |
| | core | `app/core/<module>` - services used by several features |
| | shared | `app/shared/<module>`, `app/shared/components/<name>` - reusable UI |
| | features | `app/home`, `app/notes`... one folder per route |

Files directly in a container folder are open (`core/core.module.ts`,
`shared/shared.module.ts`, `app.module.ts`): they wire modules together.

## Where does it go?

- Two features need the same service -> frontend `core/<module>`; API: a
  module in a lower layer.
- Two features need the same component -> `shared/components/<name>`.
- The API and the frontend need the same rule -> `packages/shared` (pure).
- Otherwise -> the feature's own folder. One folder per component.

## Entry points

`index.ts` exports what others use - and nothing that has a cost at import:

- never a lazy module (`core/auth/platform-auth.ts` is loaded with
  `import()`; it is declared `lazy` in the ESLint config so the alias path to
  the file is allowed);
- API feature entry points export the module class only.

## Aliases

Each app keeps ONE list, `aliases.cjs`, used by ESLint (import groups +
boundaries) and Jest (`moduleNameMapper`); `tsconfig.json` `paths` must say
the same for the bundler and the editor. Imports are sorted: packages, then
the app's aliases, then relative files (`npm run lint:fix`).

Workspace packages are imported by name (`@starter/shared`) and resolve to
their built `dist/` (in Jest: to their source).

## Adding things

Skill `code-structure` (the three lists), `add-feature`, `new-app`.
