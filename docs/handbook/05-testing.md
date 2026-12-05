# 5. Testing

| Question | Test | Where |
|---|---|---|
| Is this rule / service / reducer right? | Jest unit spec | next to the code, `*.spec.ts` |
| Does the API, as shipped, answer and refuse correctly? | Jest e2e against the built bundles | `apps/api/e2e/*.e2e-spec.ts` |
| Does the page do the right thing for the user? | Playwright, GraphQL and the socket mocked | `apps/frontend/e2e/*.spec.ts` |
| Does a flow work against the real API? | Playwright, live | `apps/frontend/e2e-live/*.spec.ts` |

```bash
npm test                 # all unit specs
npm run e2e:api          # builds each app's bundle + apps/api's local one, then runs them
npm run e2e:frontend     # starts Parcel if needed (or reuses :1234)
npm run e2e:live         # the live suite
npm run verify           # lint + typecheck + test + e2e:api + changelog check
npx nx test @starter/server -- notifier -t "delivered once"
npx nx e2e frontend -- todos.spec.ts --project=phone
```

## Unit specs

Shared settings: `tools/jest/preset.cjs` (ts-jest, the app's aliases, the
workspace packages mapped to source). The style - real classes over
in-memory twins of their boundaries (`MemoryStores`, a recording mailer /
pusher), no mocking library for our own code, `firstValueFrom` only at the
edge, assert outcomes, not calls:

```ts
const stores = new MemoryStores();
// ... build the Notifier / NotificationDispatcher with it
await firstValueFrom(notifier.send({ to: [{ userId: 'ada', email: null, name: null }], facts: { type: 'TEST' }, link: '/' }));
expect(await firstValueFrom(stores.collection('notifications').find({ userId: 'ada' }))).toHaveLength(1);
```

Where they are: `packages/server/src` `auth/` (auth-context, permissions,
audit), `database/` (memory-stores), `notifier/`; shared `dates`, `forms`, `i18n`, `todos`;
frontend `core/app` (reducer), `core/i18n`, `core/theme`,
`shared/styles`, `notifications/` (view); gateway; scheduler.

## API e2e

The harness (`e2e/support/api-server.ts`) runs the artifact: each app's own
bundle (`startApi('account' | 'admin' | 'todos' | 'notifications' |
'subscriptions')`, what its lambda runs) and `startApi('local')`, the
one-process `apps/api`. `token-issuer.ts` signs
real ID tokens, `subscription-client.ts` opens real WebSockets,
`scenario.ts` makes people and holds the todo documents. Because it is the
real server, these specs catch what unit specs cannot: a resolver missing
from the permission maps, a type that does not build, a provider that fails
at bootstrap, a header trusted where it must not be.
`composition.e2e-spec.ts` checks, on each subgraph's own SDL, that the
gateway can compose them (a type served twice is identical, a root field
belongs to one subgraph). `notification-pipeline.e2e-spec.ts` (account ->
admin -> notifications -> subscriptions) needs `E2E_NATS_URI` and
`E2E_MONGO_URI`; the daily-job case of `todos.e2e-spec.ts` needs
`E2E_NATS_URI` (`support/jobs.ts`: it runs the scheduler's own code over
NATS) - skipped otherwise. `npm run infra` starts NATS; CI has a NATS
service.

## Browser e2e

`e2e/support/graphql-mock.ts` is the API for the browser: state in, recorded
calls out. A spec states the world (`makeMockState({ me: me(), todos: [...] })`),
drives the page through `data-testid`, plays the server's events
(`state.push(operationName, data)`, `state.refuseSockets`), and asserts both
what the user sees and the exact payload sent (`callsOf(state, 'CreateTodo')`), and `state.fail[name] = message` makes the API refuse.
Two projects: desktop and phone. Details: `docs/features/e2e.md`, skill
`e2e-tests`.

Pitfalls: `debounceTime` never fires under `page.clock.setFixedTime` (use
`auditTime`); with a fixed clock (or the API's `FIXED_TODAY`) every
timestamp is equal - never assert an order by time; Playwright reuses
whatever runs on :1234 (`E2E_PORT` for another).

## What must have a test

- Every service method and shared rule: a unit spec.
- Every resolver that needs a role: allowed for its role, refused for a
  guest, and (owner-scoped) invisible to another person - API e2e.
- Every mutation: an entry in the audit map (`audit.spec.ts` enforces it).
- Every reducer case with a decision in it.
- Every user flow on a page: a browser spec, incl. its failure message.

## CI

`.github/workflows/tests.yml` runs lint, types, specs, the API e2e, the
changelog check and the browser e2e on every push and uploads Playwright
traces of failures.
