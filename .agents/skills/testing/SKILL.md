---
name: testing
description: The test setup - Jest unit specs next to the code (*.spec.ts), the API e2e suite that runs the BUILT bundle as a real server (apps/api/e2e/*.e2e-spec.ts), the shared Jest preset, what to test where. USE WHEN adding logic to the API, the gateway, packages/shared or a frontend reducer, when a spec fails, or when asked to add or run tests. Browser tests are the e2e-tests skill.
---

# Testing

Guide: `docs/handbook/05-testing.md`.

| Kind | Files | Run | Tests |
|---|---|---|---|
| Unit spec | `src/**/*.spec.ts`, next to the code | `npm test` / `npx nx test <app>` | services, rules, reducers, permission maps, the gateway function |
| API e2e | `apps/api/e2e/*.e2e-spec.ts` | `npm run e2e:api` | the built bundle over HTTP: schema, auth, ownership |
| Browser e2e | `apps/frontend/e2e/*.spec.ts` (Playwright) | `npm run e2e:frontend` | skill `e2e-tests` |

Everything: `npm run verify` (lint, types, specs, API e2e, changelog check).
One file: `npx nx test api -- notes.service`, one case: `-t "creates a note"`.

## Unit specs

- Jest + ts-jest through `tools/jest/preset.cjs`; a project's
  `jest.config.cjs` passes `rootDir` and `aliases.cjs`.
- Workspace packages resolve to their SOURCE in specs (no build needed).
- **No mocking library for our own code.** Construct the real class over a
  fake of its boundary: `new NotesService(new MemoryNotesRepository())`. A
  fake implements the same interface as the real thing.
- Observables are awaited only at the edge of the test: `firstValueFrom`.
- A reducer / rule is a pure function: call it.
- Assert the user-visible outcome (the message, the status code), not calls.
- Type errors are `nx typecheck`'s job (`diagnostics: false` keeps specs fast).

## API e2e (the artifact that ships)

`e2e/support/api-server.ts`:

```ts
const api = await startApi('api');            // dist/api.js: trusts the `user` header
const api = await startApi('subscriptions');  // dist/subscriptions.js: WebSocket only
const api = await startApi('local', issuer.env); // dist/local.js: HTTP + WS, verifies tokens
const { data, errors } = await api.graphql(QUERY, variables, asUser('ada'));
await api.stop();
```

- Real tokens: `support/token-issuer.ts` signs ID tokens with its own key and
  serves the public half (`FIREBASE_JWKS_URL`), so the API's normal
  verification runs: `await issuer.bearer('ada')`.
- Subscriptions: `support/subscription-client.ts` -
  `connectSocket(api.wsUrl, authorization)`, `socket.subscribe(query).next()`.
- The deployed shape (two processes over NATS) runs only when asked:
  `E2E_NATS_URI=nats://localhost:4222 npm run e2e:api`.
- It spawns the bundle on a free port with `PERSISTENCE=memory` and
  `PUBSUB=memory`, waits for
  `{ _service { sdl } }`, and prints the server's output when it fails to start.
- Hermetic: no internet, no MongoDB. Behaviour a suite needs to switch must
  be an environment variable (pass it as the second argument).
- GraphQL errors arrive with HTTP 200: assert `errors?.[0].message`.
- Every auth-sensitive resolver gets: works for its owner, refused for a
  guest, invisible to another user.
- `npx nx e2e api` builds the three entries first. After changing source, do not
  run Jest on a stale `dist/`.

## Rules

- New logic ships with a spec in the same change; a bug fix starts with the
  spec that fails.
- Tests stay hermetic and deterministic: no real tokens, no clock-dependent
  assertions, no shared state between cases (`beforeEach` builds fresh).
- CI (`.github/workflows/tests.yml`) runs all of it on every push.
