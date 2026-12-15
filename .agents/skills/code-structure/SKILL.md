---
name: code-structure
description: Where code goes and how it imports in every app - modules with one entry point (index.ts), features by route with one folder per component, relative imports inside a module, the entry-point alias from outside, layers that point down, features / apps that never import each other, the API apps (one per lambda) on the layers of packages/server (@starter/server, relative imports inside), lazy modules that are never re-exported, the ESLint boundaries rule, the frontend alias lists (tsconfig paths, aliases.cjs). USE BEFORE creating a file, folder, component, service, route, domain, app, layer or module, moving code, adding an import alias, or when ESLint reports boundaries/entry-points.
---

# Code structure

Guide: `docs/handbook/04-code-structure.md`. Rule: `tools/eslint/boundaries.mjs`
(each app's `eslint.config.mjs` passes its module / layer / feature lists).

## Where

| App | Modules (entry point = `index.ts`) | Layers, lowest first |
|---|---|---|
| `packages/server` (`@starter/server`) | one folder per layer, all exported from `src/index.ts` | `base` (`constants.ts` = `ENVIRONMENT`, `context.ts`, `errors.ts`) -> `database` -> `auth` -> `changes` -> `audit` -> `notifier` (ESLint `layers` in `packages/server/eslint.config.mjs`) |
| `apps/account`, `admin`, `todos`, `notifications`, `subscriptions` | one app per lambda: `src/mode.ts`, `config.ts`, `app.module.ts`, `main.ts`, `index.ts` + its domain folder(s) (`src/todos/`; `account` has `src/account/` + `src/forms/`) | imports `@starter/server` and `@starter/shared` only - never another app |
| `apps/api` (local only) | `src/app.module.ts` imports every app's module (`@starter/<app>`, each app's `index.ts`) | - |
| `apps/frontend` | `app/core/<module>` (`@core/app`, `@core/i18n`, `@core/navigation`, `@core/providers`, `@core/theme`...), `app/shared/<module>` (`@shared/styles`, `@shared/icons`), `app/shared/components/<name>` (`@shared/components/dynamic-form`) | config (`environment.ts`, `@introspection`) -> core -> shared -> a feature (route folders: `todos`, `notifications`, `profile`, `admin`, `welcome`, `sign-in`, `not-found`) |
| `packages/shared` | one folder per area (`activity`, `dates`, `forms`, `i18n`, `introspection`, `notify`, `todos`), all exported from `src/index.ts` | - |

- Frontend: a service used by 2+ features -> `core/<module>`; a reusable
  component -> `shared/components/<name>`; everything else in its route's
  folder, one folder per component (`todos/components/todos-page/`), the
  store in `<feature>/store/` (skill `frontend-store`).
- API: a domain = one module folder in its app (controller, service, types,
  records, jobs - `apps/todos/src/todos/`). Apps never import each other:
  what two need goes DOWN into a layer of `packages/server` (who changed
  what -> `audit`, telling people -> `notifier`, "this changed, by id" ->
  `changes`, a type two apps serve -> defined once, as
  `notifier/notification.types.ts`) - and only what more than one app
  uses goes there; an app may READ another collection through `Stores`
  (skill `data-access`).
- Both sides need it and it is pure -> `packages/shared` (form rules,
  messages, `isDue`, `byUrgency`).

## Imports

- **Inside** a module or feature: relative (`./todos-actions`) - never the
  module's own alias (its entry imports you back: a cycle, and DI injects
  `undefined`).
- **From outside**: only the entry point (`@starter/server`, `@core/app`,
  `@shared/styles`) - never a file behind it, never a relative path that
  climbs into it. The API apps have no path aliases: their own code is
  relative, the layers come from `@starter/server`.
- **Direction**: a file never imports a higher layer; features never import
  each other (move what both need down).
- An entry point never re-exports a **lazy** module:
  `@core/auth/platform-auth` (Firebase) is its own entry, loaded with
  `import()` by `@core/session`; re-exporting it from `core/auth/index.ts`
  puts the Firebase SDK in the main bundle.
- Workspace packages are imported by package name (`@starter/shared`,
  `@starter/server`, `@starter/<app>` in `apps/api`), never through a
  tsconfig path. A new one is found after `npm install` (links the
  workspace) and `npx nx sync` (tsconfig references).
- Frontend aliases always have a module after them (`@core/session`):
  Parcel rejects a bare `@core`.

## A new frontend module / alias (three lists, kept equal)

1. `apps/frontend/tsconfig.json` `paths` (the bundler and the editor).
2. `apps/frontend/aliases.cjs` (ESLint import sorting + boundaries, Jest
   `moduleNameMapper`).
3. `apps/frontend/eslint.config.mjs`: `modules`, the right `layers` entry,
   and for a route folder the `features` list.

Frontend `core/<x>`, `shared/<x>` and `shared/components/<x>` folders are
found automatically (`each: true`, `nested`): they only need an `index.ts`.

## A new API layer / domain

- A layer: a folder in `packages/server/src/<layer>/` with an `index.ts`,
  its export in `packages/server/src/index.ts`, its row in `layers` of
  `packages/server/eslint.config.mjs` (in order: it may import only the
  rows above it). Not a new package.
- A domain: a new app (skill `add-feature`, "A new domain"; skill
  `new-app`, "Another API app").

## Verify

```bash
npx nx run-many -t lint typecheck -p <app>
npx nx build frontend      # the main bundle must not grow by a lazy module
```

ESLint runs from each project folder (no root config): an editor marking
every file needs `eslint.workingDirectories` (`.vscode/settings.json`).
