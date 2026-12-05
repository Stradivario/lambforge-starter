# Subscriptions (live updates)

**Status:** built 2026-12-02 · **Feature:** `subscriptions` · lambda
`subscriptions` (public, WebSocket only), its own app `apps/subscriptions`.

The API pushes events to browsers over a WebSocket: a todo changed on one
device appears on the person's other devices (`todoChanged`), and a new
notification rings the bell (`notificationReceived`) - without a reload.

## How it works

```
 browser ──HTTPS──► gateway ──► account | admin | todos | notifications (private)
    │                               │               a service publishes on
    │                               │               todos.<userId> / notifications.<userId>
    │                             NATS
    │                               ▼
    └────WSS──────► subscriptions (public, WebSocket only) ──► that person's sockets
```

- **One app has subscriptions, every other app only publishes.**

  | App | Lambda / route | Network | Serves |
  |---|---|---|---|
  | `apps/subscriptions` | `subscriptions` | public, GET only | the ONLY `@Subscription` resolvers (`notifications.subscription.ts`, `todos.subscription.ts`); no database; `mode.ts`: `SUBSCRIPTIONS_ONLY=true`, `TRUST_GATEWAY_USER_HEADER=false` |
  | `apps/account`, `admin`, `todos`, `notifications` | their own routes | private | queries + mutations for the gateway; trust the `user` header; `config.ts` pub/sub `protocol` only - they PUBLISH |
  | `apps/api` | - (never deployed) | - | `npm start`: every app's module, HTTP + WebSocket in one process |

  Each app's `main.ts` imports its `src/mode.ts` first, which sets its
  flags before anything reads the environment - the pod is never given a
  mode variable.
- **Why a separate lambda:** the federation gateway does not proxy
  WebSockets, and the subgraphs behind it are private. Locally one process
  serves both.
- **NATS in between.** A service publishes with `PubSubService` (over
  `@rxdi/nats`); the subscriptions lambda's pods subscribe to the subjects
  their sockets asked for. One subject per audience (`todos.<userId>`,
  `notifications.<userId>`): the broker routes, nothing is filtered per
  socket. Ids are reduced to `[A-Za-z0-9_-]` so they can never widen a
  subject (`.`, `*`, `>`).
- **Who a socket is.** The browser sends its Firebase ID token as a
  connection param (`authorization: Bearer ...`, plus `x-lang`);
  `auth/subscription-auth.ts` verifies it - always, the gateway rule does not
  apply to sockets - and the result is the context of every subscription on
  that socket. `@Subscribe` refuses a guest and builds the subject from the
  VERIFIED user id, never from an argument.
- **The subscriptions lambda is locked down:** no HTTP GraphQL route
  (`graphql.skipRouteRegistration`), no query or mutation in its schema but
  the runtime's `status`: a query over the socket fails validation
  ("Cannot query field"), a mutation "Schema is not configured to execute
  mutation operation."; the resolver hook answers `Subscriptions only` to
  anything else.
- **Frontend.** `ApiProvider.listen(<document>)` subscribes over the socket
  (`GRAPH_WS_URL`, opened lazily with the first subscription). Every connect,
  reconnects included, takes a FRESH token (`connectionParams` in
  `core/core.module.ts`). Effects listen per signed-in person
  (`todoChanged$` in the todos store, the bell in `core/app`); a stream that
  errors is listened to again, and pages reload what they show after a
  reconnect (`AppStore.live`). Reducers apply events idempotently - a tab's
  own change comes back as an event too.

## A new subscription

1. Publish from the service after the save: `this.pubsub.publish(channel(user.id), payload)`
   inside `defer`, a failed publish logged (see `TodosService.publish`).
2. The event type and the channel function in `packages/server`
   (`live/`): both the publishing app and `apps/subscriptions` use them.
3. A `<name>.subscription.ts` in `apps/subscriptions/src/subscriptions/`
   (listed in `subscriptions.module.ts`) with
   `@Subscribe((self, _args, ctx) => ...asyncIterator(channel(ctx.user.id)))`
   that refuses a non-USER/ADMIN (see `TodosSubscription`).
4. The field in `packages/server/src/auth/permissions/user.ts` (as
   `subscription`).
5. A `.subscription.graphql` document, `npm run introspect`, an effect with
   `this.api.listen(...)`.
6. A case in `apps/api/e2e/subscriptions.e2e-spec.ts`. Skill `subscriptions`.

## Files

- `apps/subscriptions/` - `lambforge.yaml` (public, GET), `src/mode.ts`
  (the flags), `src/config.ts` (`pubsub`: protocol, path `/subscriptions`,
  authentication; `graphql.skipRouteRegistration`), `src/app.module.ts`
  (`NatsModule.forRoot`, the NATS liveness check; no database).
- The publishing apps' `src/config.ts` - pub/sub `protocol` only.
- `packages/server/src/auth/subscription-auth.ts`, `auth.providers.ts` (the
  subscriptions-only guard), `permissions/user.ts`.
- `apps/subscriptions/src/subscriptions/todos.subscription.ts`,
  `packages/server/src/live/todos.ts` (`TodoChangeType`, `todosChannel`);
  `apps/subscriptions/src/subscriptions/notifications.subscription.ts`,
  `packages/server/src/notifier/notifier.tokens.ts` (`notificationsChannel`),
  `notifier/notification.types.ts`.
- `apps/frontend/src/app/core/core.module.ts` (`connectionParams`),
  `core/providers/api/` (`listen`), `core/providers/*/subscriptions/`,
  `todos/store/todos-effects.ts`, `core/app/app-effects.ts`.
- `scripts/deploy-lambdas.mjs` - the `subscriptions` target (one per app).

## Config

| Key | Default | Meaning |
|---|---|---|
| `PUBSUB` | `nats` | `memory` = this process only (specs, e2e, one local process) |
| `NATS_SERVER_URI` | `nats://localhost:4222` | deployed: the project's NATS (marketplace `nats-plugin`), e.g. `nats://nats.<projectId>.svc.cluster.local:4222` |
| `NATS_STARTUP_TIMEOUT_MS` | `30000` | no NATS within this time = the app does not start |
| `GRAPH_WS_URL` (frontend build) | `ws://localhost:9000/subscriptions` | deployed: `wss://functions.lambforge.com/<projectId>/subscriptions` (the deploy script sets it) |

Local NATS: `npm run infra` (docker). Without docker: `PUBSUB=memory` in
`apps/api/.env`.

## How to test

```bash
npm run e2e:api            # subscriptions.e2e-spec: real tokens, real WebSocket; a todo change reaches
                           # the person's other devices and nobody else; the WebSocket-only entry is locked down
E2E_NATS_URI=nats://localhost:4222 E2E_MONGO_URI=mongodb://localhost:27017 npm run e2e:api
                           # + account, admin, notifications, subscriptions as separate processes
                           #   over NATS + MongoDB (notification-pipeline)
npx nx e2e frontend -- todos.spec.ts notifications.spec.ts   # live changes; a refused socket connects again
```

By hand: `npm start`, sign in at http://localhost:1234 in two windows, add a
todo in one.

## How to debug

Skill `subscriptions`, table *Debug*. Useful: the browser's network tab (WS
frames: `connection_init`, `connection_ack`, `start`, `data`), the API log
(`[auth] rejected token`, `[todos] change not published`), NATS monitoring
at http://localhost:8222 (`/subsz?subs=1` lists the subjects in use).

| Symptom | Cause |
|---|---|
| Live only after a refresh | the socket re-sent an expired token: `connectionParams` must fetch a fresh one (a stale build?) |
| Mutations work, live does not (deployed) | `GRAPH_WS_URL` in the bundle; the publishing app and `subscriptions` on the same NATS |
| `Subscriptions only` / `Cannot query field` | a query was sent to the WebSocket lambda |

## Security model

- A socket's identity is its verified token; a `user` param or header is
  never trusted on the public lambda.
- A person reaches only the subjects built from their own verified id.
- The permission map must list the subscription (default deny), and the
  subscriptions lambda serves nothing else.

## Known limits

- A token is checked when the socket connects, not again while it stays
  open: a signed-out account keeps receiving its own events until the socket
  closes.
- Events are best effort (no replay): what was missed is reloaded
  (`AppStore.live`, the inbox).
