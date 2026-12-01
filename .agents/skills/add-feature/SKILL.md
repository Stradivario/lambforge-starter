---
name: add-feature
description: Add a feature end to end in this repo - API module (types, controller, service, repository), permission entries, generated types, frontend documents + store + page, specs and e2e. USE BEFORE adding a query, mutation, collection, page or route, when starting a new domain (companies, invoices...), or when a new resolver answers "Sign in required" / "Not allowed".
---

# Add a feature (copy `notes`)

`notes` is the reference: `apps/api/src/app/notes`, `packages/shared/src/notes`,
`apps/frontend/src/app/notes` + `core/providers/notes`. Work in this order -
each step is checked by the next.

## 1. API (`apps/api/src/app/<feature>/`)

1. `<feature>.types.ts` - hand-built `GraphQLObjectType` / `GraphQLInputObjectType`,
   a `description` on every type and field, `GraphQLNonNull` on fields the
   API always returns (skill `graphql-conventions`).
2. `<feature>.tokens.ts` - the repository interface + its `InjectionToken`
   (tokens never live in the module file). Every repository method takes the
   owner / tenant id.
3. `mongo-<feature>.repository.ts` + `memory-<feature>.repository.ts` - same
   contract; Observables (`defer` around the driver's promises).
4. `<feature>.service.ts` - ALL the logic, returns Observables, throws `Boom`
   with a message the user can act on. Shared rules come from
   `@starter/shared`.
5. `<feature>.controller.ts` - thin: `@Type` above `@Query` / `@Mutation`,
   the owner from `context.user.id`, never from an argument.
6. `<feature>.module.ts` + `index.ts` (exports the module only); import the
   module in `app.module.ts`.
7. Register the module in three lists: `tsconfig.json` `paths` (`@<feature>`),
   `aliases.cjs`, and `eslint.config.mjs` (`modules`, the features layer,
   `features`).
8. **Permissions** - add every new field to the role maps in
   `src/app/auth/permissions/` (`user.ts` for signed-in users). Missing =
   denied for everyone. The map is typed by the generated types, so it
   compiles only after step 2.1 below.

A live update (other tabs, other users of the same tenant): publish an event
from the service and add a subscription - skill `subscriptions`.

## 2. Contract

1. `npx nx start api`, then `npm run introspect` (root) - regenerates
   `packages/shared/src/introspection` and the frontend's `@introspection`.
2. `npm run build:shared`.
3. Use the generated `I*` types everywhere (resolver args, service results,
   store state). Never hand-write a copy.

## 3. Shared rules (`packages/shared/src/<feature>/`)

Validation both sides run: pure functions + `*.spec.ts`, exported from
`src/index.ts`. Then `npm run build:shared`.

## 4. Frontend

1. Documents: `apps/frontend/src/app/core/providers/<feature>/{queries,mutations,fragments}/*.graphql`
   (one small document per field; named operations: `query Notes`), then
   `npm run introspect` again (it collects them) and restart Parcel.
2. Store in `apps/frontend/src/app/<feature>/store/` (skill `frontend-store`).
3. Page + lazy module (skill `frontend-screen`); route in `app.module.ts`;
   the folder in `features` of `apps/frontend/eslint.config.mjs`; a nav link
   in `shared/components/app-shell`.

## 5. Tests (skill `testing`, `e2e-tests`)

- `<feature>.service.spec.ts` over the memory repository.
- `apps/api/e2e/<feature>.e2e-spec.ts` - the built bundle, incl. "another
  user cannot reach it".
- Permission spec: `permissions.spec.ts` pins what a GUEST reaches.
- `apps/frontend/src/app/<feature>/store/*-reducer.spec.ts`.
- `apps/frontend/e2e/<feature>.spec.ts` + its operations in
  `e2e/support/graphql-mock.ts`.

## 6. Finish

`npm run verify`, `npm run e2e:frontend`, a changelog fragment and
`docs/features/<feature>.md` (skill `changelog`).

## Pitfalls

- `'x' is a lazy provider ... must be lazy too` at startup: a provider with
  `deps: [Database]` needs `lazy: true`.
- A new resolver answers `Sign in required` for a signed-in user: it is not in
  `permissions/user.ts`.
- The permission map does not compile (`'x' does not exist in type`): the
  introspection is stale - step 2.
- A frontend query is "missing" after adding a `.graphql` file: run
  `npm run introspect` and restart Parcel (`npx nx clean frontend` first).
