---
name: subscriptions
description: GraphQL subscriptions end to end - the ONE public WebSocket lambda apps/subscriptions (the only @Subscription resolvers; every other app only publishes), NATS pub/sub between the lambdas, per-audience channels, WebSocket auth with the socket's own (fresh) token, live changes by id (LiveChanges.tell -> `changed { kind, action, ids }` -> the browser forgets it in the Apollo cache, pages read with api.watch*; LIVE_FIELDS), publishing from a service, listening with retry + reconnect, testing with signed tokens and a mocked socket. USE BEFORE adding or changing a subscription, an event a service publishes, an app's pub/sub config or flags (mode.ts), pub/sub or NATS settings, a new kind that changes live, or when a page does not update after a change elsewhere, events do not arrive, arrive for the wrong user, or the socket is refused.
---

# Subscriptions

Doc: `docs/features/subscriptions.md`. References: `changed` (the layer
`packages/server/src/changes` - `LiveChanges`, `changesChannel`, `Change`;
publisher `TodosService.publish` in `apps/todos/src/todos/todos.service.ts`;
subscription `apps/subscriptions/src/subscriptions/changes.subscription.ts`;
listener `AppEffects` in `apps/frontend/src/app/core/app/app-effects.ts`;
the cache `core/providers/api/live-cache.ts`) and `notificationReceived`
(skill `notifications`).

## The shape

```
 browser ──HTTPS──► gateway ──► account | admin | todos | notifications (private)
    │                                │  a service publishes
    │                              NATS   changes.<userId>, notifications.<userId>
    │                                ▼
    └────WSS──────► subscriptions (public, WebSocket only) ──► that user's sockets
```

ONE app has subscriptions; every other app only publishes.

| App | Lambda | Pub/sub |
|---|---|---|
| `apps/subscriptions` | `subscriptions`, public, GET, idle 300 s | `config.ts`: protocol + `path: '/subscriptions'` + `authentication: SUBSCRIPTION_AUTH`, `skipRouteRegistration`; `mode.ts`: `SUBSCRIPTIONS_ONLY=true`, `TRUST_GATEWAY_USER_HEADER=false`; no database. The only `@Subscription` resolvers (`notifications.subscription.ts`, `changes.subscription.ts`) |
| `apps/account`, `admin`, `todos`, `notifications` | private subgraphs | `config.ts`: `protocol` only - they PUBLISH. `@gapi/core` still attaches its socket server to every app - harmless: private, no Subscription fields |
| `apps/api` | local only, never deployed | every app's module in one process: HTTP + WebSocket, verifies Bearer tokens |

Each app's `src/mode.ts` is imported FIRST by its `main.ts`: the pod never
receives a mode variable, the flags are baked into the artifact.

## Live changes: fetch once, cache, changes by id

The owner's decision: an event carries only the kind and the ids, never the
data. The browser forgets those things in its Apollo cache and the page on
screen reads them again through its normal query - small events, and
permissions in ONE place (the query).

- **Server**: `LiveChanges.tell(userIds, { kind, action, ids })`
  (`packages/server/src/changes`; `ChangesModule` comes with `AuditModule`).
  `kind` = the GraphQL `__typename`; `action` = `CREATED | UPDATED |
DELETED`. It dedupes people, skips empty ids, publishes one event per
  person on `changesChannel(id)` and never fails (`[changes] not
published`). Tell everyone who sees the thing, the one who did it too.
  `AuditLog.record` tells `Activity` CREATED after every entry; `apps/todos`
  `Todo`; `apps/notifications` `Notification` (read) and
  `NotificationSettings` (ids: the person's id - the settings have none).
  An app without `AuditModule` imports `ChangesModule` itself.
- **Subscription**: `changed` (`changes.subscription.ts`), the VERIFIED
  user's channel; `changed: subscription` in `permissions/user.ts`.
- **Browser**: `AppEffects` listens to `changed.subscription.graphql` ->
  `api.forget(change)` -> `forgetChange(cache, change)`: UPDATED clears the
  object's fields but keeps `__typename` / `id` (lists still point at it;
  evicting it would silently drop it from lists), DELETED evicts it, and
  every action evicts the Query fields in `LIVE_FIELDS[kind]`; then `gc`.
- **Pages** read with `api.watch / watchAll / watchEach` (Apollo
  `watchQuery`, default fetch policy): it emits again when the cache
  changes. Never completes - `combineLatest`, never `forkJoin`. `read*` is
  one-shot (cache-first too), for what does not change under the page
  (`me`, a form definition). A page loads with `app.user$` + `api.watch*`
  (no `app.live(...)` any more); its route's guard waited for the token.
- **After a loss** (socket back, tab visible, `online`): `api.refreshOpen()`
  = `refetchQueries({ include: 'active' })` - only what is on screen.

### A new kind (three steps)

1. The service calls `LiveChanges.tell(<who sees it>, { kind, action, ids })`
   after the save.
2. Its list / sum Query fields go into `LIVE_FIELDS`
   (`apps/frontend/src/app/core/providers/api/live-cache.ts`). Without them
   an edit shows, a new item never does.
3. The e2e mock resolver of the mutation calls
   `state.changed(kind, action, ids)` (skill `e2e-tests`).

No new subscription, no new effect: the page already reads with `watch*`.

## Add a subscription (a new kind of EVENT only)

Data that changes is a kind (above), never its own subscription. A new
subscription is for an event that is not "read it again" (as the bell's
`notificationReceived`).

1. **Event type** (`ChangeType` in `packages/server/src/changes/changes.ts`).
   The publishing app and `apps/subscriptions` both use it, so it is defined
   ONCE in a layer of `packages/server` (apps never import each other).
2. **Channel** per audience: `changesChannel(userId)` -> `changes.<id>`. Ids go
   through the sanitiser (`.` splits NATS tokens, `*` / `>` are wildcards).
   Telling a PERSON something is not a channel: `Notifier.send`.
3. **Service** publishes AFTER the change is saved; a failed publish is
   logged, never a failed mutation (`LiveChanges.tell`: `defer` +
   `catchError`).
4. **Controller** in `apps/subscriptions/src/subscriptions/<name>.subscription.ts`,
   listed in `subscriptions.module.ts`:

   ```ts
   @Type(new GraphQLNonNull(ChangeType))
   @Subscribe((self: ChangesSubscription, _args: unknown, context: GraphqlContext) => {
     const user = context?.user;
     if (!user || (user.type !== 'USER' && user.type !== 'ADMIN'))
       throw Boom.unauthorized(message(user?.lang ?? 'en', 'error.sign-in'));
     return self.pubsub.asyncIterator(changesChannel(user.id));
   })
   @Subscription({}, { description: 'Something the signed-in person sees changed (kind, action, ids) - read it again' })
   changed(event: Change) { return event; }
   ```

   `@Subscribe` runs once per subscription; the channel comes from the
   VERIFIED user, never an argument (a group channel: check membership here).

5. **Permission**: `changed: subscription` in `permissions/user.ts`.
6. `npm run introspect`, `npm run build:shared`.
7. **Frontend**: `core/providers/<domain>/subscriptions/<name>.subscription.graphql`
   (named), introspect again, an effect `this.api.listen('<file>')` -> an
   action (as `AppEffects`, per signed-in person, retried). The reducer
   applies events **idempotently** (the tab's own change comes back as an
   event, before or after the mutation's answer).
8. **Tests**: API e2e (`subscriptions.e2e-spec.ts`: reaches the person's
   other socket, not another person's, refused for a guest), a Playwright
   case with `state.push(op, data)` (a live change: `state.changed(...)`).

## Auth on a socket

- A socket never passes the gateway. The client sends
  `{ authorization: 'Bearer <token>', 'x-lang' }` as connection params;
  `packages/server/src/auth/subscription-auth.ts` verifies it; its answer is
  the context of every subscription on that socket. A `user` param is ignored.
- **A fresh token on EVERY connect**: `connectionParams` in
  `core/core.module.ts` is a function that reads `authToken$`. The
  library's default re-sends the token of the last HTTP request: after an
  idle hour it has expired and the socket is refused until a page refresh.
- A socket is who it was when it connected: the app store calls
  `ApiProvider.resetSocket()` when the viewer changes; on a failure it
  retries with backoff, and `reconnected()` / tab visible / `online` trigger
  `api.refreshOpen()` - the queries on screen read again
  (`core/app/app-effects.ts`).
- The subscriptions lambda registers no HTTP GraphQL route
  (`skipRouteRegistration` in `apps/subscriptions/src/config.ts`) and has no
  query / mutation in its schema but the runtime's `status`: a query over its
  socket fails validation ("Cannot query field"), a mutation "Schema is not
  configured to execute mutation operation."; `RESOLVER_HOOK` refuses
  anything but subscriptions (`Subscriptions only`).

## Pub/sub

`PUBSUB=nats` (default) | `memory`. With NATS every replica and every
lambda share events (no NATS within `NATS_STARTUP_TIMEOUT_MS` = no start).
`memory` reaches only the same process - specs, e2e, and the local
`apps/api` (every app's module in ONE process: the `.env.example` default).
NATS locally only for the scheduler, the cross-lambda e2e cases or several
processes: `npm run infra` (docker) or the `nats-server` binary, then
`PUBSUB=nats`. Deployed: the `nats-plugin` and `NATS_SERVER_URI` in the
`environment` secret.

## Rules

- A channel per audience, never one channel filtered per socket.
- Never subscribe to pub/sub in a constructor or `OnInit` - except the
  dispatcher's central subject, started from a controller (skill `notifications`).
- Events are a hint: the page still reads through its query; a missed
  event is repaired by the catch-up (`refreshOpen`) or the next open.
- Never put the data in a change event: kind + ids, the browser reads it.
- Behaviour of one app is a flag set in its `src/mode.ts`, read in
  `packages/server/src/base/constants.ts` - never a variable the pod must
  be given, never a mode switch.

## Deploy

`npm run deploy -- todos subscriptions` (root: the publishing app and the
WebSocket app), or a push to main (CI deploys the changed apps). `apps/api`
is never deployed.

## Debug

| Symptom | Look at |
|---|---|
| An app does not start: NATS timeout | NATS not running (`npm run infra`) or `NATS_SERVER_URI` |
| Events never arrive deployed, mutations work | the publishing subgraph and `subscriptions` on different NATS, or `PUBSUB=memory` on one; the inbox fills late or never -> `notifications` is not the listener (`NOTIFICATION_DELIVERY=listener` in its `mode.ts`) |
| Socket refused after an idle hour, fine after refresh | `connectionParams` re-sends an old token - must fetch a fresh one |
| `Sign in required` on subscribe | no token yet, or another `FIREBASE_PROJECT_ID`; log `[auth] rejected token` in `subscriptions` |
| Another person's events after switching accounts | the socket was not reset on viewer change |
| An event shows up twice | the reducer is not idempotent |
| A page does not update after a change elsewhere | 1. is the kind told? (a `changed` frame in the WS tab; the service calls `LiveChanges.tell` with this person) 2. are its list fields in `LIVE_FIELDS`? 3. does the page read with `api.watch*`, not `read*`? |
| A count jumps back to the old value after a save | the answer updated an object, the watching query re-emitted its other cached fields (the bell's `unread`): tell the kind and list the summing field in `LIVE_FIELDS` (`Notification: ['notifications']`) |
| An edit shows live, a new item does not | the kind's list field is missing from `LIVE_FIELDS` |
| A page never finishes loading | a `watch*` inside `forkJoin` (never completes): `combineLatest` |
| A changed item vanishes from a list instead of updating | the object was evicted on UPDATED: `forgetChange` must clear its fields, not evict it |
| `Subscriptions only` / `Cannot query field` over the socket | a query went to the subscriptions lambda: `GRAPH_URL` must be the gateway |
