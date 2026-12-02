# 1. Architecture

```
            deployed                                      local (npm start)

 browser ──► web (static site)                     browser ──► Parcel :1234
    │                                                  │
    │ Authorization: Bearer <Firebase ID token>        │ Authorization: Bearer ...
    ▼                                                  ▼
 gateway (public)  verifies the token,             api :9000 (src/main.ts, mode `local`)
    │              the scheduler's service key        verifies the token itself,
    │  user: {user_id, email, ...} | {system}         serves every domain over
    ▼                                                  HTTP AND WebSocket
 api (private)     every domain, trusts `user`
    │        └──── NATS ────► subscriptions (public, WebSocket only)
    ▼                              ▲
 MongoDB                           └──WSS── browser (its own token)

 scheduler (cron, daily) ──► gateway ──► runDailyJobs      mcp (AI assistant) ──► gateway
```

## The parts

- **`apps/api`** - the GraphQL API (`@gapi/core`, `@rxdi` DI, RxJS). One
  source, deployed as two lambdas: `api` (the private federation subgraph,
  every domain) and `subscriptions` (public, WebSocket only). Locally one
  process (`local`) is both. [2. API](02-api.md)
- **`apps/gateway`** - the public endpoint. No business code: the platform's
  Apollo gateway composes the subgraphs; our file is the auth function that
  runs on every request (`docs/features/federation-gateway.md`).
- **`apps/scheduler`** - a scale-to-zero cron lambda: once a day it calls
  `runDailyJobs` through the gateway with the service key (SYSTEM).
- **`apps/mcp`** - a yaml-only lambda: curated GraphQL operations as tools
  for an AI assistant that acts as the signed-in person
  (`docs/features/assistant.md`).
- **`apps/frontend`** - the web app, a static site and an installable PWA.
  Lit web components, a store per feature, typed GraphQL documents.
  [3. Frontend](03-frontend.md)
- **`packages/shared`** (`@starter/shared`) - the generated GraphQL types and
  the pure rules both sides run: forms, i18n, notification categories, audit
  codes, the todos rules. Built to `dist/` (`npm run build:shared`).

## The domains

| Domain | Owns | Notes |
|---|---|---|
| `account` | `users`; with it `admin` and `forms` | `me`, `viewer`, `activity`, `form(name)`, the admin panel |
| `todos` | `todos` | THE example - replace it (`docs/features/todos.md`) |
| `notifications` | `notifications`, `notification_preferences`, `push_subscriptions` | the inbox, settings, the live stream |

Below the domains, layers every domain uses: `database` (the document
store), `auth` (who is calling, permission maps), `audit` (the `activity`
trail), `notifier` (the outbox `notification_events` and its delivery).
Domains never import each other; one may READ another's collection through
the store.

## A request, end to end (add a todo)

1. The page dispatches `saveTodo()`; the effect `saveTodo$` validates the
   draft with the served `todo` form (`validateForm`) - a wrong draft never
   leaves the browser.
2. The effect sends `create-todo.mutation.graphql` through `ApiProvider`;
   Apollo adds the Bearer token and `x-lang`.
3. The gateway verifies the token and forwards `user`.
4. The API's `ON_REQUEST_HANDLER` builds `context.user`; the `RESOLVER_HOOK`
   finds `createTodo` in the USER permission map.
5. `TodosController.createTodo` -> `TodosService.create`: the same form
   check, insert with `userId: user.id`, `AuditLog.after` (`TODO_CREATED`),
   publish on `todos.<userId>`.
6. NATS carries the change to the `subscriptions` lambda, which pushes it to
   the person's other sockets (`todoChanged`).
7. The Observable's value goes back as `Todo`; the effect dispatches
   `todoSaved`, the reducer adds it.

## Why it is shaped this way

- **A gateway in front of a private API**: sign-in is checked once, at the
  edge; more subgraphs can join the same endpoint; the same graph is
  published as an MCP server.
- **One API source, entry files per mode** (`main.ts` local, `main.api.ts`,
  `main.subscriptions.ts`), picked at deploy time by `!switch` in
  `lambforge.yaml`: the gateway cannot carry WebSockets and the API behind it
  is private, so subscriptions need a public twin - the same code. Each entry
  bakes its mode into the artifact (trusting the `user` header is safe only on
  the private lambda). A domain that grows gets its own mode and lambda.
- **NATS between the lambdas**: the pod that handles a mutation holds no
  sockets; a subject per audience lets the broker route each event to the
  pods that do. The notification outbox uses it to nudge the deliverer.
- **An outbox for notifications**: a notice is a row first and delivered
  after, so nothing is lost when a pod restarts; the daily job sweeps
  leftovers.
- **Generated types as the contract**: the API, the permission maps, the
  store and the tests cannot drift from the schema.
- **Memory by default in development**; production requires MongoDB and
  refuses to start without it. NATS is the default everywhere
  (`PUBSUB=memory` for tests and a single local process).
- **The only clock is the scheduler**: no timers inside the API.
- **Lambdas are apps**: each has its own `lambforge.yaml`; a webhook or a
  scheduled job is a new folder (skill `new-app`).

## Lambforge in one paragraph

Lambforge runs each lambda as pods on Kubernetes behind a router; a
`lambforge.yaml` describes one lambda (route, runtime environment, scaling,
secrets, triggers). `gcli` builds and deploys from this machine or CI; the
Lambforge MCP tools read and change what runs. Platform knowledge lives in
the user-scope `lambforge` skill, not in this repo.
