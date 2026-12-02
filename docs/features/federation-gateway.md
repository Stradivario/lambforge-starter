# Federation gateway

**Status:** built 2026-12-02 · **Feature:** `federation-gateway` · lambda
`gateway` (`apps/gateway`) · skill `federation-gateway`.

The one public GraphQL endpoint of the app. The gateway composes the schema
of the private subgraphs (today one: `api`, every domain), verifies the
caller on every request and forwards the identity as headers. A domain that
grows into its own lambda is one more name in a list.

## How it works

- Runtime `nodejs-graphql-federation` (Apollo gateway): on pod start it
  fetches every subgraph's SDL (`_service { sdl }`) and composes the
  supergraph; it re-reads them about every 30 s and keeps the last good one.
- Every request: the default export of `apps/gateway/src/index.ts` runs with
  the request headers and returns the headers to forward to every subgraph:

  | Header | When |
  |---|---|
  | `user` | a valid Firebase ID token -> `{ user_id, email, email_verified, name, picture }`; the scheduler's `x-service-key` = `SERVICE_KEY` -> `{ system: true }` |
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
  `apps/api/src/app/auth/auth-context.ts` - keep the two in sync.

## Split a domain into its own lambda

1. A mode file `apps/api/src/modes/<domain>.ts` (`API_DOMAINS=<domain>`,
   `TRUST_GATEWAY_USER_HEADER=true`) + `src/main.<domain>.ts`; remove the
   domain from `modes/api.ts`.
2. A case for it in every `!switch` of `apps/api/lambforge.yaml`.
3. `api('<domain>')` in `TARGETS` of `scripts/deploy-lambdas.mjs`.
4. Its route in `subgraphs` of `apps/gateway/lambforge.yaml`; deploy the
   subgraph first, then the gateway.
5. Types two subgraphs both define must be identical (federation-safe
   schema, skill `graphql-conventions`). Details: skill `federation-gateway`.

## Files

- `apps/gateway/src/index.ts` (+ `index.spec.ts`), `lambforge.yaml`
  (`federation: true`, `subgraphs: ['api']`), `build.sh`.
- `apps/api/src/app/auth/auth-context.ts` - `userFromGatewayHeader`.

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
| Valid sign-in, role GUEST | `[gateway] rejected token` in the gateway log: wrong `FIREBASE_PROJECT_ID` |
| The scheduler is refused | `SERVICE_KEY` differs between the scheduler's secret and the gateway's (the same `environment` secret) |
| A new field is missing through the gateway | wait ~30 s; then check the subgraph's own `_service { sdl }` |

## Known limits

Subscriptions are not proxied: the public `subscriptions` lambda serves
them (`subscriptions.md`). The local stack runs without a gateway.
