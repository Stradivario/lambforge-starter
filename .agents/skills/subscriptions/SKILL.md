---
name: subscriptions
description: GraphQL subscriptions end to end - the public `subscriptions` lambda built from the API's source (lambforge.yaml !switch on API_MODE, entry files, modes), NATS pub/sub between the lambdas, per-audience channels, WebSocket auth with the socket's own (fresh) token, publishing from a service, listening in a store effect with retry + reconnect, testing with signed tokens and a mocked socket. USE BEFORE adding or changing a subscription, an event a service publishes, the API's modes / entry files, pub/sub or NATS settings, or when events do not arrive, arrive for the wrong user, or the socket is refused.
---

# Subscriptions

Doc: `docs/features/subscriptions.md`. References: `todoChanged`
(publisher `TodosService.publish`, channel `todosChannel` in
`todos/todos.records.ts`, controller `todos/todos.pubsub.controller.ts`,
listener `apps/frontend/src/app/todos/store/todos-effects.ts`) and
`notificationReceived` (skill `notifications`).

## The shape

```
 browser ──HTTPS──► gateway ──► api (private: every domain)    a service publishes
    │                                │
    │                              NATS   todos.<userId>, notifications.<userId>
    │                                ▼
    └────WSS──────► subscriptions (public, WebSocket only) ──► that user's sockets
```

| API_MODE | Lambda | Entry | Serves |
|---|---|---|---|
| `local` (default) | - (`gcli start`) | `src/main.ts` | every domain, HTTP + WebSocket in ONE process, verifies Bearer tokens |
| `api` | `api`, private | `src/main.api.ts` | queries + mutations of every domain; trusts the gateway's `user` header |
| `subscriptions` | `subscriptions`, public, GET | `src/main.subscriptions.ts` | subscriptions only (`API_DOMAINS=notifications,todos`) |

Each entry imports `src/modes/<mode>.ts` FIRST: the pod never receives
`API_MODE`, the flags are baked into the artifact.

## Add a subscription

1. **Event type** in `<domain>.types.ts` (`TodoChangeType`: the thing +
   `deleted`).
2. **Channel** per audience: `todosChannel(userId)` -> `todos.<id>`. Ids go
   through the sanitiser (`.` splits NATS tokens, `*` / `>` are wildcards).
   Telling a PERSON something is not a channel: `Notifier.send`.
3. **Service** publishes AFTER the change is saved; a failed publish is
   logged, never a failed mutation (`TodosService.publish`: `defer` +
   `catchError`).
4. **Controller** `<domain>.pubsub.controller.ts`:

   ```ts
   @Type(new GraphQLNonNull(TodoChangeType))
   @Subscribe((self: TodosPubSubController, _args: unknown, context: GraphqlContext) => {
     const user = context?.user;
     if (!user || (user.type !== 'USER' && user.type !== 'ADMIN'))
       throw Boom.unauthorized(message(user?.lang ?? 'en', 'error.sign-in'));
     return self.pubsub.asyncIterator(todosChannel(user.id));
   })
   @Subscription({}, { description: "A change of the signed-in person's todos, on any device" })
   todoChanged(event: ITodoChange) { return event; }
   ```
   `@Subscribe` runs once per subscription; the channel comes from the
   VERIFIED user, never an argument (a group channel: check membership here).
5. **Permission**: `todoChanged: subscription` in `permissions/user.ts`.
6. The domain in `API_DOMAINS` of `src/modes/subscriptions.ts`.
7. `npm run introspect`, `npm run build:shared`.
8. **Frontend**: `core/providers/<domain>/subscriptions/<name>.subscription.graphql`
   (named), introspect again, an effect `this.api.listen('<file>')` -> an
   action. The reducer applies events **idempotently** (the tab's own
   change comes back as an event, before or after the mutation's answer).
   The list itself loads with `app.live(...)`: after a reconnect it reloads.
9. **Tests**: API e2e (`subscriptions.e2e-spec.ts`: reaches the person's
   other socket, not another person's, refused for a guest), a Playwright
   case with `state.push(op, data)`.

## Auth on a socket

- A socket never passes the gateway. The client sends
  `{ authorization: 'Bearer <token>', 'x-lang' }` as connection params;
  `auth/subscription-auth.ts` verifies it in every mode; its answer is the
  context of every subscription on that socket. A `user` param is ignored.
- **A fresh token on EVERY connect**: `connectionParams` in
  `core/core.module.ts` is a function that reads `authToken$`. The
  library's default re-sends the token of the last HTTP request: after an
  idle hour it has expired and the socket is refused until a page refresh.
- A socket is who it was when it connected: the app store calls
  `ApiProvider.resetSocket()` when the viewer changes; on a failure it
  retries with backoff, and `reconnected()` / tab visible / `online` trigger
  a catch-up reload (`core/app/app-effects.ts`).
- The subscriptions lambda refuses every query and mutation
  (`Subscriptions only`, RESOLVER_HOOK) and registers no HTTP GraphQL route
  (`skipRouteRegistration` in `src/config.ts`).

## Pub/sub

`PUBSUB=nats` (default) | `memory`. With NATS every replica and both
lambdas share events (no NATS within `NATS_STARTUP_TIMEOUT_MS` = no start).
`memory` reaches only the same process - specs, e2e, one local process.
Local NATS: `npm run infra`. Deployed: the `nats-plugin` and
`NATS_SERVER_URI` in the `environment` secret.

## Rules

- A channel per audience, never one channel filtered per socket.
- Never subscribe to pub/sub in a constructor or `OnInit` - except the
  dispatcher's central subject, started from a controller (skill `notifications`).
- Events are a hint: the page still loads the list; a missed event is
  repaired by the next load.
- Mode-specific behaviour = a flag in `src/modes/<mode>.ts`, read in
  `app.constants.ts`.

## Deploy

`npm run deploy -- api subscriptions` (root). Never `gcli apply` for
`apps/api`: it sees the modes as one lambda and would ship the local entry.

## Debug

| Symptom | Look at |
|---|---|
| The API does not start: NATS timeout | NATS not running (`npm run infra`) or `NATS_SERVER_URI` |
| Events never arrive deployed, mutations work | `api` and `subscriptions` on different NATS, or `PUBSUB=memory` on one |
| Socket refused after an idle hour, fine after refresh | `connectionParams` re-sends an old token - must fetch a fresh one |
| `Sign in required` on subscribe | no token yet, or another `FIREBASE_PROJECT_ID`; log `[auth] rejected token` in `subscriptions` |
| Another person's events after switching accounts | the socket was not reset on viewer change |
| An event shows up twice | the reducer is not idempotent |
| `Subscriptions only` | a query went to the subscriptions lambda: `GRAPH_URL` must be the gateway |
