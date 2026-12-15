---
name: add-feature
description: Add a feature end to end in this repo - a resolver in the app that owns the data (types, service scoped by owner, records in the document store, audit entry), permission entry, both languages, generated types, MCP tool, frontend documents + store + page, specs and e2e. USE BEFORE adding a query, mutation, collection, page or route, a new domain (= a new app / subgraph), or when a new resolver answers "Sign in required" / "Not allowed".
---

# Add a feature

Reference: the example domain `todos` - `apps/todos/src/todos/`,
`packages/shared/src/todos/`, `apps/frontend/src/app/todos/` +
`core/providers/todos/`. Copy its shape, then replace it (skill `new-app`).
Work in this order - each step is checked by the next.

## 1. API (`apps/<app>/src/<domain>/`)

Pick the app that OWNS the data - one app = one lambda: `apps/account`
(account + `forms`), `apps/admin`, `apps/todos`, `apps/notifications`. A
new area is a new app (below). What more than one app needs goes to a layer
of `packages/server` (`@starter/server`).

1. `<domain>.types.ts` - hand-built `GraphQLObjectType` / input types, a
   `description` on every type, field and argument (the MCP server shows
   them to assistants), `GraphQLNonNull` where the API always answers
   (skill `graphql-conventions`).
2. `<domain>.records.ts` - `type XRecord = Omit<IX, '__typename' | ...> &
   { userId: string }` (the generated type + what never leaves the API;
   `todos.records.ts`). A new collection: `COLLECTIONS` in
   `packages/server/src/database/database.tokens.ts` + `INDEXES` in
   `mongo-stores.ts` (skill
   `data-access`).
3. `<domain>.service.ts` - ALL the logic, Observables only (no
   `async`/`await`). Every store call carries the owner
   (`{ id, userId: user.id }`), so another person's record answers
   `notFound(user.lang, 'thing.x')` (`TodosService.own`). Refuse with
   `refusal(user.lang, 'error.x')` from `@starter/server` (`base/errors.ts`). Input is checked
   with the shared form (`validateForm(TODO_FORM, values, user.lang)` -
   skill `dynamic-forms`). Pure rules both sides need go to
   `packages/shared/src/<domain>/` with a spec.
4. Audit every change: `this.audit.after(user, { action: 'X_CREATED',
   subject })` in the pipe, the code in `ACTIVITY_ACTIONS`
   (`packages/shared/src/activity`), and the mutation in
   `packages/server/src/auth/permissions/audit.ts` (`audit.spec.ts` fails
   without it).
5. The controller - thin: `@Type` above `@Query` / `@Mutation`, `user`
   from `context`, never an owner from an argument. The FIRST sentence of
   the description says when to use it. Do not name an injected service
   like a resolver method (`private todos` + `todos()`).
6. Providers in the domain's module (it is already in the app's
   `app.module.ts` and in `apps/api/src/app.module.ts`).
7. **Permissions** - the field in `packages/server/src/auth/permissions/user.ts`
   (or `admin.ts`): missing = denied for everyone (skill `auth-permissions`).
8. Tell someone? `this.notifier.send({...})` - skill `notifications`.
   The app needs `NotifierModule.forRoot` in its `AppModule`. Live on the
   person's other devices? The app publishes to a channel; the `@Subscribe`
   lives in `apps/subscriptions` and the event type in `packages/server`
   (skill `subscriptions`, `todos.subscription.ts`).

## 2. Contract

1. `npx nx start api` (every app's module, :9000), then `npm run introspect`
   (root): regenerates
   `packages/shared/src/introspection` and `apps/frontend/src/app/@introspection`.
2. `npm run build:shared`. Use the generated `I*` types; never a hand copy.
3. A tool for assistants: an operation in `apps/mcp/lambforge.yaml`
   (skill `mcp-server`).

## 3. Frontend

1. Documents: `core/providers/<domain>/{queries,mutations,subscriptions,fragments}/*.graphql`
   (one small named document per field), `npm run introspect` again,
   restart Parcel.
2. Store in `src/app/<feature>/store/` (skill `frontend-store`): load with
   `this.app.user$` + `this.api.watch*(...)` (`todos-effects.ts`): the page
   follows the cache. **A new kind that changes live** = three lines: the
   service tells it (`LiveChanges.tell(people, { kind, action, ids })`,
   everyone who sees it), its list fields go in `LIVE_FIELDS`
   (`core/providers/api/live-cache.ts`), and the e2e mock's mutation calls
   `state.changed(kind, action, ids)` (skill `subscriptions`).
3. Page (skill `frontend-screen`), texts in `core/i18n/dict/<feature>.ts`
   in BOTH languages (skill `i18n`), look from `shared/styles` (skill `theming`).
4. A route: `PATHS` / `PAGES` in `core/navigation/pages.ts`, the route in
   `app.module.ts` (a page that needs a person gets `canActivate:
   SignedInGuard`, an admin page `AdminGuard` - the guard waits for the
   token, never the effect), the folder
   in `features` of `apps/frontend/eslint.config.mjs`.

## 4. Tests (skills `testing`, `e2e-tests`)

- The shared rule's spec; a service spec over `new MemoryStores()`.
- `apps/api/e2e/<domain>.e2e-spec.ts` on the `local` entry (or the app's
  own bundle, `startApi('<app>')`) with
  `people(api, issuer)(uid('ada'))`: works for its owner, another person's
  record answers "not found", a guest is refused (`todos.e2e-spec.ts`).
  The operations as constants in `e2e/support/scenario.ts`.
- `apps/frontend/e2e/<feature>.spec.ts`, its resolvers in
  `e2e/support/mocks/<domain>.ts` (spread into `graphql-mock.ts`), a
  factory in `mocks/factories.ts`, the list in `mocks/state.ts`.

## 5. Finish

`npm run verify`, `npm run e2e:frontend`, a changelog fragment and the
feature doc (skill `changelog`).

## A new domain = a new app

1. A new app `apps/<app>` in the shape of `apps/todos` (or `account`) - its
   domain module, `mode.ts`, `config.ts`, `app.module.ts`, `main.ts`,
   `index.ts`, `lambforge.yaml` (private, its route), `package.json`
   `@starter/<app>`; then the wiring: `apps/api` (`app.module.ts`,
   `package.json`, `build:e2e`), the e2e `Entry` / `BUNDLES` and the
   composition `SUBGRAPHS`, `TARGETS` of `scripts/deploy-lambdas.mjs`,
   `subgraphs` of `apps/gateway/lambforge.yaml`, the CI pick lines (+ the
   `mcp` line), `npm install`, `npx nx sync`. The full checklist: skill
   `new-app`, "Another API app"; the gateway side: skill
   `federation-gateway`.
2. Inside the app imports are relative; from outside only `@starter/server`
   and `@starter/shared` (skill `code-structure`).
3. Apps never import each other. What two need is a layer of
   `packages/server` (`audit`, `changes`, `notifier`, or a new one - skill
   `multi-tenancy`); a type two subgraphs serve is defined ONCE there.
   Reading another app's collection goes through `Stores` (`todos.jobs.ts`
   reads `users`).

## Pitfalls

- `'x' is a lazy provider ... must be lazy too`: a provider with
  `deps: [Database]` / `[Stores]` needs `lazy: true`.
- `Sign in required` for a signed-in user: not in `permissions/user.ts`.
- The permission map does not compile: stale introspection - step 2.
- A type used as a decorated method's parameter must be `import type`.
- A frontend query is "missing" after adding a `.graphql` file:
  introspect, `npx nx clean frontend`, restart Parcel.
