---
name: federation-gateway
description: The Lambforge federation gateway in apps/gateway - the auth function that verifies Firebase tokens at the edge and forwards headers, the subgraph list (`api`), splitting a domain into its own lambda (mode + entry file + !switch + gateway subgraph), the private API behind it, WebSocket subscriptions on a second public lambda. USE BEFORE changing apps/gateway, what is forwarded to subgraphs, splitting a domain off or adding a subgraph, the API's modes, or when the gateway answers "This data graph is missing a valid configuration" or "Cannot query field".
---

# Federation gateway

Doc: `docs/features/federation-gateway.md`. Platform side: the `lambforge`
skill (`graphql.md`).

## What it is

`apps/gateway` is a lambda with `federation: true` on the
`nodejs-graphql-federation` runtime. It holds no business code: the runtime
composes the schemas of the lambdas in `subgraphs:` (today `['api']`) and
calls the default export of `src/index.ts` on EVERY request. Every key that
function returns is forwarded to every subgraph as a request header.

## The auth function

`src/index.ts` -> `{ user?, authorization?, 'x-lang'?, 'x-lambforge-via'? }`:
the verified identity (or `{ system: true }` for the scheduler's
`x-service-key` = `SERVICE_KEY` of the secret), the caller's language
(`x-lang`, else `accept-language`), and the MCP runtime's mark (skill
`mcp-server`). Keep `userFromGatewayHeader` in
`apps/api/src/app/auth/auth-context.ts` in sync.

```bash
npx nx run-many -t lint test build -p gateway
npm run deploy -- gateway        # repo root
```

- The runtime does not copy secrets into `process.env`: read them with
  `context.getSecret('environment')`, once per pod (the cached stream).
- Nothing per request: key sets and clients are module-scope lazy singletons.
- Never forward a header the client sent as identity: only what the
  function itself verified. A rejected token logs `[gateway] rejected token`.

## Split a domain into its own lambda

All domains run in `api` until one needs its own scaling or team. Say the
domain is `billing` (already a module, in `DOMAINS`):

1. **Mode file** `apps/api/src/modes/billing.ts` (copy `modes/api.ts`):
   `API_MODE='billing'`, `API_DOMAINS='billing'`,
   `TRUST_GATEWAY_USER_HEADER='true'`. Remove `billing` from `API_DOMAINS`
   in `modes/api.ts`.
2. **Entry file** `apps/api/src/main.billing.ts`:
   `import './modes/billing'; export * from './main';` (the mode FIRST).
3. **`apps/api/lambforge.yaml`**: a `billing` case in EVERY `!switch`
   (`name`, `route`, `file: ./src/main.billing.ts`, `network: ['private']`,
   `method`, `idleTimeout`).
4. **`apps/api/package.json`**: `deploy:billing`, and a build in
   `build:e2e` (`--outfile dist/billing.js`) + the entry in `Entry` /
   `BUNDLES` of `apps/api/e2e/support/api-server.ts`.
5. **Deploy list**: `api('billing')` in `TARGETS` of
   `scripts/deploy-lambdas.mjs`, BEFORE `gateway`; the path filter in
   `.github/workflows/lambforge-deploy.yml`.
6. **Gateway**: `subgraphs: ['api', 'billing']` in
   `apps/gateway/lambforge.yaml`, redeploy the gateway.
7. **Notifications**: the notifier delivers only in the process serving
   `notifications` (and not `SUBSCRIPTIONS_ONLY`). `billing` writes the
   outbox row and nudges `NOTIFICATION_EVENTS_SUBJECT` over NATS; `api`
   delivers. With NATS and no such process, events wait for the sweep
   (skill `notifications`).
8. **Subscriptions**: if `billing` publishes to sockets, add it to
   `API_DOMAINS` of `modes/subscriptions.ts`.
9. An e2e case that `billing`'s SDL has its fields and `api`'s does not
   (`auth.e2e-spec.ts`, "the deployed entries").

Every lambda is private, answers `_service { sdl }` anonymously (GUEST
map) and shares NATS + MongoDB through the same `environment` secret.

## Subgraph rules

- Gateway and subgraphs on the same cluster; a running GraphQL lambda must
  exist before the gateway is created.
- The gateway re-reads the SDLs about every 30 s and keeps the last good
  schema: a subgraph deploy needs no gateway restart. Check a new field
  THROUGH the gateway before calling it done.
- **No type name in two lambdas**: a split domain's types are its own; a
  reference to another domain's thing is an id + a display field, never
  the other type.

## Subscriptions

The gateway does not proxy WebSockets: the PUBLIC lambda `subscriptions`
(`API_MODE=subscriptions`, same source) serves them; the browser connects
to it directly (`GRAPH_WS_URL`). Skill `subscriptions`.

## Failure modes

- "This data graph is missing a valid configuration" on every call: a
  subgraph is down or its schema does not compose (graphql 14: no
  `deprecationReason` on arguments / input fields; a type in two lambdas).
- `Cannot query field "x" on type "Query"` + `DOWNSTREAM_SERVICE_ERROR`: that
  subgraph's pod is not specialised - redeploy / restart it.
- CORS for browsers is the gateway's concern; a browser never calls `api`.
