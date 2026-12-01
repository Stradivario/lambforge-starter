---
name: federation-gateway
description: The Lambforge federation gateway in apps/gateway - the auth function that verifies Firebase tokens at the edge and forwards headers, the subgraph list, adding a subgraph, the private API behind it, serving WebSocket subscriptions from a second public lambda. USE BEFORE changing apps/gateway, what is forwarded to subgraphs, adding a second API / subgraph, adding subscriptions, the API's modes, or when the gateway answers "This data graph is missing a valid configuration" or "Cannot query field".
---

# Federation gateway

Doc: `docs/features/federation-gateway.md`. Platform side: the `lambforge`
skill (`graphql.md`).

## What it is

`apps/gateway` is a lambda with `federation: true` on the
`nodejs-graphql-federation` runtime. It holds no business code: the runtime
composes the schema of the lambdas in `subgraphs:` and calls the default
export of `src/index.ts` on EVERY request. Every key that function returns is
forwarded to every subgraph as a request header.

## Change the auth function

`src/index.ts` -> `{ user?, authorization? }`. Keep the API's
`userFromGatewayHeader` (`apps/api/src/app/auth/auth-context.ts`) in sync
with what you forward.

```bash
npx nx run-many -t lint test build -p gateway
npm run deploy -- gateway        # repo root
```

- The runtime does not copy secrets into `process.env`: read them with
  `context.getSecret('environment')`, once per pod (the cached stream in
  `index.ts`).
- Anything initialised per request is a bug: clients, key sets and SDKs are
  module-scope lazy singletons.
- Never forward a header the client sent as identity (`user`): only what the
  function itself verified.

## Add a subgraph

1. A GraphQL lambda on the `nodejs-graphql` runtime, `network: ['private']`,
   that lets the anonymous `_service { sdl }` probe through (its GUEST
   permission map). Copy `apps/api` (skill `new-app`, "a second API").
2. Deploy it, add its **route** to `subgraphs` in `apps/gateway/lambforge.yaml`,
   redeploy the gateway only.
3. Gateway and subgraphs must be on the same cluster.

The gateway re-reads every subgraph's SDL about every 30 s and keeps the last
good schema: a subgraph deploy needs no gateway restart. Confirm a new field
THROUGH the gateway before calling it done.

## Subscriptions

The gateway does not proxy WebSockets. They are served by the PUBLIC lambda
`api-subscriptions`, built from the API's own source (`API_MODE=subscriptions`
in `apps/api/lambforge.yaml`); the browser connects to it directly
(`GRAPH_WS_URL`) and each socket proves who it is with its own token. The two
lambdas share events over NATS. Everything about it: skill `subscriptions`.

## Rules and failure modes

- A subgraph schema the gateway cannot compose takes the whole API down
  (every call: "This data graph is missing a valid configuration"). graphql 14
  rules: no `deprecationReason` on arguments / input fields.
- `Cannot query field "x" on type "Query"` + `DOWNSTREAM_SERVICE_ERROR`: that
  subgraph's pod is not specialised (restarted) - redeploy / restart it.
- At least one running GraphQL lambda must exist before the gateway is created.
- CORS for browsers is the gateway's concern; the API is never called by a
  browser when deployed.
