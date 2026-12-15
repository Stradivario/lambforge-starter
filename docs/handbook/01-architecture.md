# 1. Architecture

```
            deployed                                      local (npm start)

 browser ──► web (static site)                     browser ──► Parcel :1234
    │                                                  │
    │ Authorization: Bearer <Firebase ID token>        │ Authorization: Bearer ...
    ▼                                                  ▼
 gateway (public)  verifies the token              api :9000 (apps/api, never deployed)
    │  user: {user_id, email, ...}                    every app's module in ONE
    ▼                                                  process, verifies the token
 account | admin | todos | notifications              itself, HTTP AND WebSocket
    │   (private subgraphs, one app each, trust `user`)
    │        └──── NATS ────► subscriptions (public, WebSocket only)
    ▼                              ▲
 MongoDB                           └──WSS── browser (its own token)

 scheduler (cron, daily) ──NATS request──► todos (starter.jobs.daily)
 mcp (AI assistant) ──► gateway
```

## The parts

- **`apps/account`, `apps/admin`, `apps/todos`, `apps/notifications`** - the
  GraphQL API (`@gapi/core`, `@rxdi` DI, RxJS), one app per lambda, each a
  private federation subgraph. Each is a plain `@gapi/core` app: `src/mode.ts`
  (its flags), `config.ts`, `app.module.ts`, `main.ts`. [2. API](02-api.md)
- **`apps/subscriptions`** - the ONE public WebSocket lambda: the only
  `@Subscription` resolvers, no database; every other app only publishes to
  NATS (`docs/features/subscriptions.md`).
- **`packages/server`** (`@starter/server`) - the layers the API apps stand
  on: `base`, `database`, `auth`, `changes`, `audit`, `notifier`. Bundled
  by each app.
- **`apps/api`** - local development only, never deployed: every app's
  module in one process on :9000, and the API e2e suite.
- **`apps/gateway`** - the public endpoint. No business code: the platform's
  Apollo gateway composes the subgraphs; our file is the auth function that
  runs on every request (`docs/features/federation-gateway.md`).
- **`apps/scheduler`** - a scale-to-zero cron lambda: once a day it asks
  `starter.jobs.daily` over NATS (request / reply); `apps/todos` answers. No
  gateway, no service key.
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

| App (lambda) | Owns | Notes |
|---|---|---|
| `account` | `users` | `me`, `viewer`, `activity`, `form(name)` (the forms) |
| `admin` | - (reads the others through the store) | the admin panel |
| `todos` | `todos` | THE example - replace it (`docs/features/todos.md`); answers the daily job |
| `notifications` | `notifications`, `notification_preferences`, `push_subscriptions` | the inbox, settings; the outbox listener |
| `subscriptions` | - | the live stream (`notificationReceived`, `changed { kind, action, ids }`) |

Below the apps, the layers of `packages/server`: `base` (`ENVIRONMENT`, the
context, the errors), `database` (the document store), `auth` (who is
calling, permission maps), `changes` ("this changed, by id" -
`LiveChanges`), `audit` (the `activity` trail), `notifier` (the outbox
`notification_events` and its delivery, the `Notification` type). Only
what more than one app uses
goes there. Apps never import each other; one may READ another's collection
through the store.

## A request, end to end (add a todo)

1. The page dispatches `saveTodo()`; the effect `saveTodo$` validates the
   draft with the served `todo` form (`validateForm`) - a wrong draft never
   leaves the browser.
2. The effect sends `create-todo.mutation.graphql` through `ApiProvider`;
   Apollo adds the Bearer token and `x-lang`.
3. The gateway verifies the token and forwards `user` to the `todos`
   subgraph.
4. Its `ON_REQUEST_HANDLER` builds `context.user`; the `RESOLVER_HOOK`
   finds `createTodo` in the USER permission map.
5. `TodosController.createTodo` -> `TodosService.create`: the same form
   check, insert with `userId: user.id`, `AuditLog.after` (`TODO_CREATED`,
   which tells `Activity` CREATED), `LiveChanges.tell` (`Todo` CREATED, by
   id - never the todo itself).
6. NATS carries the change to the `subscriptions` lambda, which pushes
   `changed { kind: "Todo", action: "CREATED", ids }` to the person's
   sockets. Each browser forgets `todos` in its Apollo cache; the todos page
   on screen (`api.watchAll`) reads it again through its own query.
7. The Observable's value goes back as `Todo`; the effect dispatches
   `todoSaved`, the reducer adds it at once.

## Why it is shaped this way

- **A gateway in front of a private API**: sign-in is checked once, at the
  edge; more subgraphs can join the same endpoint; the same graph is
  published as an MCP server.
- **One app per lambda, in the framework's own shape**: each subgraph is a
  plain `@gapi/core` app (`mode.ts`, `config.ts`, `app.module.ts`,
  `main.ts`) with its own `lambforge.yaml`, bundle and scaling - no mode
  switch, no shared bootstrap helper (the same `AppModule` lines in several
  apps are accepted on purpose). Each `mode.ts` bakes its flags into the
  artifact (trusting the `user` header is safe only on a private lambda).
  The gateway cannot carry WebSockets and the subgraphs are private, so ONE
  public app serves every subscription. Locally `apps/api` imports every
  app's module into one process - a new domain is a new app.
- **NATS between the lambdas**: the pod that handles a mutation holds no
  sockets; a subject per audience lets the broker route each event to the
  pods that do. The notification outbox uses it to nudge the deliverer.
- **Live changes by id, the cache as the source of truth**: an event says
  only "this kind, these ids changed"; the browser forgets them in its
  Apollo cache and the page on screen reads them again through its normal
  query. Small events, and what a person may see is decided in ONE place
  (the query's permissions) (`docs/features/subscriptions.md`).
- **An outbox for notifications**: a notice is a row first and delivered
  after, so nothing is lost when a pod restarts; the daily job sweeps
  leftovers.
- **Generated types as the contract**: the API, the permission maps, the
  store and the tests cannot drift from the schema.
- **Memory by default in development**; production requires MongoDB and
  refuses to start without it. NATS is the default of every deployed
  lambda; the local `apps/api` (one process) runs `PUBSUB=memory` from its
  `.env.example`, as the tests do.
- **The only clock is the scheduler**: no timers inside an app; it asks
  the app that owns the data over NATS, inside the project.
- **Lambdas are apps**: each has its own `lambforge.yaml`; a webhook or a
  scheduled job is a new folder (skill `new-app`).

## Lambforge in one paragraph

Lambforge runs each lambda as pods on Kubernetes behind a router; a
`lambforge.yaml` describes one lambda (route, runtime environment, scaling,
secrets, triggers). `gcli` builds and deploys from this machine or CI; the
Lambforge MCP tools read and change what runs. Platform knowledge lives in
the user-scope `lambforge` skill, not in this repo.
