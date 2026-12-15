# Subscriptions (live updates)

**Status:** built 2026-12-02, live changes by id 2026-12-15 · **Feature:**
`subscriptions` · lambda `subscriptions` (public, WebSocket only), its own
app `apps/subscriptions`.

The API pushes events to browsers over a WebSocket: something a person sees
changed somewhere else (`changed { kind, action, ids }`), and a new
notification rings the bell (`notificationReceived`) - without a reload.

The design is "fetch once, cache, live changes by id": a page reads its data
once into Apollo's cache; a change sends only the kind and the ids; the
browser forgets those things in its cache and the page on screen reads them
again through its normal query. The event never carries the data, so it
stays small, and permissions stay in one place (the query).

## How it works

```
 browser ──HTTPS──► gateway ──► account | admin | todos | notifications (private)
    │                               │               a service publishes on
    │                               │               changes.<userId> / notifications.<userId>
    │                             NATS
    │                               ▼
    └────WSS──────► subscriptions (public, WebSocket only) ──► that person's sockets
```

- **One app has subscriptions, every other app only publishes.**

  | App | Lambda / route | Network | Serves |
  |---|---|---|---|
  | `apps/subscriptions` | `subscriptions` | public, GET only | the ONLY `@Subscription` resolvers (`notifications.subscription.ts`, `changes.subscription.ts`); no database; `mode.ts`: `SUBSCRIPTIONS_ONLY=true`, `TRUST_GATEWAY_USER_HEADER=false` |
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
  their sockets asked for. One subject per audience (`changes.<userId>`,
  `notifications.<userId>`): the broker routes, nothing is filtered per
  socket. Ids are reduced to `[A-Za-z0-9_-]` so they can never widen a
  subject (`.`, `*`, `>`). Locally (`apps/api`, one process) the in-process
  pub/sub does the same (`PUBSUB=memory`, the `.env.example` default).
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
  `core/core.module.ts`). `AppEffects` (`core/app`) listens per signed-in
  person to the bell and to `changed`; a stream that errors is listened to
  again. Pages never listen themselves: they read with `api.watch*` and the
  cache keeps them true (below).

## Live changes (the cache is the source of truth)

```
 a service saves        LiveChanges.tell(people, { kind, action, ids })
        │                         │  one event per person: changes.<userId>
        ▼                         ▼
 subscriptions lambda ──► changed { kind: "Todo", action: "UPDATED", ids: ["t1"] }
        │
        ▼  browser: AppEffects -> api.forget(change) -> forgetChange(cache, change)
 Apollo cache: Todo:t1 loses its fields, ROOT_QUERY.todos is evicted
        │
        ▼  the page's api.watchAll(...) sees a hole -> Apollo reads it again -> it emits
```

- **Server.** The layer `packages/server/src/changes` (between `auth` and
  `audit`): `Change { kind, action: CREATED | UPDATED | DELETED, ids }`, the
  GraphQL type `Change`, `changesChannel(userId)`, and
  `LiveChanges.tell(userIds, change)`. `tell` drops empty ids and duplicate
  people, publishes one event per person and never fails (a failed publish
  is logged: `[changes] not published`). `kind` is the GraphQL `__typename`
  of the thing. `ChangesModule` is imported by `AuditModule`, so every app
  that audits can inject `LiveChanges`; an app without the audit imports
  `ChangesModule` itself (`apps/notifications`).
- **Who is told.** The service that changed the thing, with the people who
  see it - the one who did it too (their other tabs).

  | Kind | Told by | To | Read again (`LIVE_FIELDS`) |
  |---|---|---|---|
  | `Activity` CREATED | `AuditLog.record`, after every entry | the person | `activity` |
  | `Todo` CREATED / UPDATED / DELETED | `apps/todos` `TodosService` | the owner | `todos` |
  | `Notification` UPDATED | `apps/notifications` mark read / mark all read | the reader | `notifications` (the unread count) |
  | `NotificationSettings` UPDATED (ids: the person's id - the settings have none) | `apps/notifications` preferences, a device added or removed | the person | `notificationSettings` |

  A new notification is not a change: `notificationReceived` rings the bell
  (docs/features/notifications.md).
- **Subscription.** `changed` in
  `apps/subscriptions/src/subscriptions/changes.subscription.ts`, on the
  VERIFIED user's channel; permission `changed: subscription` in
  `auth/permissions/user.ts`.
- **Browser.** `AppEffects` listens to `changed.subscription.graphql`
  (`core/providers/api/subscriptions/`) and calls `api.forget(change)` =
  `forgetChange(cache, change)` (`core/providers/api/live-cache.ts`):
  - UPDATED: `cache.modify` deletes every field of the object except
    `__typename` / `id`. The object stays, so lists keep pointing at it;
    the queries that show it see a hole and read it again. Evicting it
    would silently drop it from the lists (`live-cache.spec.ts` proves it).
  - DELETED: `cache.evict` - the lists that held it lose it.
  - any action: the Query fields in `LIVE_FIELDS[kind]` (the fields that
    list or sum the kind) are evicted - a new one appears in its list. Then
    `cache.gc()`.
- **Pages read with `watch`.** `BaseGraphqlService.watchQuery` and
  `ApiProvider.watch` / `watchAll` / `watchEach`: Apollo `watchQuery` with
  Apollo's defaults (no `fetchPolicy` anywhere). It emits from the cache
  (the network the first time) and again every time the cache changes under
  it. It never completes: combine with `combineLatest`, never `forkJoin`.
  `read` / `readAll` / `readEach` stay one-shot (cache-first too), for what
  does not change under the page: `me`, a form definition. A page loads on
  its `enterX` with `this.app.user$` + `api.watch*` (`app.live(...)` is
  gone); its route's guard already waited for the signed-in person
  (docs/features/platform-auth.md).
- **After a loss.** Events are not replayed. When the socket is back, the
  tab is in front again or the device is online: `api.refreshOpen()` =
  `refetchQueries({ include: 'active' })` - only what is on screen is read
  again; the rest of the cache is read when its page opens. The bell
  (`notifications` query) is a `watch` too, so the catch-up reads it again.
- **Own answers.** A mutation's answer still updates this tab at once (the
  todos store's local `todoChanged` action, payload `{ todo, deleted }`;
  Apollo writes an answer with an `id` into the cache by itself); the
  `changed` event that follows only makes sure.

## A new kind (a thing that changes live)

1. The service that changes it calls
   `LiveChanges.tell(people, { kind, action, ids })` after the save, with
   everyone who sees it. `kind` = the GraphQL `__typename`.
2. Its list / sum fields go into `LIVE_FIELDS` in
   `apps/frontend/src/app/core/providers/api/live-cache.ts`. A kind missing
   there forgets only its own objects: enough for an update shown by id,
   never for a new one in a list (nor for a type without an `id`).
3. The browser-test mock resolver of the mutation calls
   `state.changed(kind, action, ids)` (`apps/frontend/e2e/support/mocks/state.ts`:
   it pushes a `Changed` event like the server).

The page needs nothing new if it reads with `api.watch*`.

## A new subscription (only for a new kind of EVENT, not for data)

Data that changes is a new kind (above), never a subscription of its own.

1. Publish from the service after the save: `this.pubsub.publish(channel(user.id), payload)`
   inside `defer`, a failed publish logged (see `LiveChanges.tell`).
2. The event type and the channel function in a layer of `packages/server`
   (as `changes/`): both the publishing app and `apps/subscriptions` use them.
3. A `<name>.subscription.ts` in `apps/subscriptions/src/subscriptions/`
   (listed in `subscriptions.module.ts`) with
   `@Subscribe((self, _args, ctx) => ...asyncIterator(channel(ctx.user.id)))`
   that refuses a non-USER/ADMIN (see `ChangesSubscription`).
4. The field in `packages/server/src/auth/permissions/user.ts` (as
   `subscription`).
5. A `.subscription.graphql` document, `npm run introspect`, an effect with
   `this.api.listen(...)` (in `AppEffects`, per signed-in person).
6. A case in `apps/api/e2e/subscriptions.e2e-spec.ts`. Skill `subscriptions`.

## Files

- `apps/subscriptions/` - `lambforge.yaml` (public, GET), `src/mode.ts`
  (the flags), `src/config.ts` (`pubsub`: protocol, path `/subscriptions`,
  authentication; `graphql.skipRouteRegistration`), `src/app.module.ts`
  (`NatsModule.forRoot`, the NATS liveness check; no database).
- The publishing apps' `src/config.ts` - pub/sub `protocol` only.
- `packages/server/src/auth/subscription-auth.ts`, `auth.providers.ts` (the
  subscriptions-only guard), `permissions/user.ts`.
- `apps/subscriptions/src/subscriptions/changes.subscription.ts`,
  `packages/server/src/changes/` (`Change`, `ChangeType`, `changesChannel`,
  `LiveChanges`, `ChangesModule`); `packages/server/src/audit/audit-log.ts`
  (`Activity`); `apps/todos/src/todos/todos.service.ts` (`Todo`);
  `apps/notifications/src/notifications/notifications.service.ts`,
  `notification-settings.service.ts`;
  `apps/subscriptions/src/subscriptions/notifications.subscription.ts`,
  `packages/server/src/notifier/notifier.tokens.ts` (`notificationsChannel`),
  `notifier/notification.types.ts`.
- `apps/frontend/src/app/core/core.module.ts` (`connectionParams`),
  `core/base/index.ts` (`watchQuery`), `core/providers/api/` (`listen`,
  `watch*`, `forget`, `refreshOpen`, `live-cache.ts`,
  `subscriptions/changed.subscription.graphql`),
  `core/providers/*/subscriptions/`, `core/app/app-effects.ts`.
- `scripts/deploy-lambdas.mjs` - the `subscriptions` target (one per app).

## Config

| Key | Default | Meaning |
|---|---|---|
| `PUBSUB` | `nats` (deployed); `memory` in `apps/api/.env.example` | `memory` = this process only: the local API (every app in one process), the specs, the e2e suite |
| `NATS_SERVER_URI` | `nats://localhost:4222` | deployed: the project's NATS (marketplace `nats-plugin`), e.g. `nats://nats.<projectId>.svc.cluster.local:4222` |
| `NATS_STARTUP_TIMEOUT_MS` | `30000` | no NATS within this time = the app does not start |
| `GRAPH_WS_URL` (frontend build) | `ws://localhost:9000/subscriptions` | deployed: `wss://functions.lambforge.com/<projectId>/subscriptions` (the deploy script sets it) |

NATS locally only for the scheduler, the cross-lambda e2e cases or several
processes: `npm run infra` (docker) or the `nats-server` binary, and
`PUBSUB=nats` in `apps/api/.env`.

## How to test

```bash
npx nx test frontend -- live-cache   # forgetChange: UPDATED keeps the object, DELETED drops it, LIVE_FIELDS
npm run e2e:api            # subscriptions.e2e-spec: real tokens, real WebSocket; Todo CREATED / UPDATED and
                           # Activity reach only the owner; the WebSocket-only entry is locked down
E2E_NATS_URI=nats://localhost:4222 E2E_MONGO_URI=mongodb://localhost:27017 npm run e2e:api
                           # + account, admin, notifications, subscriptions as separate processes
                           #   over NATS + MongoDB (notification-pipeline)
npx nx e2e frontend -- todos.spec.ts profile.spec.ts notifications.spec.ts
                           # another device (Changed events); the activity; the bell count after
                           # mark read; the catch-up after a refused socket
```

By hand: `npm start`, sign in at http://localhost:1234 in two windows, add a
todo in one.

## How to debug

Skill `subscriptions`, table *Debug*. Useful: the browser's network tab (WS
frames: `connection_init`, `connection_ack`, `start`, `data`), the API log
(`[auth] rejected token`, `[changes] not published`), NATS monitoring
at http://localhost:8222 (`/subsz?subs=1` lists the subjects in use).

| Symptom | Cause |
|---|---|
| Live only after a refresh | the socket re-sent an expired token: `connectionParams` must fetch a fresh one (a stale build?) |
| Mutations work, live does not (deployed) | `GRAPH_WS_URL` in the bundle; the publishing app and `subscriptions` on the same NATS |
| `Subscriptions only` / `Cannot query field` | a query was sent to the WebSocket lambda |
| A page does not update after a change | 1. is the kind told? (a `changed` frame in the WS tab; the service calls `LiveChanges.tell` with this person) 2. are its list fields in `LIVE_FIELDS`? 3. does the page read with `api.watch*` (not `read`)? |
| A new item never appears, an edit does | the kind's list field is missing from `LIVE_FIELDS` |
| A count / a page shows the old value again after a save | the answer updated an object in the cache, the watching query re-emitted its other (stale) fields: tell the kind and list the field that sums it (`Notification` -> `notifications`) |
| A page never finishes loading | a `watch*` inside `forkJoin` (it never completes): use `combineLatest` |

## Security model

- A socket's identity is its verified token; a `user` param or header is
  never trusted on the public lambda.
- A person reaches only the subjects built from their own verified id.
- The permission map must list the subscription (default deny), and the
  subscriptions lambda serves nothing else.
- An event carries kinds and ids only; what a person may see is decided by
  the query that reads it again.

## Known limits

- A token is checked when the socket connects, not again while it stays
  open: a signed-out account keeps receiving its own events until the socket
  closes.
- Events are best effort (no replay): after a loss only what is on screen
  is read again (`api.refreshOpen()`).
- The admin panel's lists (`adminOverview`, `adminUsers`, the outbox) read
  with `watch` but nothing tells them: they show the cache when a tab opens
  again, and are read again after a reconnect / the tab back in front. An
  app that needs them live tells a kind to its admins (A new kind).
