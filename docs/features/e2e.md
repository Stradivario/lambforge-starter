# End-to-end tests

**Status:** built 2026-12-02 · **Feature:** `e2e` · skills `testing`,
`e2e-tests`.

Three suites, each hermetic (no internet, no real sign-in):

| Suite | Runner | Subject | Command |
|---|---|---|---|
| API | Jest, `apps/api/e2e/*.e2e-spec.ts` | the BUILT bundles as real servers | `npm run e2e:api` (part of `npm run verify`) |
| Browser | Playwright, `apps/frontend/e2e/*.spec.ts` | the real app in Chromium, GraphQL and the socket mocked | `npm run e2e:frontend` |
| Live | Playwright, `apps/frontend/e2e-live/*.spec.ts` | the real app against the real (built, local) API | `npm run e2e:live` |

## API suite

`npm run e2e:api` builds every bundle first (`npm run build:e2e` in
`apps/api`): each app's own `apps/<app>/dist/main.js` - what its lambda runs:
`account`, `admin`, `todos`, `notifications` (trust the gateway's `user`
header), `subscriptions` (WebSocket only) - and `apps/api/dist/local.js`
(every app's module, HTTP + WebSocket, verifies Bearer tokens).
`e2e/support/api-server.ts` `startApi(entry, env)` (entries `account` |
`admin` | `todos` | `notifications` | `subscriptions` | `local`) spawns one on a
free port with `PERSISTENCE=memory` and `PUBSUB=memory`, waits for
`{ _service { sdl } }` and talks GraphQL over HTTP. `asUser('ada')` builds the
header the gateway would forward; `support/token-issuer.ts` signs real ID
tokens (its own key, served as a JWKS the API is pointed at with
`FIREBASE_JWKS_URL`); `support/subscription-client.ts` speaks GraphQL over a
WebSocket; `support/scenario.ts` has people and the todo documents;
`support/jobs.ts` runs the daily jobs like the scheduler - over a real NATS
(`withNats`: skipped without `E2E_NATS_URI`; `jobsEnv()` gives the API its
own `JOBS_SUBJECT`; `runScheduler(env)` = the scheduler's own `runJobs`).

| Spec | Covers |
|---|---|
| `auth.e2e-spec.ts` | probes for guests, a guest refused in their language, USER / ADMIN from the forwarded identity; one app per lambda: each subgraph serves only its own domain (no subscription outside `subscriptions`, no daily-job mutation), SYSTEM reaches no person's data; a forged `user` header ignored by the local entry, the CORS preflight headers, the service key |
| `todos.e2e-spec.ts` | CRUD through the shared form, another person's todo = not found, the daily reminder once a day through the scheduler's own code over NATS (`FIXED_TODAY`; skipped without `E2E_NATS_URI`) |
| `admin.e2e-spec.ts` | the admin sees everything, announces through the form; a USER is refused |
| `subscriptions.e2e-spec.ts` | `changed { kind, action, ids }` (Todo CREATED / UPDATED, Activity CREATED) reaches the person's sockets only, a notification reaches the right bell, the WebSocket-only entry: no HTTP route, no trusted `user` param, no queries / mutations |
| `notification-pipeline.e2e-spec.ts` | the deployed shape: an announcement made on `admin` reaches the inbox through `notifications` (the listener) and the socket on `subscriptions`, each its own process (`account` too) over a real NATS and MongoDB. Skipped unless `E2E_NATS_URI` and `E2E_MONGO_URI` are set |
| `composition.e2e-spec.ts` | will the gateway compose the subgraphs: on each app's own SDL, a type served by several subgraphs is identical, a `Query` / `Mutation` field belongs to one subgraph (an approximation of Apollo federation 1) |

## Browser suite

Playwright starts Parcel on :1240 with its own output and cache
(`.e2e-dist`, `.parcel-cache-e2e` - never the developer's `npm start` on
:1234) or REUSES whatever runs there - a stale server means stale code (`E2E_PORT` picks another port,
`E2E_BASE_URL` skips the server). `e2e/support/graphql-mock.ts`
(`installGraphQLMock`) answers `**/graphql` from an in-memory state per test
and records every call, so specs assert the exact payload; resolvers per
domain live in `support/mocks/{account,todos,notifications}.ts`, the world in
`mocks/state.ts` (`makeMockState`, `callsOf`), builders in
`mocks/factories.ts` (`me`, `todo`, `notification`, `adminUser`...). It also
plays the WebSocket: `state.push(operationName, data)` delivers a
subscription event, `state.changed(kind, action, ids)` a live change (what
`LiveChanges.tell` does; the mock's mutations call it, as the real
services do), `state.refuseSockets = n` refuses the next connects,
`state.socketInits` records each `connection_init` payload. Projects:
`desktop` (1280x800) and `phone` (Pixel 7).

Specs: `shell.spec.ts` (sign-in card in both languages, the guards: a
guest on a guarded page -> `/sign-in?next=...` and back after, `next` only
in-app, a USER off `/admin`; navigation by role, theme, bell live,
not-found), `todos.spec.ts` (another device: `state.changed`),
`notifications.spec.ts` (incl. a refused socket that connects again and
catches up), `profile.spec.ts` (the activity stays live), `admin.spec.ts`.

## Live suite

`npm run e2e:live` (`playwright.live.config.ts`) builds the API bundles,
then `e2e-live/support/global-setup.ts` starts a stand-in token service (its
own JWKS, `GET /token?uid=..&verified=0|1`) and `apps/api/dist/local.js`
(every app's module, in-memory data and pub/sub, a service key, admin
`root@example.com`). `support/people.ts`: `signIn(browser, uid, { name,
email, verified })` opens a browser context for one person, the app's API
address and socket routed to the live API with that person's token.
Specs: `admin.spec.ts`,
`push.spec.ts` (the API's web push to a stand-in push service that decrypts
it, delivered to the real service worker).

## Pitfalls

- `debounceTime` never fires under `page.clock.setFixedTime` (it compares
  `Date.now`): use `auditTime` in code a browser spec drives.
- With `FIXED_TODAY` (API) or a fixed clock every timestamp is equal: never
  assert an order by time there.
- Playwright reuses whatever runs on :1240: stop it, or set `E2E_PORT`.

## Files

`apps/api/jest.e2e.config.cjs`, `apps/api/e2e/`,
`apps/frontend/playwright.config.ts`, `apps/frontend/e2e/`,
`apps/frontend/playwright.live.config.ts`, `apps/frontend/e2e-live/`,
`tools/jest/preset.cjs`, `.github/workflows/tests.yml`.

## How to debug

- API: a server that fails to start prints its own output in the error.
- A daily-job / pipeline case skipped: no `E2E_NATS_URI` (+ `E2E_MONGO_URI`)
  - `npm run infra`, then pass them; CI's tests workflow has a NATS service.
- Browser: `npx playwright show-trace apps/frontend/test-results/<test>/trace.zip`
  (CI uploads them as `playwright-traces`).
- `Executable doesn't exist`: `npx playwright install chromium`
  (`@playwright/test` is pinned; its browser build is tied to the version).
