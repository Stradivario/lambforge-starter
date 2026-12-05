# Federation gateway

**Status:** built 2026-12-02 · **Feature:** `federation-gateway` · lambda
`gateway` (`apps/gateway`) · skill `federation-gateway`.

The one public GraphQL endpoint of the app. The gateway composes the schema
of the private subgraphs - `account`, `admin`, `todos`, `notifications`,
one app per lambda - verifies the caller on every request and forwards the
identity as headers. A new domain is a new app and one more name in the
list.

## How it works

- Runtime `nodejs-graphql-federation` (Apollo gateway): on pod start it
  fetches every subgraph's SDL (`_service { sdl }`) and composes the
  supergraph; it re-reads them about every 30 s and keeps the last good one.
- Every request: the default export of `apps/gateway/src/index.ts` runs with
  the request headers and returns the headers to forward to every subgraph:

  | Header | When |
  |---|---|
  | `user` | a valid Firebase ID token -> `{ user_id, email, email_verified, name, picture }`; a lambda of ours sending `x-service-key` = `SERVICE_KEY` -> `{ system: true }` (no caller today: the SYSTEM map is GUEST-only, the door for a future webhook lambda; the scheduler asks over NATS) |
  | `authorization` | the original, if sent |
  | `x-lang` | the app's `x-lang`, else the first `accept-language` (letters and dashes only) |
  | `x-lambforge-via` | `mcp` when the MCP runtime sent it (`assistant.md`) |

- No / an invalid token: no `user` header, the API sees a GUEST. A `user`
  header the client sent is never forwarded.
- `FIREBASE_PROJECT_ID` and `SERVICE_KEY` come from the `environment`
  secret, read ONCE per pod with `context.getSecret('environment')` (the
  federation runtime has no `envSecrets`); a missing secret falls back to the
  default project and no SYSTEM. The service key is compared in constant time.
- The API's half of the contract: `userFromGatewayHeader` in
  `packages/server/src/auth/auth-context.ts` - keep the two in sync.

## A new subgraph (a new app)

1. The app `apps/<name>` in the shape of `apps/todos`: `src/mode.ts`
   (`TRUST_GATEWAY_USER_HEADER=true`), `config.ts`, `app.module.ts`,
   `main.ts`, `index.ts`, its `lambforge.yaml` (private, its route),
   `package.json` `@starter/<name>` (skill `new-app`, "Another API app").
2. Its target in `TARGETS` of `scripts/deploy-lambdas.mjs`, BEFORE the
   gateway; its pick line (+ the `mcp` line) in
   `.github/workflows/lambforge-deploy.yml`.
3. Its route in `subgraphs` of `apps/gateway/lambforge.yaml`; deploy the
   subgraph first, then the gateway.
4. A type two subgraphs both serve must be identical: define it once in
   `@starter/server`; a `Query` / `Mutation` field belongs to one subgraph.
   `apps/api/e2e/composition.e2e-spec.ts` checks both on each app's own SDL
   (add the app to `SUBGRAPHS`). Details: skill `federation-gateway`.

## Files

- `apps/gateway/src/index.ts` (+ `index.spec.ts`), `lambforge.yaml`
  (`federation: true`, `subgraphs: ['account', 'admin', 'todos',
  'notifications']`), `build.sh`.
- `apps/api/e2e/composition.e2e-spec.ts` - will the subgraphs compose (an
  approximation of `@apollo/gateway` 0.14 / graphql 14, run on each app's
  own bundle).
- `packages/server/src/auth/auth-context.ts` - `userFromGatewayHeader`.

## How to test

```bash
npx nx run-many -t lint typecheck test build -p gateway
npm run e2e:api          # composition.e2e-spec: the subgraphs compose
G=https://functions.lambforge.com/<projectId>/gateway
curl -s -X POST $G -H 'content-type: application/json' -d '{"query":"{ viewer { id role } }"}'
```

Expected without a token: `{"data":{"viewer":{"id":"guest","role":"GUEST"}}}`.

## How to debug

| Symptom | Cause |
|---|---|
| `This data graph is missing a valid configuration` | a subgraph schema that does not compose (a type served by two subgraphs differs, a root field in two), or no subgraph running |
| `Cannot query field ... DOWNSTREAM_SERVICE_ERROR` | the subgraph's pod is not specialised: redeploy / restart it |
| Valid sign-in, role GUEST | `[gateway] rejected token` in the gateway log: wrong `FIREBASE_PROJECT_ID` |
| A new field is missing through the gateway | wait ~30 s; then check the subgraph's own `_service { sdl }` |

## Known limits

Subscriptions are not proxied: the public `subscriptions` lambda serves
them (`subscriptions.md`). The local stack runs without a gateway.
