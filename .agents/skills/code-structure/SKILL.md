---
name: code-structure
description: Where code goes and how it imports in every app - modules with one entry point (index.ts), features by route with one folder per component, relative imports inside a module, the entry-point alias from outside, layers that point down, features that never import each other, lazy modules that are never re-exported, the ESLint boundaries rule, the alias lists (tsconfig paths, aliases.cjs). USE BEFORE creating a file, folder, component, service, route or module, moving code, adding an import alias, or when ESLint reports boundaries/entry-points.
---

# Code structure

Guide: `docs/handbook/04-code-structure.md`. Rule: `tools/eslint/boundaries.mjs`
(each app's `eslint.config.mjs` passes its module / layer map).

## Where

| App | Modules (entry point = `index.ts`) | Layers, lowest first |
|---|---|---|
| `apps/api` | `app/database` (`@database`), `app/auth` (`@auth`), one per feature (`@notes`) | config -> database -> auth -> features |
| `apps/frontend` | `app/core/<module>` (`@core/<module>`), `app/shared/<module>`, `app/shared/components/<name>` | config -> core -> shared -> features (`home`, `notes`...) |
| `packages/shared` | one folder per domain, exported from `src/index.ts` | - |

- Frontend: a service used by 2+ features -> `core/<module>`; a reusable
  component -> `shared/components/<name>`; everything else in its route's
  folder, one folder per component.
- API: a feature = one module folder (controller, service, types, tokens,
  repositories).
- Both sides need it and it is pure -> `packages/shared`.

## Imports

- **Inside** a module or feature: relative (`./notes.service`).
- **From outside**: only the entry point (`@auth`, `@core/session`,
  `@shared/styles`) - never a file behind it, never a relative path that
  climbs into it.
- **Direction**: a file never imports a higher layer; features never import
  each other (move what both need down).
- An entry point never re-exports a **lazy** module
  (`@core/auth/platform-auth` is its own entry, loaded with `import()`): a
  barrel that re-exports it puts the Firebase SDK in the main bundle.
- Workspace packages are imported by package name (`@starter/shared`), never
  through a tsconfig path.
- Frontend aliases always have a module after them (`@core/session`): Parcel
  rejects a bare `@core`.

## A new module / alias (three lists, kept equal)

1. `tsconfig.json` `paths` (the bundler and the editor).
2. `aliases.cjs` (ESLint import sorting + boundaries, Jest `moduleNameMapper`).
3. `eslint.config.mjs`: `modules`, the right `layers` entry, and `features`
   for a feature / route folder.

Frontend `core/<x>` and `shared/<x>` folders are found automatically
(`each: true`): they only need an `index.ts`.

## Verify

```bash
npx nx run-many -t lint typecheck -p <app>
npx nx build frontend      # the main bundle must not grow by a lazy module
```
