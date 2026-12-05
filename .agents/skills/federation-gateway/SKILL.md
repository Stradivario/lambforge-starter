---
name: federation-gateway
description: The Lambforge federation gateway in apps/gateway - the auth function that verifies Firebase tokens at the edge and forwards headers, the subgraph list (account, admin, todos, notifications - one app each), adding a subgraph (a new app), the composition check, WebSocket subscriptions on the separate public lambda apps/subscriptions. USE BEFORE changing apps/gateway, what is forwarded to subgraphs, adding a subgraph / a new API app, a type served by two subgraphs, or when the gateway answers "This data graph is missing a valid configuration" or "Cannot query field".
---

# Federation gateway

Doc: `docs/features/federation-gateway.md`. Platform side: the `lambforge`
skill (`graphql.md`).

## What it is

`apps/gateway` is a lambda with `federation: true` on the
`nodejs-graphql-federation` runtime. It holds no business code: the runtime
composes the schemas of the lambdas in `subgraphs:` (today
`['account', 'admin', 'todos', 'notifications']`, one app each) and
calls the default export of `src/index.ts` on EVERY request. Every key that
function returns is forwarded to every subgraph as a request header.

## The auth function

`src/index.ts` -> `{ user?, authorization?, 'x-lang'?, 'x-lambforge-via'? }`:
the verified identity (or `{ system: true }` for one of our lambdas'
`x-service-key` = `SERVICE_KEY` of the secret - today nobody uses it: the
scheduler asks over NATS; skill `auth-permissions`, SYSTEM), the caller's language
(`x-lang`, else `accept-language`), and the MCP runtime's mark (skill
`mcp-server`). Keep `userFromGatewayHeader` in
`packages/server/src/auth/auth-context.ts` in sync.

```bash
npx nx run-many -t lint test build -p gateway
npm run deploy -- gateway        # repo root
```

- The runtime does not copy secrets into `process.env`: read them with
  `context.getSecret('environment')`, once per pod (the cached stream).
- Nothing per request: key sets and clients are module-scope lazy singletons.
- Never forward a header the client sent as identity: only what the
  function itself verified. A rejected token logs `[gateway] rejected token`.

## Add a subgraph

A subgraph is its own app - a new domain = a new app, `apps/<name>` (skill
`new-app`, "Another API app", has the whole checklist). Say it is
`billing`:

1. **The app**: copy the shape of `apps/todos` (`src/mode.ts` with
   `TRUST_GATEWAY_USER_HEADER='true'`, `config.ts` with pub/sub `protocol`
   only, `app.module.ts`, `main.ts`, `index.ts`), its `lambforge.yaml`
   (`name` / `route: billing`, `network: ['private']`), `package.json`
   `@starter/billing`. It lets the anonymous `_service { sdl }` probe through
   (the GUEST permission map).
2. **Deploy list**: `{ name: 'billing', dir: 'apps/billing' }` in `TARGETS`
   of `scripts/deploy-lambdas.mjs`, BEFORE `gateway`; its pick line (and the
   `mcp` line) in `.github/workflows/lambforge-deploy.yml`.
3. **Gateway**: deploy the subgraph FIRST, then add its **route** to
   `subgraphs` in `apps/gateway/lambforge.yaml`, redeploy the gateway.
4. **Local + tests**: its module in `apps/api/src/app.module.ts` (+ the
   dependency in `apps/api/package.json`, a build in `build:e2e`), `Entry` /
   `BUNDLES` in `apps/api/e2e/support/api-server.ts`, `SUBGRAPHS` in
   `apps/api/e2e/composition.e2e-spec.ts`.
5. **Notifications**: `billing` uses the notifier = `NotifierModule.forRoot`
   in its `AppModule`; it writes the outbox row and nudges over NATS, the
   `notifications` lambda (the listener) delivers (skill `notifications`).
6. **Subscriptions**: if `billing` publishes to sockets, the subscription
   goes in `apps/subscriptions` and the event type in `packages/server`
   (skill `subscriptions`).

Every lambda is private, answers `_service { sdl }` anonymously (GUEST
map) and shares NATS + MongoDB through the same `environment` secret.

## Subgraph rules

- Gateway and subgraphs on the same cluster; a running GraphQL lambda must
  exist before the gateway is created.
- The gateway re-reads the SDLs about every 30 s and keeps the last good
  schema: a subgraph deploy needs no gateway restart. Check a new field
  THROUGH the gateway before calling it done.
- **A type served by two subgraphs must be identical in both** (Apollo
  federation 1 value types): define it ONCE in `@starter/server` (as
  `Notification` in `notifier/notification.types.ts`, `Todo` /
  `TodoChange` in `live/todos.ts`). Otherwise an app's types are its own; a
  reference to another app's thing is an id + a display field.
- **A field of `Query` / `Mutation` belongs to ONE subgraph.**
- Both rules are checked without a gateway by
  `apps/api/e2e/composition.e2e-spec.ts` on each app's own SDL (an
  approximation of `@apollo/gateway` 0.14 / graphql 14).

## Subscriptions

The gateway does not proxy WebSockets: the PUBLIC lambda `subscriptions`
(`apps/subscriptions`, its own app, not a subgraph) serves them; the browser
connects to it directly (`GRAPH_WS_URL`). Skill `subscriptions`.

## Failure modes

- "This data graph is missing a valid configuration" on every call: a
  subgraph is down or its schema does not compose (graphql 14: no
  `deprecationReason` on arguments / input fields; a type in two lambdas
  that differs - run `npm run e2e:api`, `composition.e2e-spec`).
- `Cannot query field "x" on type "Query"` + `DOWNSTREAM_SERVICE_ERROR`: that
  subgraph's pod is not specialised - redeploy / restart it.
- CORS for browsers is the gateway's concern; a browser never calls a
  subgraph.
