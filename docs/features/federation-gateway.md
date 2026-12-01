# Federation gateway

**Status:** live 2026-11-30 · **Feature:** `federation-gateway`

One public GraphQL endpoint for the app. The gateway (lambda `gateway`)
composes the schema of the private subgraphs (today: `api`), verifies the
caller's Firebase ID token on every request and forwards the identity as a
`user` header. Adding a second API later means one more name in a list.

## How it works

- Runtime `nodejs-graphql-federation`: on pod start it fetches every
  subgraph's SDL (`_service { sdl }`) and composes the supergraph; it
  re-reads them about every 30 s and keeps the last good schema.
- Every request: the default export of `apps/gateway/src/index.ts` runs with
  the request headers and returns `{ user?, authorization? }`; each key
  becomes a header on the subgraph calls.
- No token / an invalid token: nothing but `authorization` is forwarded and
  the API sees a GUEST. The function never forwards a `user` header the
  client sent.
- The Firebase project id comes from the `environment` secret, read once per
  pod (`context.getSecret`); a missing secret falls back to the default.

## Files

- `apps/gateway/src/index.ts` (+ `index.spec.ts`), `lambforge.yaml`
  (`federation: true`, `subgraphs: ['api']`), `build.sh`.
- `apps/api/src/app/auth/auth-context.ts` - `userFromGatewayHeader`, the
  other half of the contract.

## How to test

```bash
npx nx run-many -t lint typecheck test build -p gateway
G=https://functions.lambforge.com/<projectId>/gateway
curl -s -X POST $G -H 'content-type: application/json' -d '{"query":"{ viewer { id role } }"}'
```

Expected without a token: `{"data":{"viewer":{"id":"guest","role":"GUEST"}}}`.

## How to debug

| Symptom | Cause |
|---|---|
| `This data graph is missing a valid configuration` | a subgraph schema that does not compose, or no subgraph running |
| `Cannot query field ... DOWNSTREAM_SERVICE_ERROR` | the subgraph's pod is not specialised: redeploy / restart it |
| Valid login, role GUEST | `[gateway] rejected token` in the gateway log: wrong `FIREBASE_PROJECT_ID` |
| A new field is missing through the gateway | wait ~30 s; then check the subgraph's own `_service { sdl }` |

## Known limits

Subscriptions are not proxied: the public `api-subscriptions` lambda serves
them (`subscriptions.md`).
The local stack runs without a gateway.
