# 4. Code structure

Three rules, checked by ESLint (`boundaries/entry-points`,
`tools/eslint/boundaries.mjs`) on resolved paths:

1. **Inside a module, import relatively** - never through the module's own
   alias (its entry point imports you back: a cycle, and a decorated class is
   `undefined` inside a cycle, so DI injects nothing).
2. **From outside, only the entry point** (`index.ts`): `@starter/server`,
   `@core/app`. Never a file behind it, never a relative path into it.
3. **Layers point down, features and apps never import each other.**

## Modules and layers

| Project | Layer (lowest first) | What lives there |
|---|---|---|
| `packages/server` (`@starter/server`) | base | `base/` - `constants.ts` (`ENVIRONMENT`), `context.ts`, `errors.ts` |
| | database | `database/` - the connection and the document store |
| | auth | `auth/` - identity, permission maps, the audit map, the socket's auth |
| | changes | `changes/` - `LiveChanges`: "this changed, by id" to who sees it |
| | audit | `audit/` - `AuditLog` (tells `Activity` through `changes`) |
| | notifier | `notifier/` - the outbox and its delivery, the `Notification` type |
| `apps/account`, `admin`, `todos`, `notifications`, `subscriptions` | the app | one app per lambda: `src/mode.ts`, `config.ts`, `app.module.ts`, `main.ts`, `index.ts` + its domain folder(s) (`src/todos/`; `account`: `src/account/`, `src/forms/`) - relative imports inside, `@starter/server` / `@starter/shared` from outside, never another app |
| `apps/api` (local only) | - | `src/app.module.ts` imports every app's module by package name (`@starter/<app>`) |
| frontend | config | `environment.ts`, `@introspection` |
| | core | `app/core/<module>` - services used by several features |
| | shared | `app/shared/<module>`, `app/shared/components/<name>` - reusable UI |
| | a feature | one folder per route: `app/todos`, `app/notifications`, `app/profile`, `app/admin`, `app/welcome`, `app/sign-in`, `app/not-found` |

The lists live in `eslint.config.mjs`: `layers` of
`packages/server/eslint.config.mjs` (a new layer goes there, in order), and
the frontend's `modules`, `layers`, `features` (a new route folder goes
there too).

Files directly in a container folder are open (`core/core.module.ts`,
`shared/shared.module.ts`, `app.module.ts`): they wire modules together.

## Where does it go?

- Two API apps need the same thing -> a layer of `packages/server`
  (`audit`, `changes`, `notifier`), or read the other app's collection
  through `Stores`. Only what more than one app uses goes there.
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
- An API app's `src/index.ts` exports its module class(es) for the local
  `apps/api` (nothing more); a layer's `index.ts` what the apps use.

## Aliases

Only the frontend has path aliases: ONE list, `apps/frontend/aliases.cjs`,
used by ESLint (import groups + boundaries) and Jest (`moduleNameMapper`);
`tsconfig.json` `paths` must say the same for the bundler and the editor:
`@core`, `@shared`, `@introspection`, `@app`. The API apps have none: their
own files are relative, everything else is a workspace package. Imports are
sorted: packages, then the app's aliases, then relative files
(`npm run lint:fix`).

Workspace packages are imported by name (`@starter/shared`,
`@starter/server`, `@starter/<app>` in `apps/api`); `@starter/shared`
resolves to its built `dist/`, `@starter/server` and the apps to their
TypeScript source (in Jest every package to its source,
`tools/jest/preset.cjs`). A new package or app is found after `npm install`
(links the workspace) and `npx nx sync` (tsconfig references).

## Adding things

Skills `code-structure` (the lists), `add-feature`, `new-app`.
