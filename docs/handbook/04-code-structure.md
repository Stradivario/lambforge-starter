# 4. Code structure

Three rules, checked by ESLint (`boundaries/entry-points`,
`tools/eslint/boundaries.mjs`) on resolved paths:

1. **Inside a module, import relatively** - never through the module's own
   alias (its entry point imports you back: a cycle, and a decorated class is
   `undefined` inside a cycle, so DI injects nothing).
2. **From outside, only the entry point** (`index.ts`): `@auth`, `@notifier`,
   `@core/app`. Never a file behind it, never a relative path into it.
3. **Layers point down, features never import each other.**

## Modules and layers

| App | Layer (lowest first) | What lives there |
|---|---|---|
| api | config | `app.constants.ts`, `app.context.ts`, `app.errors.ts`, `config.ts` |
| | database | `app/database` - the connection and the document store |
| | auth | `app/auth` - identity, permission maps, the audit map |
| | audit | `app/audit` - `AuditLog` |
| | notifier | `app/notifier` - the outbox and its delivery |
| | a domain | `app/account`, `app/admin`, `app/forms`, `app/todos`, `app/notifications` |
| frontend | config | `environment.ts`, `@introspection` |
| | core | `app/core/<module>` - services used by several features |
| | shared | `app/shared/<module>`, `app/shared/components/<name>` - reusable UI |
| | a feature | one folder per route: `app/todos`, `app/notifications`, `app/profile`, `app/admin`, `app/welcome`, `app/not-found` |

The lists live in each app's `eslint.config.mjs` (`modules`, `layers`,
`features` / `domains`): a new domain or route folder goes there too.

Files directly in a container folder are open (`core/core.module.ts`,
`shared/shared.module.ts`, `app.module.ts`): they wire modules together.

## Where does it go?

- Two API domains need the same thing -> a layer below (`audit`,
  `notifier`), or read the other domain's collection through `Stores`.
- Two features need the same service -> frontend `core/<module>`.
- Two features need the same component -> `shared/components/<name>`.
- The API and the frontend need the same rule -> `packages/shared` (pure:
  no I/O, no framework).
- Otherwise -> the feature's own folder. One folder per component.

## Entry points

`index.ts` exports what others use - and nothing that has a cost at import:

- never a lazy module (`core/auth/platform-auth.ts` is loaded with
  `import()`; it is declared `lazy` in the ESLint config so the alias path to
  the file is allowed);
- API domain entry points export the module class (and what a layer above
  may need, nothing more).

## Aliases

Each app keeps ONE list, `aliases.cjs`, used by ESLint (import groups +
boundaries) and Jest (`moduleNameMapper`); `tsconfig.json` `paths` must say
the same for the bundler and the editor. API: `@auth`, `@database`,
`@audit`, `@notifier`, `@account`, `@todos`, `@notifications`, `@admin`,
`@forms`, `@app`, `@config`. Frontend: `@core`, `@shared`,
`@introspection`, `@app`. Imports are sorted: packages, then the app's
aliases, then relative files (`npm run lint:fix`).

Workspace packages are imported by name (`@starter/shared`) and resolve to
their built `dist/` (in Jest: to their source, `tools/jest/preset.cjs`).

## Adding things

Skills `code-structure` (the lists), `add-feature`, `new-app`.
