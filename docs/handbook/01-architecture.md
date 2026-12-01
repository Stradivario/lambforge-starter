# 1. Architecture

```
            deployed                                  local (npm start)

 browser ──► web (static site)                 browser ──► Parcel :1234
    │                                              │
    │ Authorization: Bearer <Firebase ID token>    │ Authorization: Bearer ...
    ▼                                              ▼
 gateway (public)   verifies the token          api :9000 (src/main.ts)
    │  user: {user_id, email, ...}                 verifies the token itself,
    ▼                                              serves HTTP AND WebSocket
 api (private)      trusts `user`
    │        └──── NATS ────► api-subscriptions (public, WebSocket only)
    ▼                              ▲
 MongoDB                           └──WSS── browser (its own token)
```

## The parts

- **`apps/api`** - the GraphQL API. A `@gapi/core` app: modules, controllers
  (resolvers), services, repositories. Deployed as the private lambda `api`,
  a federation subgraph. [2. API](02-api.md)
  The same source is also deployed as the public lambda `api-subscriptions`,
  which serves only WebSocket subscriptions (`docs/features/subscriptions.md`).
- **`apps/gateway`** - the public endpoint. No business code: the platform's
  Apollo gateway composes the subgraphs; our file is the auth function that
  runs on every request (`docs/features/federation-gateway.md`).
- **`apps/frontend`** - the web app, a static site. Lit web components, a
  store per feature, typed GraphQL documents. [3. Frontend](03-frontend.md)
- **`packages/shared`** - the generated GraphQL types and pure rules the API
  and the frontend both run. Built to `dist/` (`npm run build:shared`).

## A request, end to end (create a note)

1. The page dispatches `createNote()`; the reducer validates the draft with
   `validateNote` and marks it saving.
2. The effect `createNote$` sends `create-note.mutation.graphql` through
   `ApiProvider`; Apollo adds the Bearer token.
3. The gateway verifies the token and forwards `user`.
4. The API's `ON_REQUEST_HANDLER` builds `context.user`; the `RESOLVER_HOOK`
   finds `createNote` in the USER permission map.
5. `NotesController.createNote` -> `NotesService.create` (validates again,
   stamps the owner and the time) -> `NotesRepository.insert`.
6. The service publishes `CREATED` on the user's NATS subject; the
   subscriptions lambda pushes it to the user's other sockets.
7. The Observable's value goes back as `Note`; the effect dispatches
   `noteCreated`, the reducer prepends it and clears the form.

## Why it is shaped this way

- **A gateway in front of a private API**: sign-in is checked once, at the
  edge; more APIs can join the same endpoint later; the same graph can be
  published as an MCP server for AI agents.
- **One API source, three entry files** (`main.ts` local, `main.api.ts`,
  `main.subscriptions.ts`), picked at deploy time by `!switch` in
  `lambforge.yaml`: the gateway cannot carry WebSockets and the API behind it
  is private, so subscriptions need a public twin - but it is the same code,
  and locally one process is both. Each entry bakes its mode into the
  artifact (trusting the `user` header is safe only on the private lambda).
- **NATS between the lambdas**: the pod that handles a mutation holds no
  sockets; a subject per audience lets the broker route each event to the
  pods that do.
- **Generated types as the contract**: the API, the permission maps, the
  store and the tests cannot drift from the schema.
- **Memory persistence by default in development**; production requires
  MongoDB and refuses to start without it. NATS is required everywhere but
  in tests (`PUBSUB=memory`).
- **Lambdas are apps**: each has its own `lambforge.yaml`; adding a webhook
  or a scheduled job is adding a folder (skill `new-app`).

## Lambforge in one paragraph

Lambforge runs each lambda as pods on Kubernetes behind a router; a
`lambforge.yaml` describes one lambda (route, runtime environment, scaling,
secrets, triggers). `gcli` builds and deploys from this machine or CI; the
Lambforge MCP tools read and change what runs. Platform knowledge lives in
the user-scope `lambforge` skill, not in this repo.
