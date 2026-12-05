---
name: testing
description: The test setup - Jest unit specs next to the code (*.spec.ts), the API e2e suite that runs the BUILT bundles (each app's own + the local all-in-one) as real servers (apps/api/e2e/*.e2e-spec.ts) with signed test tokens, the composition check of the subgraphs, the daily-job cases over a real NATS, the shared Jest preset, what to test where. USE WHEN adding logic to an API app, the gateway, the scheduler, packages/shared or a frontend reducer, when a spec fails, or when asked to add or run tests. Browser tests are the e2e-tests skill.
---

# Testing

Guide: `docs/handbook/05-testing.md`.

| Kind | Files | Run | Tests |
|---|---|---|---|
| Unit spec | `src/**/*.spec.ts`, next to the code | `npm test` / `npx nx test <project>` | services, rules, reducers, permission maps, the gateway and scheduler functions |
| API e2e | `apps/api/e2e/*.e2e-spec.ts` | `npm run e2e:api` | the built bundles over HTTP + WebSocket: auth, todos (+ the daily job), admin, subscriptions, the notification pipeline, the composition of the subgraphs |
| Browser e2e | `apps/frontend/e2e/*.spec.ts` (Playwright) | `npm run e2e:frontend` | skill `e2e-tests` |

Everything: `npm run verify` (lint, typecheck, specs, API e2e, changelog
check). One file: `npx nx test <project> -- <name>` (a layer's spec:
`npx nx test @starter/server -- notifier.service`), one case:
`-t "follows the person"`.

## Unit specs

- Jest + ts-jest through `tools/jest/preset.cjs`; a project's
  `jest.config.cjs` passes `rootDir` (and the frontend its `aliases.cjs`).
  Workspace packages resolve to their SOURCE (no build needed).
- **No mocking library for our own code.** The real class over a fake of
  its boundary: `NotificationDispatcher` over `new MemoryStores()` with a
  recording `FakeMailer` / `FakePusher`
  (`packages/server/src/notifier/notifier.service.spec.ts`).
  A fake implements the same interface as the real thing.
- Observables are awaited only at the edge: `firstValueFrom`.
- A reducer / shared rule is a pure function: call it
  (`core/app/app-reducer.spec.ts`, `packages/shared/src/todos/todos.spec.ts`).
- The pinned lists: `permissions.spec.ts` (what GUEST / SYSTEM reach) and
  `audit.spec.ts` (every mutation in `MUTATION_AUDIT`) fail on purpose
  when a new resolver skipped the decision.
- Type errors are `nx typecheck`'s job (`diagnostics: false` keeps specs fast).

## API e2e (the artifact that ships)

```ts
const issuer = await startTokenIssuer();          // signs ID tokens, serves its JWKS
const api = await startApi('local', { ...issuer.env, FIXED_TODAY: '2026-12-01' });
const ada = people(api, issuer)(uid('ada'));      // a fresh person per call
const { createTodo } = await ada<{ createTodo: Todo }>(CREATE_TODO, { input: { title: 'Ship' } });
expect(await people(api, issuer)(uid('bob')).refused(SET_DONE, { id: createTodo.id, done: true }))
  .toBe('The todo was not found - it may have been removed.');
await api.stop();
```

- Entries (`support/api-server.ts`, `startApi(entry, env)`): each app's
  OWN bundle `apps/<app>/dist/main.js` - `account`, `admin`, `todos`,
  `notifications` (private subgraphs: trust the `user` header,
  `asUser('ada')`), `subscriptions` (WebSocket only) - and `local`
  (`apps/api/dist/local.js`: every app's module, verifies tokens - flows
  across apps run here, one process = one memory). A new app: `Entry` +
  `BUNDLES`, and a build in `build:e2e` of `apps/api/package.json`.
- `composition.e2e-spec.ts`: on each app's own SDL (`_service { sdl }`), a
  type served by several subgraphs is identical and a `Query` / `Mutation`
  field belongs to one subgraph (an approximation of the Apollo federation
  1 gateway; a new subgraph goes in `SUBGRAPHS`).
- Real tokens: `support/token-issuer.ts` signs with its own key and serves
  the public half (`issuer.env` = `FIREBASE_JWKS_URL`...), so the API's
  normal verification runs.
- Operations as constants in `support/scenario.ts`; `person.refused(...)`
  returns the error message, `person.raw(...)` the envelope.
- Sockets: `support/subscription-client.ts` - `connectSocket(api.wsUrl,
  authorization)`, `settle()` before asserting "nothing arrived".
- The deployed shape (several app processes, NATS, MongoDB) runs only when
  asked: `E2E_NATS_URI=nats://localhost:4222 E2E_MONGO_URI=mongodb://localhost:27017 npm run e2e:api`
  (`notification-pipeline.e2e-spec.ts`: account -> admin -> notifications
  -> subscriptions; skipped otherwise).
- The daily jobs have no GraphQL door: `support/jobs.ts` - `withNats` (a
  case skipped without `E2E_NATS_URI`), `jobsEnv()` (NATS + a
  `JOBS_SUBJECT` of the API's own: suites share one NATS), `runScheduler(env)`
  (the scheduler lambda's OWN `runJobs`). `npm run infra` starts NATS; CI's
  tests workflow has a NATS service.
- Spawned with `PERSISTENCE=memory`, `PUBSUB=memory` on a free port; the
  server's output is printed when it fails to start. Hermetic: no internet.
- GraphQL errors arrive with HTTP 200: assert `errors?.[0].message`.
- Every resolver: works for its owner, "not found" for another person,
  refused for a guest (and for a non-admin when it is ADMIN only).
- `FIXED_TODAY` freezes the API's clock; then every timestamp is equal -
  never assert an order by time.
- A server started inside a test is stopped in `finally`, or a failing
  assertion leaves Jest hanging.
- `npx nx e2e api` builds every entry first (`build:e2e`: each app's
  `dist/main.js` + `apps/api/dist/local.js`); never run Jest on a stale
  `dist/`.

## Rules

- New logic ships with a spec in the same change; a bug fix starts with the
  spec that fails.
- Hermetic and deterministic: no real tokens, no real clock, fresh state per
  case.
- CI (`.github/workflows/tests.yml`) runs all of it on every push.
